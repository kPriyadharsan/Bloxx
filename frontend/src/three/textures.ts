import * as THREE from 'three'
import type { FrameId } from '../data/artworks'

/** Deterministic pseudo-random generator for consistent procedural textures */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Generates a seamless warm museum terrazzo floor texture
 * matching soft speckled cream, terracotta, rose, sage, slate, and ochre chips.
 * Scales texture dimensions cleanly (512 on mobile, 1024 on desktop).
 */
export function createTerrazzoTexture(size = 1024, anisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(4207)
  const scale = size / 1024

  // Bright luminous gallery cream-white terrazzo base
  ctx.fillStyle = '#f5f3ef'
  ctx.fillRect(0, 0, size, size)

  // Subtle tonal stone wash
  const washCount = Math.round(180 * Math.max(0.45, scale))
  for (let i = 0; i < washCount; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = (24 + rand() * 88) * scale
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
    const warm = rand() > 0.5
    grad.addColorStop(0, warm ? 'rgba(244, 238, 232, 0.18)' : 'rgba(255, 255, 255, 0.22)')
    grad.addColorStop(1, 'rgba(245, 243, 239, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Lively refined gallery terrazzo marble chips matching the reference floor
  const chipPalette = [
    '#dc9e98', // blush coral stone
    '#cf8771', // terracotta chip
    '#c8b99f', // warm sand
    '#8fa9b8', // cool sky slate
    '#9bb99f', // soft sage mint
    '#e2d9cb', // chalk ivory
    '#ba907a', // muted amber stone
    '#ce90a4', // dusty rose pebble
    '#dfc57d', // sunny honey ochre
    '#8492a0', // pewter blue-grey
  ]

  const margin = 40 * scale
  const drawChip = (cx: number, cy: number, radius: number, color: string, alpha: number) => {
    const sides = 4 + Math.floor(rand() * 4)
    const angles: number[] = []
    for (let s = 0; s < sides; s++) {
      angles.push((s / sides) * Math.PI * 2 + (rand() - 0.5) * 0.55)
    }
    const radii = angles.map(() => radius * (0.55 + rand() * 0.65))
    const rot = rand() * Math.PI * 2

    const offsets = [
      [0, 0],
      [-size, 0],
      [size, 0],
      [0, -size],
      [0, size],
    ]
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    for (const [ox, oy] of offsets) {
      if (cx + ox < -margin || cx + ox > size + margin || cy + oy < -margin || cy + oy > size + margin) continue
      ctx.beginPath()
      for (let s = 0; s < sides; s++) {
        const a = angles[s] + rot
        const px = cx + ox + Math.cos(a) * radii[s]
        const py = cy + oy + Math.sin(a) * radii[s]
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
    }
  }

  // Fine mineral grain specks
  const fineCount = Math.round(1600 * Math.max(0.42, scale))
  for (let i = 0; i < fineCount; i++) {
    const color = chipPalette[Math.floor(rand() * chipPalette.length)]
    drawChip(rand() * size, rand() * size, (1.5 + rand() * 3.5) * scale, color, 0.35 + rand() * 0.35)
  }

  // Medium characteristic terrazzo marble chips
  const medCount = Math.round(660 * Math.max(0.55, scale))
  for (let i = 0; i < medCount; i++) {
    const color = chipPalette[Math.floor(rand() * chipPalette.length)]
    drawChip(rand() * size, rand() * size, (4.5 + rand() * 9.0) * scale, color, 0.56 + rand() * 0.34)
  }

  // Sparse larger statement pebbles
  const bigCount = Math.round(120 * Math.max(0.6, scale))
  for (let i = 0; i < bigCount; i++) {
    const color = chipPalette[Math.floor(rand() * (chipPalette.length - 1))]
    drawChip(rand() * size, rand() * size, (9.5 + rand() * 11.5) * scale, color, 0.38 + rand() * 0.28)
  }

  ctx.globalAlpha = 1
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = anisotropy
  return tex
}

/**
 * Generates crisp subtle canvas weave bump texture so oil paintings
 * catch realistic museum grazing light.
 */
export function createCanvasBumpTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(991)

  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)

  // Fine linen cross-hatch
  for (let y = 0; y < size; y += 3) {
    const v = 114 + Math.floor(rand() * 24)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(0, y, size, 1)
  }
  for (let x = 0; x < size; x += 3) {
    const v = 116 + Math.floor(rand() * 26)
    ctx.fillStyle = `rgba(${v},${v},${v},0.48)`
    ctx.fillRect(x, 0, 1, size)
  }

  // Subtle impasto brushstroke ridges
  for (let i = 0; i < 160; i++) {
    const x = rand() * size
    const y = rand() * size
    const w = 14 + rand() * 44
    const h = 3 + rand() * 8
    const ang = (rand() - 0.5) * 1.4
    const bright = rand() > 0.5
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.fillStyle = bright ? 'rgba(205,205,205,0.14)' : 'rgba(65,65,65,0.12)'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3.2, 4.0)
  return tex
}

/**
 * Generates realistic wood-grain / brushed-brass PBR diffuse textures for live frame switching.
 */
export function createFrameTexture(frameId: FrameId): THREE.CanvasTexture {
  const w = 512
  const h = 128
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(frameId.charCodeAt(0) * 177 + 13)

  if (frameId === 'brass') {
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#c9ab6b')
    grad.addColorStop(0.45, '#b89655')
    grad.addColorStop(1, '#d3b87a')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 1) {
      const a = 0.04 + rand() * 0.07
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,244,210,${a})` : `rgba(82,62,25,${a})`
      ctx.fillRect(0, y, w, 1)
    }
  } else if (frameId === 'black') {
    ctx.fillStyle = '#22211f'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 90; i++) {
      const y = rand() * h
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(58,56,52,0.22)' : 'rgba(12,11,10,0.34)'
      ctx.lineWidth = 0.8 + rand() * 1.4
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 4, w * 0.7, y + (rand() - 0.5) * 4, w, y)
      ctx.stroke()
    }
  } else if (frameId === 'white') {
    ctx.fillStyle = '#f2efe9'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 70; i++) {
      const y = rand() * h
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(218,213,204,0.25)'
      ctx.lineWidth = 0.9 + rand() * 1.5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y + (rand() - 0.5) * 2)
      ctx.stroke()
    }
  } else if (frameId === 'walnut') {
    ctx.fillStyle = '#5a3d29'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 140; i++) {
      const y = rand() * h
      ctx.strokeStyle = rand() > 0.45 ? 'rgba(42,26,16,0.38)' : 'rgba(128,91,62,0.24)'
      ctx.lineWidth = 0.9 + rand() * 2.4
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * 0.33, y + (rand() - 0.5) * 8, w * 0.66, y + (rand() - 0.5) * 8, w, y + (rand() - 0.5) * 4)
      ctx.stroke()
    }
  } else {
    // Warm honey-toned European white oak matching gallery frames
    ctx.fillStyle = '#b98856'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 150; i++) {
      const y = rand() * h
      ctx.strokeStyle = rand() > 0.44 ? 'rgba(130,86,48,0.28)' : 'rgba(222,184,136,0.28)'
      ctx.lineWidth = 0.8 + rand() * 2.1
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * 0.32, y + (rand() - 0.5) * 7, w * 0.68, y + (rand() - 0.5) * 7, w, y + (rand() - 0.5) * 3)
      ctx.stroke()
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Generates soft blurred contact + directional drop shadow texture behind each framed painting.
 */
export function createFrameShadowTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.clearRect(0, 0, size, size)

  // Soft outer ambient shadow cast softly downward/right like museum skylight bounce
  ctx.save()
  ctx.filter = 'blur(18px)'
  ctx.fillStyle = 'rgba(20, 18, 16, 0.38)'
  ctx.fillRect(42, 46, size - 72, size - 72)
  ctx.restore()

  // Tighter crisp inner contact shadow
  ctx.save()
  ctx.filter = 'blur(6px)'
  ctx.fillStyle = 'rgba(16, 14, 12, 0.42)'
  ctx.fillRect(44, 44, size - 82, size - 80)
  ctx.restore()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Shared plaque texture cache cuts VRAM ~12x around the 33-bay loop by reusing identical title/artist canvases.
 */
const plaqueCache = new Map<string, THREE.CanvasTexture>()

export function getSharedPlaqueTexture(
  title: string,
  artist: string,
  width = 1024,
  anisotropy = 8
): THREE.CanvasTexture {
  const key = `${title}::${artist}::${width}`
  const existing = plaqueCache.get(key)
  if (existing) return existing
  const tex = createPlaqueTexture(title, artist, width, anisotropy)
  plaqueCache.set(key, tex)
  return tex
}

export function disposeSharedPlaqueCache(): void {
  plaqueCache.forEach((t) => t.dispose())
  plaqueCache.clear()
}

export function createPlaqueTexture(
  title: string,
  artist: string,
  w = 1024,
  anisotropy = 8
): THREE.CanvasTexture {
  const h = Math.round(w * 0.25)
  const scale = w / 1024
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  ctx.clearRect(0, 0, w, h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Artwork title — delicate uppercase editorial serif
  ctx.fillStyle = 'rgba(34, 32, 29, 0.88)'
  ctx.font = `400 ${Math.round(72 * scale)}px "Forum", "Cormorant Garamond", Georgia, serif`
  ctx.fillText(title.toUpperCase(), w / 2, Math.round(98 * scale))

  // Artist name — small tracked uppercase sans-serif
  ctx.fillStyle = 'rgba(66, 62, 56, 0.72)'
  ctx.font = `400 ${Math.round(28 * scale)}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`
  drawTrackedText(ctx, artist.toUpperCase(), w / 2, Math.round(166 * scale), 4.4 * scale)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = anisotropy
  return tex
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  tracking: number
) {
  const chars = text.split('')
  const widths = chars.map((c) => ctx.measureText(c).width)
  const totalWidth = widths.reduce((sum, cw) => sum + cw, 0) + tracking * (chars.length - 1)
  let x = centerX - totalWidth / 2
  ctx.textAlign = 'left'
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, y)
    x += widths[i] + tracking
  }
}

/**
 * Generates cool daylight skylight sky glass gradient texture with faint natural cloud softness.
 */
export function createSkylightTexture(): THREE.CanvasTexture {
  const w = 512
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(314)

  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#9bd0f8')
  grad.addColorStop(0.5, '#7bc0f2')
  grad.addColorStop(1, '#a9d7fa')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Wispy daylight clouds
  for (let i = 0; i < 42; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = 45 + rand() * 115
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r)
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.48)')
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = cg
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 1)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Generates a whisper-soft vertical-diagonal morning sunbeam alpha gradient
 * for volumetric skylight sunlight shafts inside sunlit gallery bays.
 */
export function createSunShaftTexture(): THREE.CanvasTexture {
  const w = 128
  const h = 256
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  ctx.clearRect(0, 0, w, h)

  // Vertical falloff: softest right at skylight edge, gentle fade before hitting terrazzo
  const vGrad = ctx.createLinearGradient(0, 0, 0, h)
  vGrad.addColorStop(0.0, 'rgba(255, 246, 224, 0.0)')
  vGrad.addColorStop(0.14, 'rgba(255, 244, 218, 0.85)')
  vGrad.addColorStop(0.55, 'rgba(255, 241, 210, 0.42)')
  vGrad.addColorStop(1.0, 'rgba(255, 238, 200, 0.0)')
  ctx.fillStyle = vGrad
  ctx.fillRect(0, 0, w, h)

  // Soft lateral Gaussian-like beam edges + delicate louver split lines
  ctx.globalCompositeOperation = 'destination-in'
  const hGrad = ctx.createLinearGradient(0, 0, w, 0)
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)')
  hGrad.addColorStop(0.22, 'rgba(255,255,255,0.75)')
  hGrad.addColorStop(0.38, 'rgba(255,255,255,0.22)')
  hGrad.addColorStop(0.52, 'rgba(255,255,255,0.95)')
  hGrad.addColorStop(0.68, 'rgba(255,255,255,0.28)')
  hGrad.addColorStop(0.82, 'rgba(255,255,255,0.70)')
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)')
  ctx.fillStyle = hGrad
  ctx.fillRect(0, 0, w, h)

  ctx.globalCompositeOperation = 'source-over'
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
