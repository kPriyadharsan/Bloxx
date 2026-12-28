import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { ARTWORKS as BUILTIN_ARTWORKS } from '../data/artworks'
import type { Artwork, FrameId, SizeId } from '../data/artworks'
import {
  EMPTY_ADMIN_STATE,
  clearAdminState,
  loadAdminState,
  saveAdminState,
} from '../services/customStore'
import type { PersistedAdminState } from '../services/customStore'
import {
  HERO_START_S,
  LOOP_LENGTH,
  MAX_SCROLL_LEAD,
  buildHangingBays,
  loopDelta,
  sampleLoop,
  wrapS,
} from '../three/curveMath'
import { GalleryScene } from '../three/GalleryScene'
import { CameraRig } from '../three/CameraRig'
import { detectRenderProfile } from '../three/perf'
import type { GalleryBayInstance } from '../three/ArtworkFrame'
import { TopNav } from '../components/layout/TopNav'
import type { NavSection } from '../components/layout/TopNav'
import { CorridorHUD } from '../components/gallery/CorridorHUD'
import { DetailPanel } from '../components/gallery/DetailPanel'
import { BagDrawer } from '../components/commerce/BagDrawer'
import type { BagItem } from '../components/commerce/BagDrawer'
import { ListView } from '../components/pages/ListView'
import { InfoOverlays } from '../components/pages/InfoOverlays'
import { AdminPage } from '../components/pages/AdminPage'
import type { ArtworkDraft } from '../components/pages/AdminPage'
import { LoadingOverlay } from '../components/layout/LoadingOverlay'

const BAG_STORAGE_KEY = 'bloxx-gallery-bag-v1'

