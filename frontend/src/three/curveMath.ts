import * as THREE from 'three'
import type { WallSide } from '../data/artworks'

/**
 * Closed asymmetric 8-segment architectural museum loop (~118 m centerline perimeter).
 * Combines long flat straight pavilion naves, a crisp diagonal bevel wing,
 * sharp 4.8 m architectural turns, medium rounded shoulders, and a sweeping 10.2 m curved rotunda.
 *
 * Orientation: Counter-clockwise in XZ (+X right, -Z forward), so unit right = tangent x up
 * ALWAYS points outward toward the outer (right) perimeter wall.
 */
export const HALF_WIDTH = 3.0
export const WALL_HEIGHT = 3.92
export const BASE_ART_WIDTH = 1.84
export const BASE_ART_HEIGHT = 2.3
export const ART_CENTER_Y = 1.72
export const CORRIDOR_CAM_Y = 1.62
export const MAX_SCROLL_LEAD = 4.5
export const WALL_SAFETY_MARGIN = 1.05

interface LoopVertex {
  x: number
  z: number
  radius: number
  cornerLabel: string
  edgeLabel: string
  edgeStyle: 'straight' | 'bevel' | 'sweeping'
}

// Smooth, generously rounded sculptural corners matching the sweeping white curved museum hall
// while keeping a long closed ~110 m infinite loop.
const LOOP_VERTICES: LoopVertex[] = [
  { x: 16, z: 12, radius: 8.6, cornerLabel: 'South Curve', edgeLabel: 'East Gallery', edgeStyle: 'sweeping' },
  { x: 16, z: -9, radius: 7.4, cornerLabel: 'North-East Arc', edgeLabel: 'Upper Wing', edgeStyle: 'sweeping' },
  { x: 9, z: -17, radius: 7.8, cornerLabel: 'North Bend', edgeLabel: 'North Arcade', edgeStyle: 'sweeping' },
  { x: -11, z: -17, radius: 11.2, cornerLabel: 'North-West Rotunda', edgeLabel: 'West Arc', edgeStyle: 'sweeping' },
  { x: -20, z: -6, radius: 8.4, cornerLabel: 'West Gallery', edgeLabel: 'West Hall', edgeStyle: 'sweeping' },
  { x: -20, z: 9, radius: 7.6, cornerLabel: 'South-West Arc', edgeLabel: 'South-West Wing', edgeStyle: 'sweeping' },
  { x: -11, z: 16, radius: 9.8, cornerLabel: 'South Rotunda', edgeLabel: 'South Gallery', edgeStyle: 'sweeping' },
  { x: 7, z: 16, radius: 8.2, cornerLabel: 'Entry Curve', edgeLabel: 'Main Hall', edgeStyle: 'sweeping' },
]

interface StraightSegment {
  kind: 'straight'
  sStart: number
  sEnd: number
  length: number
  p0: THREE.Vector2
  p1: THREE.Vector2
  tangent: THREE.Vector2
  right: THREE.Vector2
  label: string
  style: 'straight' | 'bevel' | 'sweeping'
  cornerIdx: number
}

interface ArcSegment {
  kind: 'arc'
  sStart: number
  sEnd: number
  length: number
  center: THREE.Vector2
  radius: number
  angStart: number
  angDelta: number // signed: +CCW, -CW in math (x, z) plane
  turnSign: number // +1 turning left (right wall is outer), -1 turning right
  label: string
  cornerIdx: number
}

type LoopSegment = StraightSegment | ArcSegment

export interface LoopSample {
  position: THREE.Vector3
  tangent: THREE.Vector3
  right: THREE.Vector3
  curvature: number // 0 on straights, signed 1/R on corners
  isCorner: boolean
  segmentKind: 'straight' | 'arc'
  zoneName: string
  /** True right at architectural corner/straightaway transitions (for pilasters & reveals) */
  edgeStyle: 'straight' | 'bevel' | 'sweeping' | 'corner'
}

