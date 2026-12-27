import type { Artwork, FrameId, SizeId } from '../data/artworks'

/**
 * Persistent client-side storage for Admin gallery curation (IndexedDB with graceful localStorage fallback).
 * Supports unlimited user-uploaded high-res painting data URLs without hitting the 5 MB localStorage ceiling.
 */
const DB_NAME = 'bloxx-gallery-studio-v1'
const DB_VERSION = 1
const STORE_NAME = 'state'
const STATE_KEY = 'gallery-admin-state'
const LS_FALLBACK_KEY = 'bloxx-gallery-admin-fallback-v1'

export interface PersistedAdminState {
  /** User-uploaded / added custom artworks */
  customArtworks: Artwork[]
  /** Editable metadata overrides keyed by artwork id (works for built-in & custom) */
  overrides: Record<string, Partial<Artwork>>
  /** IDs of built-in artworks hidden by the admin */
  hiddenIds: string[]
  /** Explicit artwork display order (artwork IDs) */
  orderIds: string[]
  /** Saved default frames / sizes from admin */
  defaultFrames?: Record<string, FrameId>
  defaultSizes?: Record<string, SizeId>
}

export const EMPTY_ADMIN_STATE: PersistedAdminState = {
  customArtworks: [],
  overrides: {},
  hiddenIds: [],
  orderIds: [],
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

export async function loadAdminState(): Promise<PersistedAdminState> {
  try {
    const db = await openDB()
    const result = await new Promise<PersistedAdminState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(STATE_KEY)
      req.onsuccess = () => resolve(req.result as PersistedAdminState | undefined)
      req.onerror = () => reject(req.error)
    })
    db.close()
    if (result && typeof result === 'object') {
      return {
        customArtworks: Array.isArray(result.customArtworks) ? result.customArtworks : [],
        overrides: result.overrides && typeof result.overrides === 'object' ? result.overrides : {},
        hiddenIds: Array.isArray(result.hiddenIds) ? result.hiddenIds : [],
        orderIds: Array.isArray(result.orderIds) ? result.orderIds : [],
      }
    }
  } catch {
    // fallback below
  }

  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedAdminState>
      return {
        customArtworks: Array.isArray(parsed.customArtworks) ? parsed.customArtworks : [],
        overrides: parsed.overrides ?? {},
        hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
        orderIds: Array.isArray(parsed.orderIds) ? parsed.orderIds : [],
      }
    }
  } catch {
    // ignore storage errors
  }

  return EMPTY_ADMIN_STATE
}

export async function saveAdminState(state: PersistedAdminState): Promise<void> {
  try {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const req = store.put(state, STATE_KEY)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
    db.close()
    return
  } catch {
    // fallback to localStorage if IndexedDB blocked
  }

  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state))
  } catch {
    // ignore quota errors
  }
}

export async function clearAdminState(): Promise<void> {
  try {
    const db = await openDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const req = store.delete(STATE_KEY)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
    db.close()
  } catch {
    // ignore
  }
  try {
    window.localStorage.removeItem(LS_FALLBACK_KEY)
  } catch {
    // ignore
  }
}

export interface ExtractedPalette {
  spillColor: string
  secondaryColor: string
  floorColor: string
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

/**
 * Automatically extracts a cohesive luminous wall spill color, secondary bounce color,
 * and terrazzo floor reflection tint from any uploaded image using an offscreen canvas.
 */
export function extractPaletteFromImage(img: HTMLImageElement): ExtractedPalette {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return { spillColor: '#8eb8c8', secondaryColor: '#d99a7c', floorColor: '#9ec0cb' }
  }
  ctx.drawImage(img, 0, 0, size, size)
  const data = ctx.getImageData(0, 0, size, size).data

  // Sample outer frame border pixels for dominant wall-halo background hue
  let br = 0, bg = 0, bb = 0, bc = 0
  // Sample vivid center pixels for secondary fruit/accent bounce
  let ar = 0, ag = 0, ab = 0, ac = 0

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      const isBorder = x < 8 || x >= size - 8 || y < 8 || y >= size - 10
      const sat = Math.max(r, g, b) - Math.min(r, g, b)

      if (isBorder) {
        br += r; bg += g; bb += b; bc++
      } else if (sat > 42) {
        ar += r; ag += g; ab += b; ac++
      }
    }
  }

  const baseR = bc ? br / bc : 160
  const baseG = bc ? bg / bc : 185
  const baseB = bc ? bb / bc : 195
  const accR = ac ? ar / ac : baseR * 0.9
  const accG = ac ? ag / ac : baseG * 0.8
  const accB = ac ? ab / ac : baseB * 0.7

  // Gently lift luminance for gallery plaster diffusion
  const lift = (v: number) => v * 0.84 + 245 * 0.16
  return {
    spillColor: toHex(lift(baseR), lift(baseG), lift(baseB)),
    secondaryColor: toHex(accR, accG, accB),
    floorColor: toHex(lift(baseR * 0.75 + accR * 0.25), lift(baseG * 0.75 + accG * 0.25), lift(baseB * 0.75 + accB * 0.25)),
  }
}

/**
 * Resizes uploaded images cleanly onto a crisp <= 1024px JPEG data URL for fast WebGL texture loading
 * and reliable persistent storage in IndexedDB.
 */
export function processUploadedImageFile(file: File): Promise<{ dataUrl: string; palette: ExtractedPalette }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the selected image file.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('The selected file is not a valid image.'))
      img.onload = () => {
        const maxEdge = 1024
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88)
        const palette = extractPaletteFromImage(img)
        resolve({ dataUrl, palette })
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
