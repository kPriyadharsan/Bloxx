import * as THREE from 'three'
import type { WallSide } from '../data/artworks'

/**
 * Analytic circular-arc gallery corridor geometry.
 * Centerline arc runs around (-ARC_RADIUS, 0, 0) with radius ARC_RADIUS.
 * Walking with increasing phi curves smoothly LEFT toward -X, -Z.
 */
export const ARC_RADIUS = 20.5
export const HALF_WIDTH = 3.55
export const WALL_HEIGHT = 4.55

export const R_OUTER = ARC_RADIUS + HALF_WIDTH // Right concave wall (24.05 m)
export const R_INNER = ARC_RADIUS - HALF_WIDTH // Left convex wall (16.95 m)

/** Total curved gallery sweep angle (radians) */
export const PHI_START = -0.32
export const PHI_END = 1.56
export const PHI_SPAN = PHI_END - PHI_START

/** Default hanging dimensions for 60 x 75 cm (4:5 aspect) in world meters */
export const BASE_ART_WIDTH = 1.42
export const BASE_ART_HEIGHT = 1.775
export const ART_CENTER_Y = 1.88

export const CORRIDOR_CAM_Y = 1.62

/** Convert centerline angle phi to point on arc at a given radius */
export function arcPoint(phi: number, radius: number = ARC_RADIUS, y = 0): THREE.Vector3 {
  return new THREE.Vector3(-ARC_RADIUS + radius * Math.cos(phi), y, -radius * Math.sin(phi))
}

/** Unit forward tangent vector along the corridor (direction of increasing phi) */
export function arcTangent(phi: number): THREE.Vector3 {
  return new THREE.Vector3(-Math.sin(phi), 0, -Math.cos(phi)).normalize()
}

/** Unit radial vector pointing from corridor center toward the RIGHT (outer) wall */
export function arcRight(phi: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(phi), 0, -Math.sin(phi)).normalize()
}

export interface WallPlacement {
  position: THREE.Vector3
  /** Unit normal pointing INTO the corridor from the wall face */
  normal: THREE.Vector3
  /** Tangent pointing to the viewer's RIGHT when facing the artwork straight-on */
  viewerRight: THREE.Vector3
  /** Y-axis Euler rotation so mesh local +Z faces inward along normal */
  rotationY: number
  wallRadius: number
}

export function getArtworkPlacement(phi: number, wall: WallSide): WallPlacement {
  const right = arcRight(phi)
  if (wall === 'right') {
    const wallRadius = R_OUTER
    // Offset slightly inward from concave wall so frame corners clear the curve cleanly
    const position = arcPoint(phi, wallRadius - 0.032, ART_CENTER_Y)
    const normal = right.clone().negate()
    // When facing a right-wall artwork (looking along +right), viewer's right is -tangent (Wait: +right x +up = ?
    // Check: facing direction = -normal = +right = (cos,0,-sin). viewerRight = facing x up = (cos,0,-sin) x (0,1,0) = (sin,0,cos) = -tangent.
    // Let's double check at phi=0: facing (+1,0,0), up (0,1,0), viewer's right is (+Z)=(0,0,1)=-tangent. Correct!
    const viewerRight = arcTangent(phi).negate()
    const rotationY = phi - Math.PI / 2
    return { position, normal, viewerRight, rotationY, wallRadius }
  } else {
    const wallRadius = R_INNER
    // Sit almost flush against convex inner wall so grazing angles never reveal a floating edge gap
    const position = arcPoint(phi, wallRadius + 0.008, ART_CENTER_Y)
    const normal = right.clone()
    // Facing direction = -normal = -right = (-cos,0,sin). viewerRight = facing x up = (-sin,0,-cos) = +tangent.
    // Check at phi=0: facing (-1,0,0), up (0,1,0), viewer's right is (-Z)=(0,0,-1)=+tangent. Correct!
    const viewerRight = arcTangent(phi)
    const rotationY = phi + Math.PI / 2
    return { position, normal, viewerRight, rotationY, wallRadius }
  }
}

export interface CameraPose {
  position: THREE.Vector3
  lookAt: THREE.Vector3
}

/**
 * Compute smooth corridor walkthrough camera pose for a continuous artwork index t ∈ [0, count - 1].
 * Keeps camera framed cleanly inside the curved two-wall gallery showing sweeping rows ahead.
 */
export function getCorridorCameraPose(
  phi: number,
  activeWallBias: number, // -1 (left) to +1 (right)
  aspect: number
): CameraPose {
  // Stand slightly behind the hero artwork so it frames boldly in the foreground right (ref_00 composition)
  const isNarrow = aspect < 0.85
  const camBackPhi = isNarrow ? 0.28 : 0.275
  const camPhi = phi - camBackPhi

  // Keep camera slightly left of centerline for dramatic sweeping right-wall vistas
  const lateralOffset = THREE.MathUtils.clamp(-activeWallBias * 0.56 - 0.14, -1.0, 0.9)
  const camRadius = ARC_RADIUS + lateralOffset

  const position = arcPoint(camPhi, camRadius, isNarrow ? 1.66 : CORRIDOR_CAM_Y)

  // Look generously down the curving gallery while gently leaning toward the active wall
  const lookAheadPhi = camPhi + (isNarrow ? 0.36 : 0.45)
  const lookLateral = THREE.MathUtils.clamp(activeWallBias * 0.78 + 0.28, -1.05, 1.35)
  const lookAt = arcPoint(lookAheadPhi, ARC_RADIUS + lookLateral, 1.78)

  return { position, lookAt }
}