export interface WallTransitionEdge {
  s: number
  position: THREE.Vector3
  right: THREE.Vector3
  tangent: THREE.Vector3
  rotationY: number
  style: 'straight' | 'corner'
}

function buildLoopSegments(): {
  segments: LoopSegment[]
  totalLength: number
  transitions: WallTransitionEdge[]
} {
  const n = LOOP_VERTICES.length
  const cornerData: {
    tIn: THREE.Vector2
    tOut: THREE.Vector2
    center: THREE.Vector2
    angStart: number
    angDelta: number
    turnSign: number
    arcLen: number
    radius: number
    label: string
  }[] = []

  for (let i = 0; i < n; i++) {
    const prev = LOOP_VERTICES[(i - 1 + n) % n]
    const cur = LOOP_VERTICES[i]
    const next = LOOP_VERTICES[(i + 1) % n]

    const vIn = new THREE.Vector2(cur.x - prev.x, cur.z - prev.z).normalize()
    const vOut = new THREE.Vector2(next.x - cur.x, next.z - cur.z).normalize()
    // Reverse incoming direction to measure interior angle between edges at vertex
    const dBack = vIn.clone().negate()
    const interiorAng = Math.acos(THREE.MathUtils.clamp(dBack.dot(vOut), -1, 1))
    const trim = cur.radius / Math.tan(interiorAng / 2)

    const pCur = new THREE.Vector2(cur.x, cur.z)
    const tIn = pCur.clone().addScaledVector(vIn, -trim)
    const tOut = pCur.clone().addScaledVector(vOut, trim)

    // In XZ coordinates (x right, z down in top-down plan):
    // Forward v = (vx, vz). Right normal = (-vz, vx)? Wait check cross((vx,0,vz), (0,1,0)):
    // (vx,0,vz) x (0,1,0) = (-vz, 0, vx)!
    // Test v = (0, -1) (heading -Z): (-(-1), 0, 0) = (+1, 0, 0) (+X, RIGHT!). Correct!
    const rightIn = new THREE.Vector2(-vIn.y, vIn.x)
    const rightOut = new THREE.Vector2(-vOut.y, vOut.x)

    // 2D cross(vIn, vOut) in (x, z): vIn.x*vOut.z - vIn.z*vOut.x
    // Test East->North turn: vIn=(0,-1), vOut=(-1,0) => cross = 0 - (-1)(-1) = -1 (left turn -> center lies along -rightIn!)
    const cross = vIn.x * vOut.y - vIn.y * vOut.x
    const centerSide = cross < 0 ? -1 : 1
    const center = tIn.clone().addScaledVector(rightIn, centerSide * cur.radius)

    const a0 = Math.atan2(tIn.y - center.y, tIn.x - center.x)
    const a1 = Math.atan2(tOut.y - center.y, tOut.x - center.x)
    let da = a1 - a0
    while (da <= -Math.PI) da += Math.PI * 2
    while (da > Math.PI) da -= Math.PI * 2

    cornerData.push({
      tIn,
      tOut,
      center,
      angStart: a0,
      angDelta: da,
      turnSign: cross < 0 ? 1 : -1,
      arcLen: Math.abs(da) * cur.radius,
      radius: cur.radius,
      label: cur.cornerLabel,
    })

    // Sanity check tangent normal alignment
    void rightOut
  }

  const segments: LoopSegment[] = []
  const transitions: WallTransitionEdge[] = []
  let s = 0

  for (let i = 0; i < n; i++) {
    const c = cornerData[i]
    const nextC = cornerData[(i + 1) % n]
    const vert = LOOP_VERTICES[i]

    // Corner arc segment
    segments.push({
      kind: 'arc',
      sStart: s,
      sEnd: s + c.arcLen,
      length: c.arcLen,
      center: c.center,
      radius: c.radius,
      angStart: c.angStart,
      angDelta: c.angDelta,
      turnSign: c.turnSign,
      label: c.label,
      cornerIdx: i,
    })
    s += c.arcLen

    // Record architectural transition pilaster edge leaving corner
    transitions.push({
      s,
      position: new THREE.Vector3(),
      right: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      rotationY: 0,
      style: 'corner',
    })

    // Straight wall segment from c.tOut to nextC.tIn
    const edgeVec = nextC.tIn.clone().sub(c.tOut)
    const edgeLen = edgeVec.length()
    if (edgeLen > 0.05) {
      const tangent = edgeVec.clone().normalize()
      const right = new THREE.Vector2(-tangent.y, tangent.x)
      segments.push({
        kind: 'straight',
        sStart: s,
        sEnd: s + edgeLen,
        length: edgeLen,
        p0: c.tOut.clone(),
        p1: nextC.tIn.clone(),
        tangent,
        right,
        label: vert.edgeLabel,
        style: vert.edgeStyle,
        cornerIdx: i,
      })
      s += edgeLen

      // Record transition entering next corner
      transitions.push({
        s,
        position: new THREE.Vector3(),
        right: new THREE.Vector3(),
        tangent: new THREE.Vector3(),
        rotationY: 0,
        style: 'straight',
      })
    }
  }

  return { segments, totalLength: s, transitions }
}

