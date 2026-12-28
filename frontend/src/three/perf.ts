export interface RenderProfile {
  isMobile: boolean
  isLowEnd: boolean
  maxDpr: number
  wallSlots: number
  floorSlots: number
  loopSegments: number
  terrazzoSize: number
  plaqueWidth: number
  anisotropy: number
  enableShadows: boolean
  enableBump: boolean
  envResolution: number
  antialias: boolean
  /** Offscreen planar floor reflection texture resolution (0 disables real-time mirror pass on weak mobile GPUs) */
  mirrorSize: number
}

/**
 * Computes a deterministic GPU/CPU quality profile tuned for silky 60 FPS on phones & tablets
 * without compromising visual craft or color-spill warmth.
 */
export function detectRenderProfile(): RenderProfile {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      isLowEnd: false,
      maxDpr: 1.75,
      wallSlots: 12,
      floorSlots: 14,
      loopSegments: 320,
      terrazzoSize: 1024,
      plaqueWidth: 1024,
      anisotropy: 8,
      enableShadows: true,
      enableBump: true,
      envResolution: 128,
      antialias: true,
      mirrorSize: 768,
    }
  }

  const nav = navigator as Navigator & { deviceMemory?: number }
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) <= 820
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)
  const isMobile = isMobileUA || (isCoarse && isSmallScreen) || window.innerWidth < 768

  const cores = nav.hardwareConcurrency ?? 4
  const mem = nav.deviceMemory ?? 4
  const isLowEnd = isMobile && (cores <= 4 || mem <= 4)
  const dpr = window.devicePixelRatio || 1

  if (isMobile) {
    return {
      isMobile: true,
      isLowEnd,
      // Cap DPR tightly on high-density phones (3x displays otherwise shade 9x pixels!)
      maxDpr: isLowEnd ? 1.0 : 1.25,
      // Keep lush nearby color spill while trimming fragment shader loop ALU cost for higher mobile FPS
      wallSlots: isLowEnd ? 4 : 5,
      floorSlots: isLowEnd ? 4 : 5,
      loopSegments: isLowEnd ? 156 : 196,
      terrazzoSize: 512,
      plaqueWidth: 512,
      anisotropy: isLowEnd ? 1 : 2,
      // Contact/drop shadow decals & baked AO already keep frames grounded with zero shadow-pass cost
      enableShadows: false,
      enableBump: false,
      envResolution: 64,
      antialias: dpr < 2,
      mirrorSize: isLowEnd ? 0 : 384,
    }
  }

  return {
    isMobile: false,
    isLowEnd: false,
    maxDpr: 1.75,
    wallSlots: 12,
    floorSlots: 14,
    loopSegments: 320,
    terrazzoSize: 1024,
    plaqueWidth: 1024,
    anisotropy: 8,
    enableShadows: true,
    enableBump: true,
    envResolution: 128,
    antialias: true,
    mirrorSize: 768,
  }
}