/**
 * Compute exact front-on focus camera pose for inspecting a clicked artwork.
 * On desktop/landscape, shifts the lookAt target right along viewerRight so the artwork
 * rests cleanly left-of-center (~36% viewport X), leaving open tinted wall for the detail panel.
 */
export function getFocusCameraPose(
  phi: number,
  wall: WallSide,
  scale: number,
  aspect: number,
  fovDeg: number
): CameraPose {
  const placement = getArtworkPlacement(phi, wall)
  const fovRad = THREE.MathUtils.degToRad(fovDeg)
  const isMobilePortrait = aspect < 0.85
  const isTablet = aspect >= 0.85 && aspect < 1.12

  const artHeight = BASE_ART_HEIGHT * scale + 0.22 // include frame & plaque margin
  const artWidth = BASE_ART_WIDTH * scale + 0.22

  if (isMobilePortrait) {
    // Frame entire painting + wall plaque cleanly in the upper 46% above the bottom detail sheet
    const distV = (artHeight * 0.5) / (Math.tan(fovRad / 2) * 0.42)
    const distH = (artWidth * 0.5) / (Math.tan(fovRad / 2) * aspect * 0.66)
    const dist = Math.max(distV, distH, 4.1)
    const verticalShift = -artHeight * 0.54
    const target = placement.position.clone().add(new THREE.Vector3(0, verticalShift, 0))
    const position = target
      .clone()
      .addScaledVector(placement.normal, dist)
      .add(new THREE.Vector3(0, 0.06, 0))
    return { position, lookAt: target }
  }

  // Landscape desktop / laptop / tablet: painting sits cleanly left of center with zero neighboring frame bleed
  const desiredHeightFrac = isTablet ? 0.62 : 0.68
  const distV = (artHeight * 0.5) / (Math.tan(fovRad / 2) * desiredHeightFrac)
  const distH = (artWidth * 0.5) / (Math.tan(fovRad / 2) * aspect * 0.34)
  const dist = THREE.MathUtils.clamp(Math.max(distV, distH), 2.65, 3.85)

  const halfVisibleW = dist * Math.tan(fovRad / 2) * aspect
  // Shift lookAt rightward so painting appears left-of-center while keeping calm empty wall behind DetailPanel
  const shiftRight = halfVisibleW * (isTablet ? 0.32 : 0.34)

  const target = placement.position
    .clone()
    .addScaledVector(placement.viewerRight, shiftRight)
    .add(new THREE.Vector3(0, -0.04, 0))

  const position = target.clone().addScaledVector(placement.normal, dist)

  return { position, lookAt: target }
}

/**
 * Create a curved wall cylinder band geometry covering [phiStart, phiEnd] at exact radius R.
 * Normals face cleanly inward (right wall) or outward (left wall).
 */
export function createCurvedWallGeometry(
  radius: number,
  height: number,
  phiStart: number,
  phiEnd: number,
  segments: number,
  faceInward: boolean
): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const arcLen = Math.abs(phiEnd - phiStart) * radius

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const phi = phiStart + (phiEnd - phiStart) * t
    const cos = Math.cos(phi)
    const sin = Math.sin(phi)

    const x = -ARC_RADIUS + radius * cos
    const z = -radius * sin
    const nx = faceInward ? -cos : cos
    const nz = faceInward ? sin : -sin
    const u = t * arcLen

    // Bottom vertex (y = 0)
    positions.push(x, 0, z)
    normals.push(nx, 0, nz)
    uvs.push(u, 0)

    // Top vertex (y = height)
    positions.push(x, height, z)
    normals.push(nx, 0, nz)
    uvs.push(u, height)
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    if (faceInward) {
      // Right outer wall: normal must point along +Y x +tangent = -N_out (into corridor)
      indices.push(a, b, c)
      indices.push(b, d, c)
    } else {
      // Left inner wall: normal must point along +tangent x +Y = +N_out (into corridor)
      indices.push(a, c, b)
      indices.push(b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}

/**
 * Create curved floor or ceiling ribbon geometry between R_INNER and R_OUTER.
 */
export function createCurvedRibbonGeometry(
  rInner: number,
  rOuter: number,
  y: number,
  phiStart: number,
  phiEnd: number,
  segments: number,
  faceUp: boolean
): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const arcLen = Math.abs(phiEnd - phiStart) * ARC_RADIUS
  const width = rOuter - rInner
  const ny = faceUp ? 1 : -1

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const phi = phiStart + (phiEnd - phiStart) * t
    const cos = Math.cos(phi)
    const sin = Math.sin(phi)
    const u = t * arcLen

    // Inner edge
    positions.push(-ARC_RADIUS + rInner * cos, y, -rInner * sin)
    normals.push(0, ny, 0)
    uvs.push(u, 0)

    // Outer edge
    positions.push(-ARC_RADIUS + rOuter * cos, y, -rOuter * sin)
    normals.push(0, ny, 0)
    uvs.push(u, width)
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    if (faceUp) {
      // Floor: (b - a) x (c - a) = +N_out x +tangent = +Y
      indices.push(a, b, c)
      indices.push(b, d, c)
    } else {
      // Ceiling / skylight: normal = -Y (facing down into corridor)
      indices.push(a, c, b)
      indices.push(b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  return geo
}