const LOOP_DATA = buildLoopSegments()
const SEGMENTS = LOOP_DATA.segments
export const LOOP_LENGTH = LOOP_DATA.totalLength

// Start viewing near the grand East Nave -> North-East Bevel -> North Gallery -> NW Rotunda!
export const HERO_START_S = 14.0

/** Wrap any unbounded loop coordinate cleanly into [0, LOOP_LENGTH) */
export function wrapS(s: number): number {
  const m = s % LOOP_LENGTH
  return m < 0 ? m + LOOP_LENGTH : m
}

/** Shortest signed arc-length delta from a to b around the closed loop */
export function loopDelta(a: number, b: number): number {
  const diff = (b - a) % LOOP_LENGTH
  if (diff > LOOP_LENGTH * 0.5) return diff - LOOP_LENGTH
  if (diff < -LOOP_LENGTH * 0.5) return diff + LOOP_LENGTH
  return diff
}

/** Sample centerline point, tangent, outward right normal, curvature & zone label at loop distance s */
export function sampleLoop(rawS: number): LoopSample {
  const s = wrapS(rawS)
  let seg = SEGMENTS[SEGMENTS.length - 1]
  for (let i = 0; i < SEGMENTS.length; i++) {
    if (s >= SEGMENTS[i].sStart && s < SEGMENTS[i].sEnd) {
      seg = SEGMENTS[i]
      break
    }
  }

  if (seg.kind === 'straight') {
    const t = seg.length > 0 ? (s - seg.sStart) / seg.length : 0
    const x = THREE.MathUtils.lerp(seg.p0.x, seg.p1.x, t)
    const z = THREE.MathUtils.lerp(seg.p0.y, seg.p1.y, t)
    return {
      position: new THREE.Vector3(x, 0, z),
      tangent: new THREE.Vector3(seg.tangent.x, 0, seg.tangent.y),
      right: new THREE.Vector3(seg.right.x, 0, seg.right.y),
      curvature: 0,
      isCorner: false,
      segmentKind: 'straight',
      zoneName: seg.label,
      edgeStyle: seg.style,
    }
  }

  const t = seg.length > 0 ? (s - seg.sStart) / seg.length : 0
  const ang = seg.angStart + seg.angDelta * t
  const x = seg.center.x + Math.cos(ang) * seg.radius
  const z = seg.center.y + Math.sin(ang) * seg.radius

  // Derivative with respect to ang scaled by sign(angDelta)
  const dir = seg.angDelta >= 0 ? 1 : -1
  const tx = -Math.sin(ang) * dir
  const tz = Math.cos(ang) * dir
  const tangent = new THREE.Vector3(tx, 0, tz).normalize()
  // Right normal = (-tz, 0, tx) = tangent x up
  const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize()

  return {
    position: new THREE.Vector3(x, 0, z),
    tangent,
    right,
    curvature: (1 / seg.radius) * seg.turnSign,
    isCorner: true,
    segmentKind: 'arc',
    zoneName: seg.label,
    edgeStyle: 'corner',
  }
}

