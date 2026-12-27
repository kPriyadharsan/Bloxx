import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { FRAME_OPTIONS, getSizeOption } from '../data/artworks'
import type { FrameId, SizeId } from '../data/artworks'
import type { RenderProfile } from './perf'
import {
  ART_CENTER_Y,
  BASE_ART_HEIGHT,
  BASE_ART_WIDTH,
  HALF_WIDTH,
  INNER_WALL_LENGTH,
  OUTER_WALL_LENGTH,
  WALL_HEIGHT,
  WALL_TRANSITIONS,
  buildCeilingBeams,
  createLoopRibbonGeometry,
  createLoopWallGeometry,
  getArtworkPlacementAtS,
  loopDelta,
  loopSToWallU,
} from './curveMath'
import {
  createCanvasBumpTexture,
  createFrameShadowTexture,
  createFrameTexture,
  createSkylightTexture,
  createTerrazzoTexture,
  disposeSharedPlaqueCache,
} from './textures'
import { ArtworkFrame } from './ArtworkFrame'
import type { GalleryBayInstance } from './ArtworkFrame'

// Max GLSL uniform array slots (desktop fills up to 12/14, mobile runs lightweight 6/6 loop!)
const MAX_WALL_SLOTS = 12
const MAX_FLOOR_SLOTS = 14

const WALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const WALL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  uniform float uWallHeight;
  uniform float uWallLen;
  uniform float uArtCount;
  uniform float uArtU[${MAX_WALL_SLOTS}];
  uniform float uArtScale[${MAX_WALL_SLOTS}];
  uniform float uArtFocus[${MAX_WALL_SLOTS}];
  uniform vec3 uArtColorA[${MAX_WALL_SLOTS}];
  uniform vec3 uArtColorB[${MAX_WALL_SLOTS}];
  uniform float uArtBaseW;
  uniform float uArtBaseH;
  uniform float uArtCenterY;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // True LINEAR albedo for warm museum lime plaster (#f3f1ec after ACES + sRGB)
    vec3 baseWhite = vec3(0.84, 0.828, 0.806);

    float topGrad = smoothstep(2.6, uWallHeight, vUv.y);
    float bayWave = 0.5 + 0.5 * sin(vUv.x * 1.45 + 0.3);
    vec3 skyWash = vec3(0.56, 0.74, 0.94);
    vec3 color = mix(baseWhite, mix(vec3(0.89, 0.89, 0.885), skyWash, 0.24), topGrad * (0.45 + 0.32 * bayWave));

    vec3 tintAccum = vec3(0.0);
    float weightAccum = 0.0;

    for (int i = 0; i < ${MAX_WALL_SLOTS}; i++) {
      if (float(i) >= uArtCount) break;
      float s = uArtScale[i];
      float hw = uArtBaseW * 0.5 * s;
      float hh = uArtBaseH * 0.5 * s;
      float focus = uArtFocus[i];

      float dx = vUv.x - uArtU[i];
      dx = dx - uWallLen * floor((dx + uWallLen * 0.5) / uWallLen);
      vec2 d = vec2(dx, vUv.y - uArtCenterY);

      vec2 q = max(abs(d) - vec2(hw, hh), vec2(0.0));
      float dEdge = length(q);

      float bottomFactor = smoothstep(0.15 * hh, -hh * 1.15, d.y);
      vec3 artHue = mix(uArtColorA[i], uArtColorB[i], bottomFactor * 0.38);

      float luma = dot(artHue, vec3(0.2126, 0.7152, 0.0722));
      vec3 vividPigment = clamp(mix(vec3(luma), artHue, 1.32), 0.0, 1.0);
      vec3 softPigment = mix(vividPigment, vec3(0.88, 0.865, 0.845), 0.11);

      float innerGlow = exp(-dEdge * mix(1.9, 1.25, focus)) * mix(0.86, 1.28, focus);
      float haloRadius = mix(1.28, 1.98, focus);
      float outerGlow = exp(-pow(dEdge / haloRadius, 1.38)) * mix(0.58, 0.88, focus);

      float ellipDist = length(vec2(d.x / (hw + 1.8), d.y / (hh + 1.45)));
      float ambientWash = smoothstep(1.42, 0.05, ellipDist) * mix(0.20, 0.42, focus);

      float w = innerGlow + outerGlow + ambientWash;
      tintAccum += softPigment * w;
      weightAccum += w;
    }

    if (weightAccum > 0.0001) {
      vec3 avgPigment = tintAccum / weightAccum;
      float blendAmt = clamp(1.0 - exp(-weightAccum * 1.05), 0.0, 0.90);
      color = mix(color, avgPigment, blendAmt * 0.80);
      color *= mix(1.0, 0.92, blendAmt * 0.58);
    }

    float floorAO = smoothstep(0.0, 0.36, vUv.y);
    color *= mix(0.76, 1.0, floorAO);

    float ceilAO = smoothstep(uWallHeight, uWallHeight - 0.24, vUv.y);
    color *= mix(0.88, 1.0, ceilAO);

    float grain = (hash21(vUv * 85.0) - 0.5) * 0.011;
    color += vec3(grain);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const FLOOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const FLOOR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  uniform sampler2D uTerrazzoMap;
  uniform float uWidth;
  uniform float uArtCount;
  uniform vec2 uArtPosXZ[${MAX_FLOOR_SLOTS}];
  uniform vec2 uArtNormalXZ[${MAX_FLOOR_SLOTS}];
  uniform float uArtFocus[${MAX_FLOOR_SLOTS}];
  uniform vec3 uArtFloorColor[${MAX_FLOOR_SLOTS}];

  void main() {
    vec2 tileUv = vWorldPos.xz * 0.285;
    vec3 terrazzo = texture2D(uTerrazzoMap, tileUv).rgb;

    float across = vUv.y / uWidth;
    float centerLight = exp(-pow((across - 0.5) * 2.1, 2.0));
    float skylightBay = 0.5 + 0.5 * sin(vWorldPos.x * 0.42 + vWorldPos.z * 0.35);

    vec3 floorColor = terrazzo * mix(vec3(0.84, 0.825, 0.805), vec3(0.93, 0.955, 0.98), centerLight * (0.58 + 0.30 * skylightBay));

    float distEdge = min(vUv.y, uWidth - vUv.y);
    float inlay = smoothstep(0.025, 0.0, abs(distEdge - 0.44));
    floorColor = mix(floorColor, vec3(0.75, 0.725, 0.69), inlay * 0.55);

    vec3 reflAccum = vec3(0.0);
    float reflWeight = 0.0;

    for (int i = 0; i < ${MAX_FLOOR_SLOTS}; i++) {
      if (float(i) >= uArtCount) break;
      vec2 rel = vWorldPos.xz - uArtPosXZ[i];
      vec2 n = uArtNormalXZ[i];
      vec2 t = vec2(-n.y, n.x);
      float dPerp = dot(rel, n);
      if (dPerp < -0.25) continue;
      float dAlong = dot(rel, t);
      float focus = uArtFocus[i];

      float alongFalloff = exp(-pow(dAlong / mix(1.6, 2.05, focus), 2.0));
      float depthFalloff = exp(-pow(max(dPerp, 0.0) / mix(2.75, 3.6, focus), 1.38));
      float pool = alongFalloff * depthFalloff * mix(0.55, 0.82, focus);

      float nearWallRefl = exp(-pow(dAlong / 1.02, 2.0)) * exp(-pow((dPerp - 0.6) / 1.25, 2.0)) * mix(0.28, 0.48, focus);

      float w = pool + nearWallRefl;
      reflAccum += uArtFloorColor[i] * w;
      reflWeight += w;
    }

    if (reflWeight > 0.0001) {
      vec3 avgRefl = reflAccum / reflWeight;
      float blend = clamp(1.0 - exp(-reflWeight * 1.15), 0.0, 0.70);
      floorColor = mix(floorColor, avgRefl * 0.94 + vec3(0.06), blend * 0.78);
    }

    float coveAO = smoothstep(0.0, 0.52, distEdge);
    floorColor *= mix(0.76, 1.0, coveAO);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
    vec3 skyReflect = vec3(0.70, 0.83, 0.96);
    floorColor = mix(floorColor, skyReflect, fresnel * (0.24 + 0.16 * centerLight));

    gl_FragColor = vec4(floorColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

interface GallerySceneProps {
  bays: GalleryBayInstance[]
  activeBayIndex: number
  focusedBayId: string | null
  cameraSRef: MutableRefObject<number>
  perf: RenderProfile
  artworkSizes: Record<string, SizeId>
  artworkFrames: Record<string, FrameId>
  textures: Record<string, THREE.Texture>
  onSelectBay: (bay: GalleryBayInstance) => void
  onHoverBay?: (bayId: string | null) => void
  onBackgroundClick: () => void
}

export function GalleryScene({
  bays,
  activeBayIndex,
  focusedBayId,
  cameraSRef,
  perf,
  artworkSizes,
  artworkFrames,
  textures,
  onSelectBay,
  onHoverBay,
  onBackgroundClick,
}: GallerySceneProps) {
  const bayMeta = useMemo(() => {
    return bays.map((b) => {
      const p = getArtworkPlacementAtS(b.s, b.wall)
      return {
        bay: b,
        wallU: loopSToWallU(b.s, b.wall),
        posXZ: new THREE.Vector2(p.position.x, p.position.z),
        normalXZ: new THREE.Vector2(p.normal.x, p.normal.z),
        colorA: new THREE.Color(b.artwork.spillColor),
        colorB: new THREE.Color(b.artwork.secondaryColor),
        floorColor: new THREE.Color(b.artwork.floorColor),
      }
    })
  }, [bays])

  const rightMeta = useMemo(() => bayMeta.filter((m) => m.bay.wall === 'right'), [bayMeta])
  const leftMeta = useMemo(() => bayMeta.filter((m) => m.bay.wall === 'left'), [bayMeta])

  // Lower segment count on mobile (156–196 vs 320) keeps corners silky while cutting vertex cost ~40%
  const geometries = useMemo(() => {
    const SEG = perf.loopSegments
    const outerWall = createLoopWallGeometry(HALF_WIDTH, WALL_HEIGHT, 0, SEG, true)
    const innerWall = createLoopWallGeometry(-HALF_WIDTH, WALL_HEIGHT, 0, SEG, false)
    const floor = createLoopRibbonGeometry(-HALF_WIDTH, HALF_WIDTH, 0, SEG, true)

    const outerBase = createLoopWallGeometry(HALF_WIDTH - 0.015, 0.09, 0, SEG, true)
    const innerBase = createLoopWallGeometry(-(HALF_WIDTH - 0.015), 0.09, 0, SEG, false)

    const soffitLeft = createLoopRibbonGeometry(-HALF_WIDTH, -2.1, WALL_HEIGHT, SEG, false)
    const soffitRight = createLoopRibbonGeometry(2.1, HALF_WIDTH, WALL_HEIGHT, SEG, false)
    const skylightGlass = createLoopRibbonGeometry(-2.45, 2.45, WALL_HEIGHT + 0.56, SEG, false)
    const cofferLeft = createLoopWallGeometry(-2.1, 0.56, WALL_HEIGHT, SEG, false)
    const cofferRight = createLoopWallGeometry(2.1, 0.56, WALL_HEIGHT, SEG, true)

    return {
      outerWall,
      innerWall,
      floor,
      outerBase,
      innerBase,
      soffitLeft,
      soffitRight,
      skylightGlass,
      cofferLeft,
      cofferRight,
    }
  }, [perf.loopSegments])

  const ceilingBeams = useMemo(() => buildCeilingBeams(), [])

  const procedural = useMemo(() => {
    const terrazzo = createTerrazzoTexture(perf.terrazzoSize, perf.anisotropy)
    const canvasBump = createCanvasBumpTexture()
    const shadow = createFrameShadowTexture()
    const skylight = createSkylightTexture()
    skylight.repeat.set(16, 1)
    const frames: Record<FrameId, THREE.Texture> = {
      oak: createFrameTexture('oak'),
      black: createFrameTexture('black'),
      white: createFrameTexture('white'),
      walnut: createFrameTexture('walnut'),
      brass: createFrameTexture('brass'),
      none: createFrameTexture('oak'),
    }
    return { terrazzo, canvasBump, shadow, skylight, frames }
  }, [perf.terrazzoSize, perf.anisotropy])

  const createWallMaterial = (wallLen: number) =>
    new THREE.ShaderMaterial({
      vertexShader: WALL_VERTEX_SHADER,
      fragmentShader: WALL_FRAGMENT_SHADER,
      uniforms: {
        uWallHeight: { value: WALL_HEIGHT },
        uWallLen: { value: wallLen },
        uArtCount: { value: 0 },
        uArtU: { value: new Array<number>(MAX_WALL_SLOTS).fill(0) },
        uArtScale: { value: new Array<number>(MAX_WALL_SLOTS).fill(1) },
        uArtFocus: { value: new Array<number>(MAX_WALL_SLOTS).fill(0) },
        uArtColorA: { value: Array.from({ length: MAX_WALL_SLOTS }, () => new THREE.Color('#f4f2ee')) },
        uArtColorB: { value: Array.from({ length: MAX_WALL_SLOTS }, () => new THREE.Color('#f4f2ee')) },
        uArtBaseW: { value: BASE_ART_WIDTH },
        uArtBaseH: { value: BASE_ART_HEIGHT },
        uArtCenterY: { value: ART_CENTER_Y },
      },
      toneMapped: true,
    })

  const outerWallMaterial = useMemo(() => createWallMaterial(OUTER_WALL_LENGTH), [])
  const innerWallMaterial = useMemo(() => createWallMaterial(INNER_WALL_LENGTH), [])

  const floorMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: FLOOR_VERTEX_SHADER,
        fragmentShader: FLOOR_FRAGMENT_SHADER,
        uniforms: {
          uTerrazzoMap: { value: procedural.terrazzo },
          uWidth: { value: HALF_WIDTH * 2 },
          uArtCount: { value: 0 },
          uArtPosXZ: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Vector2()) },
          uArtNormalXZ: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Vector2(1, 0)) },
          uArtFocus: { value: new Array<number>(MAX_FLOOR_SLOTS).fill(0) },
          uArtFloorColor: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Color('#ebe8e2')) },
        },
        toneMapped: true,
      }),
    [procedural.terrazzo]
  )

  // Pre-allocated uniform slot indices avoid creating & sorting 3 new arrays every frame!
  const focusMapRef = useRef<Map<string, number>>(new Map())
  const scaleMapRef = useRef<Map<string, number>>(new Map())
  const rightOrderRef = useRef<number[]>([])
  const leftOrderRef = useRef<number[]>([])
  const floorOrderRef = useRef<number[]>([])
  const lastSortSRef = useRef<number>(NaN)
  const lastSortFocusRef = useRef<string | null>(null)
  const distScratchRef = useRef<number[]>([])

  // Re-initialize index buffers whenever bay list changes
  useEffect(() => {
    rightOrderRef.current = rightMeta.map((_, i) => i)
    leftOrderRef.current = leftMeta.map((_, i) => i)
    floorOrderRef.current = bayMeta.map((_, i) => i)
    lastSortSRef.current = NaN
  }, [rightMeta, leftMeta, bayMeta])

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose())
      procedural.terrazzo.dispose()
      procedural.canvasBump.dispose()
      procedural.shadow.dispose()
      procedural.skylight.dispose()
      FRAME_OPTIONS.forEach((f) => procedural.frames[f.id]?.dispose())
      disposeSharedPlaqueCache()
      outerWallMaterial.dispose()
      innerWallMaterial.dispose()
      floorMaterial.dispose()
    }
  }, [geometries, procedural, outerWallMaterial, innerWallMaterial, floorMaterial])

  const maxWallCount = Math.min(perf.wallSlots, MAX_WALL_SLOTS)
  const maxFloorCount = Math.min(perf.floorSlots, MAX_FLOOR_SLOTS)

  const sortIndicesByDistance = (
    indices: number[],
    metaList: typeof bayMeta,
    refS: number
  ) => {
    const dists = distScratchRef.current
    if (dists.length < metaList.length) dists.length = metaList.length
    for (let i = 0; i < metaList.length; i++) {
      dists[i] = Math.abs(loopDelta(refS, metaList[i].bay.s))
    }
    indices.sort((a, b) => dists[a] - dists[b])
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const speed = 1 - Math.exp(-5.5 * dt)
    const activeBayId = bays[activeBayIndex]?.bayId

    let dirty = false
    for (let i = 0; i < bayMeta.length; i++) {
      const m = bayMeta[i]
      const id = m.bay.bayId
      const targetFocus = focusedBayId === id ? 1.0 : activeBayId === id ? 0.35 : 0.0
      const targetScale = getSizeOption(artworkSizes[m.bay.artwork.id] ?? 'md').scale
      const curF = focusMapRef.current.get(id) ?? targetFocus
      const curS = scaleMapRef.current.get(id) ?? targetScale
      if (Math.abs(curF - targetFocus) > 0.001) {
        focusMapRef.current.set(id, THREE.MathUtils.lerp(curF, targetFocus, speed))
        dirty = true
      } else if (curF !== targetFocus) {
        focusMapRef.current.set(id, targetFocus)
        dirty = true
      }
      if (Math.abs(curS - targetScale) > 0.001) {
        scaleMapRef.current.set(id, THREE.MathUtils.lerp(curS, targetScale, speed))
        dirty = true
      } else if (curS !== targetScale) {
        scaleMapRef.current.set(id, targetScale)
        dirty = true
      }
    }

    const refS = focusedBayId
      ? bays.find((b) => b.bayId === focusedBayId)?.s ?? cameraSRef.current
      : cameraSRef.current

    // Only re-sort nearest artworks when camera moves > 0.45 m or focus changes (eliminates GC stutter!)
    const moved = Number.isNaN(lastSortSRef.current) || Math.abs(loopDelta(lastSortSRef.current, refS)) > 0.45
    const focusChanged = lastSortFocusRef.current !== focusedBayId
    if (moved || focusChanged) {
      lastSortSRef.current = refS
      lastSortFocusRef.current = focusedBayId
      sortIndicesByDistance(rightOrderRef.current, rightMeta, refS)
      sortIndicesByDistance(leftOrderRef.current, leftMeta, refS)
      sortIndicesByDistance(floorOrderRef.current, bayMeta, refS)
      dirty = true
    }

    // Skip redundant shader uniform uploads once camera & focus halos have settled
    if (!dirty) return

    const writeWall = (
      indices: number[],
      metaList: typeof rightMeta,
      mat: THREE.ShaderMaterial
    ) => {
      const count = Math.min(indices.length, maxWallCount)
      mat.uniforms.uArtCount.value = count
      for (let i = 0; i < count; i++) {
        const m = metaList[indices[i]]
        if (!m) continue
        mat.uniforms.uArtU.value[i] = m.wallU
        mat.uniforms.uArtScale.value[i] = scaleMapRef.current.get(m.bay.bayId) ?? 1.0
        mat.uniforms.uArtFocus.value[i] = focusMapRef.current.get(m.bay.bayId) ?? 0.0
        mat.uniforms.uArtColorA.value[i].copy(m.colorA)
        mat.uniforms.uArtColorB.value[i].copy(m.colorB)
      }
    }

    writeWall(rightOrderRef.current, rightMeta, outerWallMaterial)
    writeWall(leftOrderRef.current, leftMeta, innerWallMaterial)

    const fCount = Math.min(floorOrderRef.current.length, maxFloorCount)
    floorMaterial.uniforms.uArtCount.value = fCount
    for (let i = 0; i < fCount; i++) {
      const m = bayMeta[floorOrderRef.current[i]]
      if (!m) continue
      floorMaterial.uniforms.uArtPosXZ.value[i].copy(m.posXZ)
      floorMaterial.uniforms.uArtNormalXZ.value[i].copy(m.normalXZ)
      floorMaterial.uniforms.uArtFocus.value[i] = focusMapRef.current.get(m.bay.bayId) ?? 0.0
      floorMaterial.uniforms.uArtFloorColor.value[i].copy(m.floorColor)
    }
  })

  const activeBayId = bays[activeBayIndex]?.bayId

  return (
    <>
      <color attach="background" args={['#f0eee9']} />
      <fog attach="fog" args={['#f2f0ec', 22, 46]} />

      <ambientLight intensity={0.92} color="#faf8f5" />
      <hemisphereLight args={['#dcebfa', '#e7dfd4', 0.85]} />
      <directionalLight
        position={[12, 22, 8]}
        intensity={0.95}
        color="#fffbf3"
        castShadow={perf.enableShadows}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={65}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-bias={-0.0005}
      />

      <Environment resolution={perf.envResolution} frames={1} environmentIntensity={0.62}>
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#d5e8fa"
          scale={[32, 8, 1]}
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#fff7ea"
          scale={[16, 8, 1]}
          position={[14, 3, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#f4f1eb"
          scale={[16, 8, 1]}
          position={[-14, 3, -2]}
          rotation={[0, Math.PI / 2, 0]}
        />
      </Environment>

      {/* Closed Looping Gallery Walls */}
      <mesh geometry={geometries.outerWall} material={outerWallMaterial} onClick={onBackgroundClick} />
      <mesh geometry={geometries.innerWall} material={innerWallMaterial} onClick={onBackgroundClick} />

      <mesh geometry={geometries.outerBase}>
        <meshStandardMaterial color="#e8e5df" roughness={0.85} />
      </mesh>
      <mesh geometry={geometries.innerBase}>
        <meshStandardMaterial color="#e8e5df" roughness={0.85} />
      </mesh>

      {/* Seamless Closed-Loop Terrazzo Floor */}
      <mesh geometry={geometries.floor} material={floorMaterial} onClick={onBackgroundClick} />

      {/* Skylight Architecture */}
      <mesh geometry={geometries.soffitLeft}>
        <meshStandardMaterial color="#f6f4f0" emissive="#ebe8e2" emissiveIntensity={0.42} roughness={0.92} />
      </mesh>
      <mesh geometry={geometries.soffitRight}>
        <meshStandardMaterial color="#f6f4f0" emissive="#ebe8e2" emissiveIntensity={0.42} roughness={0.92} />
      </mesh>
      <mesh geometry={geometries.cofferLeft}>
        <meshStandardMaterial color="#eef2f6" emissive="#d8e7f4" emissiveIntensity={0.36} roughness={0.9} />
      </mesh>
      <mesh geometry={geometries.cofferRight}>
        <meshStandardMaterial color="#eef2f6" emissive="#d8e7f4" emissiveIntensity={0.36} roughness={0.9} />
      </mesh>
      <mesh geometry={geometries.skylightGlass}>
        <meshBasicMaterial map={procedural.skylight} />
      </mesh>

      {ceilingBeams.map((beam) => (
        <mesh
          key={beam.key}
          position={[beam.position.x, beam.position.y, beam.position.z]}
          rotation={[0, beam.rotationY, 0]}
        >
          <boxGeometry args={[beam.width, beam.height, beam.depth]} />
          <meshStandardMaterial color="#f8f7f4" emissive="#efede9" emissiveIntensity={0.45} roughness={0.9} />
        </mesh>
      ))}

      {/* Corner & edge vertical pilasters */}
      {WALL_TRANSITIONS.map((tr, i) => {
        const outerPos = tr.position.clone().addScaledVector(tr.right, HALF_WIDTH - 0.05)
        const innerPos = tr.position.clone().addScaledVector(tr.right, -(HALF_WIDTH - 0.05))
        const isCornerEntry = tr.style === 'corner'
        return (
          <group key={`edge-${i}`}>
            <mesh
              position={[outerPos.x, WALL_HEIGHT / 2, outerPos.z]}
              rotation={[0, tr.rotationY, 0]}
            >
              <boxGeometry args={[isCornerEntry ? 0.14 : 0.1, WALL_HEIGHT, isCornerEntry ? 0.22 : 0.16]} />
              <meshStandardMaterial color="#f4f2ee" emissive="#ece9e3" emissiveIntensity={0.22} roughness={0.86} />
            </mesh>
            <mesh
              position={[outerPos.x - tr.right.x * 0.06, WALL_HEIGHT / 2, outerPos.z - tr.right.z * 0.06]}
              rotation={[0, tr.rotationY, 0]}
            >
              <boxGeometry args={[0.025, WALL_HEIGHT, 0.02]} />
              <meshBasicMaterial color="#cbc6bd" />
            </mesh>
            <mesh
              position={[innerPos.x, WALL_HEIGHT / 2, innerPos.z]}
              rotation={[0, tr.rotationY, 0]}
            >
              <boxGeometry args={[isCornerEntry ? 0.12 : 0.08, WALL_HEIGHT, isCornerEntry ? 0.18 : 0.14]} />
              <meshStandardMaterial color="#f3f1ed" emissive="#ebe8e2" emissiveIntensity={0.22} roughness={0.86} />
            </mesh>
          </group>
        )
      })}

      {/* Memoized 3D painting frames around the loop */}
      {bays.map((bay) => (
        <ArtworkFrame
          key={bay.bayId}
          bay={bay}
          sizeId={artworkSizes[bay.artwork.id] ?? 'md'}
          frameId={artworkFrames[bay.artwork.id] ?? bay.artwork.defaultFrame ?? 'oak'}
          isFocused={focusedBayId === bay.bayId}
          isActive={activeBayId === bay.bayId}
          isMobile={perf.isMobile}
          enableShadows={perf.enableShadows}
          enableBump={perf.enableBump}
          plaqueWidth={perf.plaqueWidth}
          anisotropy={perf.anisotropy}
          texture={textures[bay.artwork.id] ?? null}
          canvasBump={procedural.canvasBump}
          shadowTexture={procedural.shadow}
          frameTextures={procedural.frames}
          onSelectBay={onSelectBay}
          onHoverChange={onHoverBay}
        />
      ))}
    </>
  )
}