function loadSavedBag(): BagItem[] {
  try {
    const raw = window.localStorage.getItem(BAG_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function getInitialSectionFromURL(): NavSection {
  if (typeof window === 'undefined') return 'gallery'
  const p = window.location.pathname.toLowerCase()
  const h = window.location.hash.toLowerCase()
  if (p === '/admin' || h === '#/admin' || h === '#admin') return 'admin'
  if (p === '/list' || h === '#/list' || h === '#list') return 'list'
  return 'gallery'
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-work'
  )
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D Gallery error:', error, info)
  }

  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>(getInitialSectionFromURL)
  const [adminState, setAdminState] = useState<PersistedAdminState>(EMPTY_ADMIN_STATE)
  const [adminLoaded, setAdminLoaded] = useState(false)

  // Deterministic GPU/CPU profile tuned for lag-free mobile rendering
  const perf = useMemo(() => detectRenderProfile(), [])

  // Unbounded continuous loop scroll refs (ZERO React re-renders during touch, wheel, or momentum scroll!)
  const scrollSTargetRef = useRef<number>(HERO_START_S)
  const scrollVelocityRef = useRef<number>(0)
  const [activeBayIndex, setActiveBayIndex] = useState<number>(0)
  const [activeZoneName, setActiveZoneName] = useState<string>(() => sampleLoop(HERO_START_S).zoneName)
  const [focusedBayId, setFocusedBayId] = useState<string | null>(null)
  const [leavingBayId, setLeavingBayId] = useState<string | null>(null)
  const leavingTimerRef = useRef<number | null>(null)
  // Live camera arc-length ref shared directly with GalleryScene (ZERO 60fps React re-renders!)
  const cameraSRef = useRef<number>(HERO_START_S)
  // Unwrapped live camera position & exit-transition lock keep fast inputs strictly bounded
  const cameraUnwrappedSRef = useRef<number>(HERO_START_S)
  const isCameraExitingRef = useRef<boolean>(false)

  const [bagOpen, setBagOpen] = useState(false)
  const [bagItems, setBagItems] = useState<BagItem[]>(loadSavedBag)
  const [quantity, setQuantity] = useState<number>(1)
  const [addedFeedback, setAddedFeedback] = useState(false)
  const [webglLost, setWebglLost] = useState(false)

  const [artworkSizes, setArtworkSizes] = useState<Record<string, SizeId>>({})
  const [artworkFrames, setArtworkFrames] = useState<Record<string, FrameId>>({})

  // Cached Three.js textures keyed by artwork.id (tracks source URL so edits reload cleanly!)
  const [textures, setTextures] = useState<Record<string, THREE.Texture>>({})
  const texSourcesRef = useRef<Record<string, string>>({})
  const texObjectsRef = useRef<Record<string, THREE.Texture>>({})
  const [loadProgress, setLoadProgress] = useState(0)
  const [sceneReady, setSceneReady] = useState(false)

  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const dragStartRef = useRef<{ x: number; scrollS: number } | null>(null)
  const isDraggingRef = useRef(false)
  const addedTimerRef = useRef<number | null>(null)

  const stopInertia = useCallback(() => {
    scrollVelocityRef.current = 0
  }, [])

  // Load persisted admin edits & custom user paintings from IndexedDB on boot
  useEffect(() => {
    let cancelled = false
    loadAdminState().then((loaded) => {
      if (cancelled) return
      setAdminState(loaded)
      setAdminLoaded(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Persist admin state whenever changed after initial hydration
  useEffect(() => {
    if (!adminLoaded) return
    void saveAdminState(adminState)
  }, [adminState, adminLoaded])

  // Sync URL hash cleanly for /admin deep-linking & browser back/forward
  useEffect(() => {
    const onHash = () => {
      setActiveSection(getInitialSectionFromURL())
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('popstate', onHash)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('popstate', onHash)
    }
  }, [])

  const updateSection = useCallback((next: NavSection) => {
    setActiveSection(next)
    if (next !== 'gallery') {
      setFocusedBayId(null)
    }
    const desiredHash = next === 'admin' ? '#/admin' : next === 'list' ? '#/list' : ''
    if (window.location.hash !== desiredHash) {
      window.history.replaceState(null, '', desiredHash || window.location.pathname)
    }
  }, [])

  // Merge built-in + custom uploaded artworks + metadata overrides + explicit admin order
  const allManagedArtworks = useMemo<Artwork[]>(() => {
    const merged: Artwork[] = [
      ...adminState.customArtworks.map((c) => ({ ...c, isCustom: true })),
      ...BUILTIN_ARTWORKS,
    ].map((art) => {
      const ov = adminState.overrides[art.id]
      return ov ? { ...art, ...ov, id: art.id, isCustom: art.isCustom } : art
    })

    if (adminState.orderIds.length === 0) {
      return merged.map((a, idx) => ({ ...a, order: idx }))
    }

    const orderMap = new Map(adminState.orderIds.map((id, i) => [id, i]))
    const ordered = [...merged].sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : a.isCustom ? -100 : 1000
      const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : b.isCustom ? -100 : 1000
      return ia - ib
    })
    return ordered.map((a, idx) => ({ ...a, order: idx }))
  }, [adminState])

  const hiddenSet = useMemo(() => new Set(adminState.hiddenIds), [adminState.hiddenIds])

  const visibleArtworks = useMemo(() => {
    const list = allManagedArtworks.filter((a) => !hiddenSet.has(a.id))
    return list.length > 0 ? list : [BUILTIN_ARTWORKS[0]]
  }, [allManagedArtworks, hiddenSet])

  // Distribute visible artworks across the full 118 m closed asymmetric looping room (~30-36 bays!)
  const bays = useMemo<GalleryBayInstance[]>(() => {
    const slots = buildHangingBays(visibleArtworks.length)
    const assigned = new Map<string, number>()

    // Preferred wall buckets help custom uploads land on outer/inner walls when requested
    const primaryOuter = visibleArtworks.filter((a) => a.preferredWall === 'right')
    const primaryInner = visibleArtworks.filter((a) => a.preferredWall === 'left')
    const primaryAuto = visibleArtworks.filter(
      (a) => !a.preferredWall || a.preferredWall === 'auto'
    )

    const outerIndices = slots.filter((b) => b.wall === 'right').map((b) => b.bayIndex)
    const innerIndices = slots.filter((b) => b.wall === 'left').map((b) => b.bayIndex)

    const slotArt = new Array<Artwork | null>(slots.length).fill(null)
    const isPrimaryFlag = new Array<boolean>(slots.length).fill(false)

    // Assign preferred outer works
    let oPtr = 0
    for (const art of primaryOuter) {
      if (oPtr < outerIndices.length) {
        slotArt[outerIndices[oPtr]] = art
        isPrimaryFlag[outerIndices[oPtr]] = true
        assigned.set(art.id, 1)
        oPtr++
      }
    }
    // Assign preferred inner works
    let iPtr = 0
    for (const art of primaryInner) {
      if (iPtr < innerIndices.length) {
        slotArt[innerIndices[iPtr]] = art
        isPrimaryFlag[innerIndices[iPtr]] = true
        assigned.set(art.id, 1)
        iPtr++
      }
    }
    // Place remaining visible artworks sequentially around empty bays (custom works land right at the front!)
    const autoQueue = [...primaryAuto]
    for (let idx = 0; idx < slots.length && autoQueue.length > 0; idx++) {
      if (!slotArt[idx]) {
        const next = autoQueue.shift()!
        slotArt[idx] = next
        isPrimaryFlag[idx] = true
        assigned.set(next.id, 1)
      }
    }

    // Fill remaining companion exhibition bays cleanly around the long loop without adjacent duplicates
    let cycleCursor = 0
    for (let idx = 0; idx < slots.length; idx++) {
      if (slotArt[idx]) continue
      const prevId = idx > 0 ? slotArt[idx - 1]?.id : null
      const nextId = idx < slots.length - 1 ? slotArt[idx + 1]?.id : slotArt[0]?.id
      let chosen = visibleArtworks[cycleCursor % visibleArtworks.length]
      for (let tries = 0; tries < visibleArtworks.length; tries++) {
        const candidate = visibleArtworks[(cycleCursor + tries) % visibleArtworks.length]
        if (candidate.id !== prevId && candidate.id !== nextId) {
          chosen = candidate
          cycleCursor = cycleCursor + tries + 1
          break
        }
      }
      slotArt[idx] = chosen
    }

    return slots.map((slot, idx) => ({
      bayId: `bay-${idx}`,
      bayIndex: idx,
      s: slot.s,
      wall: slot.wall,
      artwork: slotArt[idx] ?? visibleArtworks[0],
      isPrimary: isPrimaryFlag[idx],
    }))
  }, [visibleArtworks])

  // Load/update Three.js textures whenever artworks are added, edited, or deleted
  useEffect(() => {
    if (!adminLoaded) return
    let cancelled = false

    const activeIds = new Set(allManagedArtworks.map((a) => a.id))

    // Dispose textures of removed custom artworks
    for (const existingId of Object.keys(texObjectsRef.current)) {
      if (!activeIds.has(existingId)) {
        texObjectsRef.current[existingId].dispose()
        delete texObjectsRef.current[existingId]
        delete texSourcesRef.current[existingId]
      }
    }

    const toLoad = allManagedArtworks.filter((a) => texSourcesRef.current[a.id] !== a.image)
    if (toLoad.length === 0) {
      if (adminLoaded) {
        queueMicrotask(() => {
          if (cancelled) return
          setLoadProgress(1)
          setSceneReady(true)
        })
      }
      return
    }

    let done = 0
    const finishOne = () => {
      done += 1
      if (cancelled) return
      if (!sceneReady) {
        setLoadProgress(done / toLoad.length)
      }
      setTextures({ ...texObjectsRef.current })
      if (done === toLoad.length) {
        window.setTimeout(() => {
          if (!cancelled) setSceneReady(true)
        }, 180)
      }
    }

    toLoad.forEach((art) => {
      const isExternal = /^https?:\/\//i.test(art.image) && !art.image.startsWith(window.location.origin)
      const imgLoader = new THREE.TextureLoader()
      if (isExternal) imgLoader.setCrossOrigin('anonymous')
      imgLoader.load(
        art.image,
        (tex) => {
          if (cancelled) {
            tex.dispose()
            return
          }
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = perf.anisotropy
          tex.generateMipmaps = true
          tex.needsUpdate = true
          if (texObjectsRef.current[art.id]) {
            texObjectsRef.current[art.id].dispose()
          }
          texObjectsRef.current[art.id] = tex
          texSourcesRef.current[art.id] = art.image
          finishOne()
        },
        undefined,
        () => {
          finishOne()
        }
      )
    })

    const safety = window.setTimeout(() => {
      if (!cancelled) setSceneReady(true)
    }, 3500)

    return () => {
      cancelled = true
      window.clearTimeout(safety)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allManagedArtworks, adminLoaded])

  // Dispose all GPU textures on full app unmount
  useEffect(() => {
    const texMap = texObjectsRef.current
    return () => {
      Object.values(texMap).forEach((t) => t.dispose())
    }
  }, [])

  // Persist shopping bag locally
  useEffect(() => {
    try {
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bagItems))
    } catch {
      // ignore storage errors
    }
  }, [bagItems])

  const activeBay = bays[activeBayIndex] ?? bays[0]
  const focusedBay = useMemo(
    () => (focusedBayId ? bays.find((b) => b.bayId === focusedBayId) ?? null : null),
    [bays, focusedBayId]
  )

  const bagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems]
  )

  // Unbounded smooth wheel scroll around the closed loop with normalized, lead-clamped impulse
  // so trackpads, free-spin mice, and rapid inputs stay strictly centered inside the curved room.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (activeSection !== 'gallery' || bagOpen || focusedBayId) return
      e.preventDefault()
      if (isCameraExitingRef.current) return
      scrollVelocityRef.current = 0
      const rawDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      const modeScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1
      const deltaPx = THREE.MathUtils.clamp(rawDelta * modeScale, -160, 160)
      const anchor = cameraUnwrappedSRef.current
      scrollSTargetRef.current = THREE.MathUtils.clamp(
        scrollSTargetRef.current + deltaPx * 0.01,
        anchor - MAX_SCROLL_LEAD,
        anchor + MAX_SCROLL_LEAD
      )
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => window.removeEventListener('wheel', onWheel)
  }, [activeSection, bagOpen, focusedBayId])

  // Step forward or backward infinitely around the closed loop bays.
  // In close-up ("Look closer") view, stay strictly on the SAME wall so transitions glide smoothly.
  const stepBay = useCallback(
    (delta: number) => {
      if (bays.length === 0) return
      stopInertia()
      if (focusedBayId) {
        const currentBay = bays.find((b) => b.bayId === focusedBayId)
        if (currentBay) {
          const sameWallBays = bays.filter((b) => b.wall === currentBay.wall)
          if (sameWallBays.length > 0) {
            const wallPos = sameWallBays.findIndex((b) => b.bayId === currentBay.bayId)
            const nextBay =
              sameWallBays[(wallPos + delta + sameWallBays.length) % sameWallBays.length]
            setLeavingBayId(currentBay.bayId)
            if (leavingTimerRef.current) window.clearTimeout(leavingTimerRef.current)
            leavingTimerRef.current = window.setTimeout(() => {
              setLeavingBayId(null)
              leavingTimerRef.current = null
            }, 720)
            setActiveBayIndex(nextBay.bayIndex)
            setActiveZoneName(sampleLoop(nextBay.s).zoneName)
            scrollSTargetRef.current += loopDelta(wrapS(scrollSTargetRef.current), nextBay.s)
            setFocusedBayId(nextBay.bayId)
            setQuantity(1)
            setAddedFeedback(false)
            return
          }
        }
      }
      if (isCameraExitingRef.current) return
      const nextIdx = (activeBayIndex + delta + bays.length) % bays.length
      const nextBay = bays[nextIdx]
      setActiveBayIndex(nextIdx)
      const anchor = cameraUnwrappedSRef.current
      scrollSTargetRef.current = THREE.MathUtils.clamp(
        scrollSTargetRef.current + loopDelta(wrapS(scrollSTargetRef.current), nextBay.s),
        anchor - MAX_SCROLL_LEAD,
        anchor + MAX_SCROLL_LEAD
      )
    },
    [bays, activeBayIndex, focusedBayId, stopInertia]
  )

  useEffect(() => {
    return () => {
      if (leavingTimerRef.current) window.clearTimeout(leavingTimerRef.current)
    }
  }, [])

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeSection === 'admin') {
        if (e.key === 'Escape') updateSection('gallery')
        return
      }
      if (e.key === 'Escape') {
        if (bagOpen) setBagOpen(false)
        else if (focusedBayId) setFocusedBayId(null)
        else if (activeSection !== 'gallery') updateSection('gallery')
        return
      }
      if (bagOpen || activeSection !== 'gallery') return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        stepBay(1)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        stepBay(-1)
      } else if (e.key === 'Enter' && !focusedBayId && activeBay) {
        setFocusedBayId(activeBay.bayId)
        setQuantity(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeSection, bagOpen, focusedBayId, activeBay, stepBay, updateSection])

  // Notify React ONLY when active bay index or architectural zone actually changes
  const handleActiveChange = useCallback(
    (bayIdx: number, zoneName: string) => {
      if (focusedBayId) return
      setActiveBayIndex((prev) => (prev === bayIdx ? prev : bayIdx))
      setActiveZoneName((prev) => (prev === zoneName ? prev : zoneName))
    },
    [focusedBayId]
  )

  const focusBay = useCallback((bay: GalleryBayInstance) => {
    stopInertia()
    if (leavingTimerRef.current) {
      window.clearTimeout(leavingTimerRef.current)
      leavingTimerRef.current = null
    }
    setLeavingBayId(null)
    updateSection('gallery')
    setActiveBayIndex(bay.bayIndex)
    setActiveZoneName(sampleLoop(bay.s).zoneName)
    scrollSTargetRef.current += loopDelta(wrapS(scrollSTargetRef.current), bay.s)
    setFocusedBayId(bay.bayId)
    setQuantity(1)
    setAddedFeedback(false)
  }, [updateSection, stopInertia])

  const focusArtworkById = useCallback(
    (artworkId: string) => {
      const targetBay =
        bays.find((b) => b.artwork.id === artworkId && b.isPrimary) ??
        bays.find((b) => b.artwork.id === artworkId)
      if (targetBay) {
        focusBay(targetBay)
      }
    },
    [bays, focusBay]
  )

  // Live customization handlers
  const handleSelectSize = useCallback(
    (sizeId: SizeId) => {
      if (!focusedBay) return
      setArtworkSizes((prev) => ({ ...prev, [focusedBay.artwork.id]: sizeId }))
    },
    [focusedBay]
  )

  const handleSelectFrame = useCallback(
    (frameId: FrameId) => {
      if (!focusedBay) return
      setArtworkFrames((prev) => ({ ...prev, [focusedBay.artwork.id]: frameId }))
    },
    [focusedBay]
  )

  const handleAddToBag = useCallback(() => {
    if (!focusedBay) return
    const art = focusedBay.artwork
    const sizeId = artworkSizes[art.id] ?? 'md'
    const frameId = artworkFrames[art.id] ?? art.defaultFrame ?? 'oak'
    const key = `${art.id}:${sizeId}:${frameId}`

    setBagItems((prev) => {
      const existing = prev.find((item) => item.key === key)
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + quantity } : item
        )
      }
      return [...prev, { key, artworkId: art.id, sizeId, frameId, quantity }]
    })

    setAddedFeedback(true)
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current)
    addedTimerRef.current = window.setTimeout(() => {
      setAddedFeedback(false)
      setBagOpen(true)
    }, 320)
  }, [focusedBay, artworkSizes, artworkFrames, quantity])

  const handleUpdateBagQty = useCallback((key: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    )
  }, [])

  // --- ADMIN CRUD HANDLERS ---
  const handleAddArtwork = useCallback((draft: ArtworkDraft) => {
    const id = `custom-${slugify(draft.title)}-${Date.now().toString(36)}`
    const newArtwork: Artwork = {
      id,
      slug: slugify(draft.title),
      title: draft.title,
      artist: draft.artist,
      artistCity: draft.artistCity,
      year: draft.year,
      medium: draft.medium,
      edition: draft.edition,
      description: draft.description,
      mood: draft.mood,
      image: draft.image,
      spillColor: draft.spillColor,
      secondaryColor: draft.secondaryColor,
      floorColor: draft.floorColor,
      basePrice: draft.basePrice,
      wall: draft.preferredWall === 'left' ? 'left' : 'right',
      phi: 0,
      order: 0,
      isCustom: true,
      defaultFrame: draft.defaultFrame,
      preferredWall: draft.preferredWall,
    }
    setArtworkFrames((prev) => ({ ...prev, [id]: draft.defaultFrame }))
    setAdminState((prev) => ({
      ...prev,
      customArtworks: [newArtwork, ...prev.customArtworks],
      orderIds: [id, ...(prev.orderIds.length ? prev.orderIds : BUILTIN_ARTWORKS.map((a) => a.id))],
    }))
  }, [])

  const handleUpdateArtwork = useCallback((id: string, draft: Partial<ArtworkDraft>) => {
    if (draft.defaultFrame) {
      setArtworkFrames((prev) => ({ ...prev, [id]: draft.defaultFrame! }))
    }
    setAdminState((prev) => {
      const isCustom = prev.customArtworks.some((c) => c.id === id)
      if (isCustom) {
        return {
          ...prev,
          customArtworks: prev.customArtworks.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...draft,
                  wall:
                    draft.preferredWall === 'left'
                      ? 'left'
                      : draft.preferredWall === 'right'
                        ? 'right'
                        : c.wall,
                }
              : c
          ),
        }
      }
      return {
        ...prev,
        overrides: {
          ...prev.overrides,
          [id]: {
            ...(prev.overrides[id] ?? {}),
            ...draft,
          },
        },
      }
    })
  }, [])

  const handleDeleteArtwork = useCallback((id: string) => {
    setAdminState((prev) => ({
      ...prev,
      customArtworks: prev.customArtworks.filter((c) => c.id !== id),
      hiddenIds: prev.hiddenIds.filter((x) => x !== id),
      orderIds: prev.orderIds.filter((x) => x !== id),
    }))
    setBagItems((prev) => prev.filter((item) => item.artworkId !== id))
    if (focusedBay?.artwork.id === id) {
      setFocusedBayId(null)
    }
  }, [focusedBay])

  const handleToggleHidden = useCallback((id: string) => {
    setAdminState((prev) => {
      const exists = prev.hiddenIds.includes(id)
      const hiddenIds = exists
        ? prev.hiddenIds.filter((x) => x !== id)
        : [...prev.hiddenIds, id]
      return { ...prev, hiddenIds }
    })
  }, [])

  const handleMoveArtwork = useCallback(
    (id: string, direction: -1 | 1) => {
      setAdminState((prev) => {
        const currentIds = allManagedArtworks.map((a) => a.id)
        const idx = currentIds.indexOf(id)
        const swapIdx = idx + direction
        if (idx < 0 || swapIdx < 0 || swapIdx >= currentIds.length) return prev
        const nextIds = [...currentIds]
        ;[nextIds[idx], nextIds[swapIdx]] = [nextIds[swapIdx], nextIds[idx]]
        return { ...prev, orderIds: nextIds }
      })
    },
    [allManagedArtworks]
  )

  const handleResetDefaults = useCallback(() => {
    void clearAdminState()
    setAdminState(EMPTY_ADMIN_STATE)
    setArtworkFrames({})
    setArtworkSizes({})
  }, [])

  // Touch & drag unbounded infinite corridor navigation with smooth flick inertia
  const handleTouchStart = (e: React.TouchEvent) => {
    if (activeSection !== 'gallery' || bagOpen || focusedBayId) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, aside, header, input, select, textarea')) return
    stopInertia()
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: performance.now(),
    }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || activeSection !== 'gallery' || bagOpen || focusedBayId) return
    if (isCameraExitingRef.current) {
      touchStartRef.current = null
      return
    }
    const now = performance.now()
    const dt = Math.max(8, now - touchStartRef.current.t)
    const dx = touchStartRef.current.x - e.touches[0].clientX
    const dy = touchStartRef.current.y - e.touches[0].clientY
    const deltaS = THREE.MathUtils.clamp((dy + dx * 0.9) * 0.022, -1.6, 1.6)
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: now }
    const instVel = THREE.MathUtils.clamp((deltaS / dt) * 16.67, -0.24, 0.24)
    scrollVelocityRef.current = THREE.MathUtils.clamp(
      scrollVelocityRef.current * 0.45 + instVel * 0.55,
      -0.24,
      0.24
    )
    const anchor = cameraUnwrappedSRef.current
    scrollSTargetRef.current = THREE.MathUtils.clamp(
      scrollSTargetRef.current + deltaS,
      anchor - MAX_SCROLL_LEAD,
      anchor + MAX_SCROLL_LEAD
    )
  }

  const handleTouchEnd = () => {
    if (!touchStartRef.current) return
    touchStartRef.current = null
    if (Math.abs(scrollVelocityRef.current) < 0.02) {
      scrollVelocityRef.current = 0
    }
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || activeSection !== 'gallery' || bagOpen || focusedBayId) return
    if (isCameraExitingRef.current) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, aside, header, input, select, textarea')) return
    scrollVelocityRef.current = 0
    dragStartRef.current = { x: e.clientX, scrollS: scrollSTargetRef.current }
    isDraggingRef.current = false
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current || e.buttons !== 1) return
    if (isCameraExitingRef.current) {
      dragStartRef.current = null
      return
    }
    const dx = dragStartRef.current.x - e.clientX
    if (Math.abs(dx) > 6) isDraggingRef.current = true
    if (isDraggingRef.current) {
      const anchor = cameraUnwrappedSRef.current
      const clampedOffset = THREE.MathUtils.clamp(dx * 0.02, -10, 10)
      scrollSTargetRef.current = THREE.MathUtils.clamp(
        dragStartRef.current.scrollS + clampedOffset,
        anchor - MAX_SCROLL_LEAD,
        anchor + MAX_SCROLL_LEAD
      )
    }
  }

  const handlePointerUp = () => {
    dragStartRef.current = null
    window.setTimeout(() => {
      isDraggingRef.current = false
    }, 50)
  }

  const handleBackgroundClick = useCallback(() => {
    if (isDraggingRef.current) return
    if (focusedBayId) {
      if (leavingTimerRef.current) {
        window.clearTimeout(leavingTimerRef.current)
        leavingTimerRef.current = null
      }
      setLeavingBayId(null)
      setFocusedBayId(null)
    }
  }, [focusedBayId])

  const handleHome = () => {
    stopInertia()
    updateSection('gallery')
    setFocusedBayId(null)
    setActiveBayIndex(0)
    scrollSTargetRef.current += loopDelta(wrapS(scrollSTargetRef.current), HERO_START_S)
    setBagOpen(false)
  }

  const fallbackView = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#f4f2ee] px-6 text-center">
      <img
        src="/brand/logo.png"
        alt="Bloxx logo"
        className="mb-4 h-14 w-14 object-contain"
      />
      <h1 className="font-display text-[36px] uppercase text-[#1f1e1b]">Bloxx Gallery</h1>
      <p className="mt-3 max-w-md text-[14px] text-[#5d5851]">
        Interactive 3D rendering is unavailable on this device. Browse the exhibition list or manage works in Admin.
      </p>
      <div className="mt-6 flex gap-4">
        <button
          type="button"
          onClick={() => updateSection('list')}
          className="h-[46px] cursor-pointer border border-[#1f1e1b]/70 px-7 text-[#1f1e1b]"
        >
          <span className="gallery-label">Open List</span>
        </button>
        <button
          type="button"
          onClick={() => updateSection('admin')}
          className="h-[46px] cursor-pointer border border-[#1f1e1b] bg-[#1f1e1b] px-7 text-[#fbfaf8]"
        >
          <span className="gallery-label">Open Admin</span>
        </button>
      </div>
    </div>
  )

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#f4f2ee] select-none ${
        activeSection === 'gallery' && !focusedBayId ? 'touch-none' : ''
      }`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      data-loop-length={Math.round(LOOP_LENGTH)}
      data-perf-mode={perf.isMobile ? (perf.isLowEnd ? 'mobile-low' : 'mobile') : 'desktop'}
    >
      <LoadingOverlay ready={sceneReady} progress={loadProgress} />

      <SceneErrorBoundary fallback={fallbackView}>
        {webglLost ? (
          fallbackView
        ) : (
          <div className="h-full w-full">
            <Canvas
              frameloop={activeSection === 'gallery' ? 'always' : 'never'}
              shadows={perf.enableShadows ? { type: THREE.PCFShadowMap } : false}
              dpr={[1, perf.maxDpr]}
              camera={{ fov: 44, near: 0.1, far: 90, position: [14, 1.62, 10] }}
              gl={{
                antialias: perf.antialias,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.03,
                powerPreference: perf.isMobile ? 'default' : 'high-performance',
              }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault()
                  setWebglLost(true)
                })
              }}
            >
              <CameraRig
                bays={bays}
                scrollSTargetRef={scrollSTargetRef}
                scrollVelocityRef={scrollVelocityRef}
                focusedBayId={focusedBayId}
                artworkSizes={artworkSizes}
                isModalOpen={bagOpen || activeSection !== 'gallery'}
                isMobile={perf.isMobile}
                cameraSRef={cameraSRef}
                cameraUnwrappedSRef={cameraUnwrappedSRef}
                isCameraExitingRef={isCameraExitingRef}
                onActiveChange={handleActiveChange}
              />
              <GalleryScene
                bays={bays}
                activeBayIndex={activeBayIndex}
                focusedBayId={focusedBayId}
                leavingBayId={leavingBayId}
                cameraSRef={cameraSRef}
                perf={perf}
                artworkSizes={artworkSizes}
                artworkFrames={artworkFrames}
                textures={textures}
                onSelectBay={(bay) => {
                  if (!isDraggingRef.current) focusBay(bay)
                }}
                onBackgroundClick={handleBackgroundClick}
              />
            </Canvas>
          </div>
        )}
      </SceneErrorBoundary>

      <TopNav
        activeSection={activeSection}
        bagCount={bagCount}
        isDetailOpen={focusedBayId !== null}
        onSelectSection={updateSection}
        onOpenBag={() => setBagOpen(true)}
        onHome={handleHome}
      />

      {activeBay && (
        <CorridorHUD
          artwork={activeBay.artwork}
          activeIndex={activeBayIndex}
          totalCount={bays.length}
          zoneName={activeZoneName}
          visible={activeSection === 'gallery' && !focusedBayId}
          onPrev={() => stepBay(-1)}
          onNext={() => stepBay(1)}
          onLookCloser={() => focusBay(activeBay)}
        />
      )}

      {focusedBay && (
        <DetailPanel
          artwork={focusedBay.artwork}
          visible={activeSection === 'gallery' && focusedBayId !== null}
          selectedSize={artworkSizes[focusedBay.artwork.id] ?? 'md'}
          selectedFrame={
            artworkFrames[focusedBay.artwork.id] ?? focusedBay.artwork.defaultFrame ?? 'oak'
          }
          quantity={quantity}
          addedFeedback={addedFeedback}
          onSelectSize={handleSelectSize}
          onSelectFrame={handleSelectFrame}
          onChangeQuantity={setQuantity}
          onAddToBag={handleAddToBag}
          onPrev={() => stepBay(-1)}
          onNext={() => stepBay(1)}
          onBack={() => setFocusedBayId(null)}
        />
      )}

      <ListView
        visible={activeSection === 'list'}
        artworks={visibleArtworks}
        artworkFrames={artworkFrames}
        onSelectArtwork={(art) => focusArtworkById(art.id)}
        onOpenAdmin={() => updateSection('admin')}
        onClose={() => updateSection('gallery')}
      />

      <InfoOverlays
        section={activeSection}
        artworks={visibleArtworks}
        onSelectArtwork={(art) => focusArtworkById(art.id)}
        onClose={() => updateSection('gallery')}
      />

      <AdminPage
        visible={activeSection === 'admin'}
        artworks={allManagedArtworks}
        hiddenIds={hiddenSet}
        bayCount={bays.length}
        onAddArtwork={handleAddArtwork}
        onUpdateArtwork={handleUpdateArtwork}
        onDeleteArtwork={handleDeleteArtwork}
        onToggleHidden={handleToggleHidden}
        onMoveArtwork={handleMoveArtwork}
        onResetDefaults={handleResetDefaults}
        onViewIn3D={(art) => focusArtworkById(art.id)}
        onClose={() => updateSection('gallery')}
      />

      <BagDrawer
        open={bagOpen}
        artworks={allManagedArtworks}
        items={bagItems}
        onClose={() => setBagOpen(false)}
        onUpdateQty={handleUpdateBagQty}
        onClearBag={() => setBagItems([])}
        onJumpToArtwork={focusArtworkById}
      />

      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