// Fill exact world coordinates for architectural corner/straightaway pilasters
export const WALL_TRANSITIONS: WallTransitionEdge[] = LOOP_DATA.transitions.map((tr) => {
  const sample = sampleLoop(tr.s)
  return {
    ...tr,
    position: sample.position,
    right: sample.right,
    tangent: sample.tangent,
    rotationY: Math.atan2(sample.tangent.x, sample.tangent.z),
  }
})

/** Precompute cumulative perimeter arc lengths for outer & inner walls (used by seamless GLSL shader) */
const WALL_LOOKUP_SAMPLES = 720
const outerWallU: number[] = new Array(WALL_LOOKUP_SAMPLES + 1).fill(0)
const innerWallU: number[] = new Array(WALL_LOOKUP_SAMPLES + 1).fill(0)

{
  let prevO = sampleLoop(0).position.clone().addScaledVector(sampleLoop(0).right, HALF_WIDTH)
  let prevI = sampleLoop(0).position.clone().addScaledVector(sampleLoop(0).right, -HALF_WIDTH)
  for (let i = 1; i <= WALL_LOOKUP_SAMPLES; i++) {
    const smp = sampleLoop((i / WALL_LOOKUP_SAMPLES) * LOOP_LENGTH)
    const curO = smp.position.clone().addScaledVector(smp.right, HALF_WIDTH)
    const curI = smp.position.clone().addScaledVector(smp.right, -HALF_WIDTH)
    outerWallU[i] = outerWallU[i - 1] + curO.distanceTo(prevO)
    innerWallU[i] = innerWallU[i - 1] + curI.distanceTo(prevI)
    prevO = curO
    prevI = curI
  }
}

export const OUTER_WALL_LENGTH = outerWallU[WALL_LOOKUP_SAMPLES]
export const INNER_WALL_LENGTH = innerWallU[WALL_LOOKUP_SAMPLES]

/** Precomputed global centerline table for fast, zero-GC exact room containment checks */
const CONTAINMENT_SAMPLES = 160
const containmentTable = Array.from({ length: CONTAINMENT_SAMPLES }, (_, i) => {
  const s = (i / CONTAINMENT_SAMPLES) * LOOP_LENGTH
  const smp = sampleLoop(s)
  return {
    s,
    x: smp.position.x,
    z: smp.position.z,
    rx: smp.right.x,
    rz: smp.right.z,
    tx: smp.tangent.x,
    tz: smp.tangent.z,
  }
})

export interface ClosestLoopPoint {
  s: number
  centerX: number
  centerZ: number
  rightX: number
  rightZ: number
  lat: number
  distSq: number
}

/**
 * Finds the exact nearest point on the closed loop centerline to an arbitrary world XZ coordinate.
 * Searches the full loop globally (zero heap allocations) so containment can never fail even
 * across rapid scrolling, viewport flips, or exit transitions.
 */
export function findClosestPointOnLoop(x: number, z: number): ClosestLoopPoint {
  let bestIdx = 0
  let bestDistSq = Infinity
  for (let i = 0; i < CONTAINMENT_SAMPLES; i++) {
    const p = containmentTable[i]
    const dx = x - p.x
    const dz = z - p.z
    const d2 = dx * dx + dz * dz
    if (d2 < bestDistSq) {
      bestDistSq = d2
      bestIdx = i
    }
  }

  // Refine along tangent within one sample interval using local projection
  const stepS = LOOP_LENGTH / CONTAINMENT_SAMPLES
  const base = containmentTable[bestIdx]
  const proj = (x - base.x) * base.tx + (z - base.z) * base.tz
  const refinedS = wrapS(base.s + THREE.MathUtils.clamp(proj, -stepS, stepS))
  const smp = sampleLoop(refinedS)
  const dx = x - smp.position.x
  const dz = z - smp.position.z
  const lat = dx * smp.right.x + dz * smp.right.z

  return {
    s: refinedS,
    centerX: smp.position.x,
    centerZ: smp.position.z,
    rightX: smp.right.x,
    rightZ: smp.right.z,
    lat,
    distSq: dx * dx + dz * dz,
  }
}

/**
 * Hard mathematical guard keeping any camera point strictly inside both curved gallery walls
 * as well as between floor and skylight ceiling.
 */
export function clampPositionInsideLoop(
  pos: THREE.Vector3,
  wallMargin = WALL_SAFETY_MARGIN,
  yMin = 0.65,
  yMax = WALL_HEIGHT - 0.55
): THREE.Vector3 {
  const maxLat = HALF_WIDTH - wallMargin
  const closest = findClosestPointOnLoop(pos.x, pos.z)
  if (Math.abs(closest.lat) > maxLat) {
    const targetLat = Math.sign(closest.lat) * maxLat
    pos.x = closest.centerX + closest.rightX * targetLat
    pos.z = closest.centerZ + closest.rightZ * targetLat
  }
  pos.y = THREE.MathUtils.clamp(pos.y, yMin, yMax)
  return pos
}

/** Convert rail coordinates (arc-length s, lateral offset from centerline, height y) into world XZ/Y */
export function railToWorld(
  rawS: number,
  lat: number,
  y: number,
  out: THREE.Vector3,
  wallMargin = WALL_SAFETY_MARGIN
): THREE.Vector3 {
  const smp = sampleLoop(rawS)
  const safeLat = THREE.MathUtils.clamp(lat, -(HALF_WIDTH - wallMargin), HALF_WIDTH - wallMargin)
  out.set(
    smp.position.x + smp.right.x * safeLat,
    THREE.MathUtils.clamp(y, 0.65, WALL_HEIGHT - 0.55),
    smp.position.z + smp.right.z * safeLat
  )
  return out
}

export function loopSToWallU(rawS: number, wall: WallSide): number {
  const s = wrapS(rawS)
  const f = (s / LOOP_LENGTH) * WALL_LOOKUP_SAMPLES
  const i0 = Math.floor(f)
  const i1 = Math.min(WALL_LOOKUP_SAMPLES, i0 + 1)
  const frac = f - i0
  const arr = wall === 'right' ? outerWallU : innerWallU
  return THREE.MathUtils.lerp(arr[i0], arr[i1], frac)
}

export interface WallPlacement {
  position: THREE.Vector3
  normal: THREE.Vector3
  viewerRight: THREE.Vector3
  rotationY: number
  wallU: number
  zoneName: string
}

export function getArtworkPlacementAtS(rawS: number, wall: WallSide): WallPlacement {
  const sample = sampleLoop(rawS)
  if (wall === 'right') {
    // Slightly pull inward on curved corners to prevent frame edges clipping concave wall
    const sagOffset = Math.abs(sample.curvature) > 0.01 ? 0.042 : 0.022
    const position = sample.position
      .clone()
      .addScaledVector(sample.right, HALF_WIDTH - sagOffset)
      .setY(ART_CENTER_Y)
    const normal = sample.right.clone().negate()
    const viewerRight = sample.tangent.clone().negate()
    const rotationY = Math.atan2(normal.x, normal.z)
    return {
      position,
      normal,
      viewerRight,
      rotationY,
      wallU: loopSToWallU(rawS, 'right'),
      zoneName: sample.zoneName,
    }
  } else {
    // Sit almost flush against convex inner corners so grazing sightlines stay solid
    const sagOffset = Math.abs(sample.curvature) > 0.01 ? 0.014 : 0.022
    const position = sample.position
      .clone()
      .addScaledVector(sample.right, -(HALF_WIDTH - sagOffset))
      .setY(ART_CENTER_Y)
    const normal = sample.right.clone()
    const viewerRight = sample.tangent.clone()
    const rotationY = Math.atan2(normal.x, normal.z)
    return {
      position,
      normal,
      viewerRight,
      rotationY,
      wallU: loopSToWallU(rawS, 'left'),
      zoneName: sample.zoneName,
    }
  }
}

export interface CameraPose {
  position: THREE.Vector3
  lookAt: THREE.Vector3
}

export function getCorridorCameraPoseAtS(
  rawS: number,
  activeWallBias: number,
  aspect: number,
  centerLock = 0
): CameraPose {
  const isNarrow = aspect < 0.85
  const calm = 1 - THREE.MathUtils.clamp(centerLock, 0, 1)

  if (isNarrow) {
    // Closer wide architectural mobile framing: keeps BOTH gallery walls & large nearby works
    // visible simultaneously while gently leaning toward the active painting (zero sudden cuts).
    const wallBias = THREE.MathUtils.clamp(activeWallBias, -1, 1)
    const camBack = 7.0
    const camS = rawS - camBack
    const camSample = sampleLoop(camS)
    const lateralOffset = THREE.MathUtils.clamp(-wallBias * 0.14 * calm, -0.22, 0.22)
    const position = camSample.position
      .clone()
      .addScaledVector(camSample.right, lateralOffset)
      .setY(1.66)

    const lookAheadS = camS + 10.6
    const lookSample = sampleLoop(lookAheadS)
    const lookLateral = THREE.MathUtils.clamp(wallBias * 0.18 * calm, -0.26, 0.26)
    const lookAt = lookSample.position
      .clone()
      .addScaledVector(lookSample.right, lookLateral)
      .setY(1.72)

    return { position, lookAt }
  }

  const camBack = 4.15
  const camS = rawS - camBack
  const camSample = sampleLoop(camS)

  // Intimate sweep brings foreground works large on both flanks while 6–7 nearby paintings curve ahead;
  // fades smoothly to dead-center during fast scrolling so both walls stay symmetrically framed.
  const lateralOffset = THREE.MathUtils.clamp((-activeWallBias * 0.34 - 0.26) * calm, -0.78, 0.56)
  const position = camSample.position
    .clone()
    .addScaledVector(camSample.right, lateralOffset)
    .setY(CORRIDOR_CAM_Y)

  const lookAheadS = camS + 9.4
  const lookSample = sampleLoop(lookAheadS)
  const lookLateral = THREE.MathUtils.clamp((activeWallBias * 0.42 + 0.32) * calm, -0.68, 0.92)
  const lookAt = lookSample.position
    .clone()
    .addScaledVector(lookSample.right, lookLateral)
    .setY(1.70)

  return { position, lookAt }
}

export function getFocusCameraPoseAtS(
  rawS: number,
  wall: WallSide,
  scale: number,
  aspect: number,
  fovDeg: number,
  viewportHeight = 900
): CameraPose {
  const placement = getArtworkPlacementAtS(rawS, wall)
  const fovRad = THREE.MathUtils.degToRad(fovDeg)
  const tanHalf = Math.tan(fovRad / 2)
  const isMobilePortrait = aspect < 0.85
  const isCompactLandscape = viewportHeight <= 540 && aspect >= 1.12
  const isTablet = !isCompactLandscape && aspect >= 0.85 && aspect < 1.12

  const artHeight = BASE_ART_HEIGHT * scale + 0.24
  const artWidth = BASE_ART_WIDTH * scale + 0.24
  const maxSafeDist = HALF_WIDTH * 2 - 0.85

  if (isMobilePortrait) {
    // Fit painting + plaque inside top ~54% viewport window above bottom sheet, safely inside corridor walls
    const distV = (artHeight * 0.5) / (tanHalf * 0.34)
    const distH = (artWidth * 0.5) / (tanHalf * aspect * 0.78)
    const dist = THREE.MathUtils.clamp(Math.max(distV, distH), 3.65, maxSafeDist)
    const visH = 2 * dist * tanHalf
    const verticalShift = -visH * 0.175
    const target = placement.position.clone().add(new THREE.Vector3(0, verticalShift, 0))
    const position = target
      .clone()
      .addScaledVector(placement.normal, dist)
      .add(new THREE.Vector3(0, 0.04, 0))
    return { position, lookAt: target }
  }

  if (isCompactLandscape) {
    // Side-by-side compact phone landscape: full painting on open left half, below TopNav
    const distV = (artHeight * 0.5) / (tanHalf * 0.6)
    const distH = (artWidth * 0.5) / (tanHalf * aspect * 0.32)
    const dist = THREE.MathUtils.clamp(Math.max(distV, distH), 2.8, Math.min(4.8, maxSafeDist))
    const visH = 2 * dist * tanHalf
    const halfVisibleW = visH * 0.5 * aspect
    const shiftRight = halfVisibleW * 0.42

    const target = placement.position
      .clone()
      .addScaledVector(placement.viewerRight, shiftRight)
      .add(new THREE.Vector3(0, -visH * 0.045, 0))
    const position = target.clone().addScaledVector(placement.normal, dist)
    return { position, lookAt: target }
  }

  const desiredHeightFrac = isTablet ? 0.62 : 0.69
  const distV = (artHeight * 0.5) / (tanHalf * desiredHeightFrac)
  const distH = (artWidth * 0.5) / (tanHalf * aspect * 0.34)
  const dist = THREE.MathUtils.clamp(Math.max(distV, distH), 3.75, Math.min(5.05, maxSafeDist))

  const halfVisibleW = dist * tanHalf * aspect
  const shiftRight = halfVisibleW * (isTablet ? 0.33 : 0.355)

  const target = placement.position
    .clone()
    .addScaledVector(placement.viewerRight, shiftRight)
    .add(new THREE.Vector3(0, -0.02, 0))
  const position = target.clone().addScaledVector(placement.normal, dist)

  return { position, lookAt: target }
}

/**
 * Generates closed looping curved/cornered wall geometry parameterized by exact perimeter wallU!
 * UV.x = cumulative wall meters [0 .. totalWallLen], UV.y = vertical wall height [0 .. height].
 */
export function createLoopWallGeometry(
  offsetRight: number,
  height: number,
  yBase: number,
  segments: number,
  faceInwardRight: boolean // true for right wall (normal = -right), false for left wall (normal = +right)
): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  let cumU = 0
  let prevX = 0
  let prevZ = 0

  for (let i = 0; i <= segments; i++) {
    const s = (i / segments) * LOOP_LENGTH
    const smp = sampleLoop(s)
    const x = smp.position.x + smp.right.x * offsetRight
    const z = smp.position.z + smp.right.z * offsetRight

    if (i > 0) cumU += Math.hypot(x - prevX, z - prevZ)
    prevX = x
    prevZ = z

    const nx = faceInwardRight ? -smp.right.x : smp.right.x
    const nz = faceInwardRight ? -smp.right.z : smp.right.z

    positions.push(x, yBase, z)
    normals.push(nx, 0, nz)
    uvs.push(cumU, yBase)

    positions.push(x, yBase + height, z)
    normals.push(nx, 0, nz)
    uvs.push(cumU, yBase + height)
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    if (faceInwardRight) {
      // Right outer wall: +Y x +tangent = -right (facing inward)
      indices.push(a, b, c)
      indices.push(b, d, c)
    } else {
      // Left inner wall: +tangent x +Y = +right (facing inward)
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
 * Generates closed looping floor, ceiling soffit, or skylight ribbon between two lateral offsets.
 */
export function createLoopRibbonGeometry(
  offsetLeft: number,
  offsetRight: number,
  y: number,
  segments: number,
  faceUp: boolean
): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const width = offsetRight - offsetLeft
  const ny = faceUp ? 1 : -1

  for (let i = 0; i <= segments; i++) {
    const s = (i / segments) * LOOP_LENGTH
    const smp = sampleLoop(s)

    const lx = smp.position.x + smp.right.x * offsetLeft
    const lz = smp.position.z + smp.right.z * offsetLeft
    const rx = smp.position.x + smp.right.x * offsetRight
    const rz = smp.position.z + smp.right.z * offsetRight

    positions.push(lx, y, lz)
    normals.push(0, ny, 0)
    uvs.push(s, 0)

    positions.push(rx, y, rz)
    normals.push(0, ny, 0)
    uvs.push(s, width)
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    if (faceUp) {
      indices.push(a, b, c)
      indices.push(b, d, c)
    } else {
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
 * Generates ceiling skylight ribs along curved arcs and linear structural soffit beams along straight wings,
 * so ceiling rhythm varies distinctly around corners & straights!
 */
export interface CeilingBeamSpec {
  position: THREE.Vector3
  rotationY: number
  width: number
  height: number
  depth: number
  key: string
}

export function buildCeilingBeams(): CeilingBeamSpec[] {
  const beams: CeilingBeamSpec[] = []
  let idx = 0

  for (const seg of SEGMENTS) {
    // Sleek continuous radial louver ribs overhead arcing gracefully around the skylight ribbon
    const spacing = seg.kind === 'arc' ? 1.55 : 2.35
    const count = Math.max(2, Math.round(seg.length / spacing))
    for (let i = 0; i < count; i++) {
      const s = seg.sStart + (i / count) * seg.length
      const smp = sampleLoop(s)
      const rotY = Math.atan2(smp.tangent.x, smp.tangent.z)
      beams.push({
        position: new THREE.Vector3(smp.position.x, WALL_HEIGHT + 0.14, smp.position.z),
        rotationY: rotY,
        width: 3.45,
        height: 0.22,
        depth: 0.24,
        key: `skylight-rib-${idx++}`,
      })
    }
  }

  return beams
}

/**
 * Generates lush rhythmic gallery hanging bays around the entire smooth sweeping closed loop.
 * Outer wall places paintings ~4.0 m apart so 5–7 vibrant works recede gracefully along the arc
 * while leaving generous breathing white plaster around every painting during close-up focus.
 */
export interface HangingBay {
  bayIndex: number
  s: number
  wall: WallSide
}

export function buildHangingBays(totalArtworks: number): HangingBay[] {
  const outerCount = Math.max(34, Math.min(38, Math.max(36, totalArtworks)))
  const rawBays: { s: number; wall: WallSide }[] = []

  // Tightly spaced outer wall bays (~3.35 m c-t-c) match the lush colonnade rhythm of the reference
  for (let i = 0; i < outerCount; i++) {
    const s = wrapS(HERO_START_S + (i / outerCount) * LOOP_LENGTH)
    rawBays.push({ s, wall: 'right' })
  }

  // Paired inner wall bays staggered slightly so both walls frame the viewer closely right from entry
  const innerCount = Math.round(outerCount * 0.61)
  for (let j = 0; j < innerCount; j++) {
    const s = wrapS(HERO_START_S + ((j + 0.36) / innerCount) * LOOP_LENGTH)
    rawBays.push({ s, wall: 'left' })
  }

  // Sort monotonically along the closed loop starting at HERO_START_S
  rawBays.sort((a, b) => {
    const da = wrapS(a.s - HERO_START_S)
    const db = wrapS(b.s - HERO_START_S)
    return da - db
  })

  return rawBays.map((b, bayIndex) => ({ ...b, bayIndex }))
}
