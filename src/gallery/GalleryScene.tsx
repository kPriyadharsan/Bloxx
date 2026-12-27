import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { ARTWORKS, FRAME_OPTIONS, getSizeOption } from '../data/artworks'
import type { Artwork, FrameId, SizeId } from '../data/artworks'
import {
  ARC_RADIUS,
  ART_CENTER_Y,
  BASE_ART_HEIGHT,
  BASE_ART_WIDTH,
  PHI_END,
  PHI_START,
  R_INNER,
  R_OUTER,
  WALL_HEIGHT,
  arcPoint,
  createCurvedRibbonGeometry,
  createCurvedWallGeometry,
} from './curveMath'
import {
  createCanvasBumpTexture,
  createFrameShadowTexture,
  createFrameTexture,
  createSkylightTexture,
  createTerrazzoTexture,
} from './textures'
import { ArtworkFrame } from './ArtworkFrame'

const MAX_WALL_ARTS = 8
const MAX_ALL_ARTS = 12

const WALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const WALL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  uniform float uWallHeight;
  uniform float uArtCount;
  uniform float uArtU[${MAX_WALL_ARTS}];
  uniform float uArtScale[${MAX_WALL_ARTS}];
  uniform float uArtFocus[${MAX_WALL_ARTS}];
  uniform vec3 uArtColorA[${MAX_WALL_ARTS}];
  uniform vec3 uArtColorB[${MAX_WALL_ARTS}];
  uniform float uArtBaseW;
  uniform float uArtBaseH;
  uniform float uArtCenterY;

  // Crisp subtle lime-plaster micro grain
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // True LINEAR albedo for warm museum lime plaster (renders as soft #f3f1ec after ACES + sRGB)
    vec3 baseWhite = vec3(0.84, 0.828, 0.806);

    // Subtle cool cerulean skylight wash grazing upper gallery wall
    float topGrad = smoothstep(2.6, uWallHeight, vUv.y);
    float bayWave = 0.5 + 0.5 * sin(vUv.x * 2.1 + 0.3);
    vec3 skyWash = vec3(0.56, 0.74, 0.94);
    vec3 color = mix(baseWhite, mix(vec3(0.89, 0.89, 0.885), skyWash, 0.24), topGrad * (0.45 + 0.32 * bayWave));

    // Accumulate lush painterly color spill from every artwork on this curved wall
    vec3 tintAccum = vec3(0.0);
    float weightAccum = 0.0;

    for (int i = 0; i < ${MAX_WALL_ARTS}; i++) {
      if (float(i) >= uArtCount) break;
      float s = uArtScale[i];
      float hw = uArtBaseW * 0.5 * s;
      float hh = uArtBaseH * 0.5 * s;
      float focus = uArtFocus[i];

      vec2 d = vec2(vUv.x - uArtU[i], vUv.y - uArtCenterY);
      // Rounded distance outside the frame edge in world meters
      vec2 q = max(abs(d) - vec2(hw, hh), vec2(0.0));
      float dEdge = length(q);

      // Blend dominant backdrop hue with secondary bottom/fruit pigment bounce
      float bottomFactor = smoothstep(0.15 * hh, -hh * 1.15, d.y);
      vec3 artHue = mix(uArtColorA[i], uArtColorB[i], bottomFactor * 0.38);

      // Keep chroma rich in linear space (matching joyful pigment halos in ref_01 / ref_02 / ref_05)
      float luma = dot(artHue, vec3(0.2126, 0.7152, 0.0722));
      vec3 vividPigment = clamp(mix(vec3(luma), artHue, 1.32), 0.0, 1.0);
      vec3 softPigment = mix(vividPigment, vec3(0.88, 0.865, 0.845), 0.11);

      // Rich inner glow right behind the frame perimeter
      float innerGlow = exp(-dEdge * mix(1.9, 1.25, focus)) * mix(0.86, 1.28, focus);
      // Wide velvety atmospheric wash blooming gently across curved plaster wall
      float haloRadius = mix(1.28, 1.98, focus);
      float outerGlow = exp(-pow(dEdge / haloRadius, 1.38)) * mix(0.58, 0.88, focus);

      // Subtle broad corridor-wide ambient wash so neighboring works softly color the room
      float ellipDist = length(vec2(d.x / (hw + 1.75), d.y / (hh + 1.45)));
      float ambientWash = smoothstep(1.42, 0.05, ellipDist) * mix(0.20, 0.42, focus);

      float w = innerGlow + outerGlow + ambientWash;
      tintAccum += softPigment * w;
      weightAccum += w;
    }

    if (weightAccum > 0.0001) {
      vec3 avgPigment = tintAccum / weightAccum;
      float blendAmt = clamp(1.0 - exp(-weightAccum * 1.05), 0.0, 0.90);
      color = mix(color, avgPigment, blendAmt * 0.80);
      // Subtle warm luminance depression near deep pigment edges for realistic diffused paint bounce
      color *= mix(1.0, 0.92, blendAmt * 0.58);
    }

    // Grounded floor-cove ambient occlusion darkening along bottom baseboard junction
    float floorAO = smoothstep(0.0, 0.36, vUv.y);
    color *= mix(0.76, 1.0, floorAO);

    // Subtle soft ceiling shadow reveal right below upper soffit
    float ceilAO = smoothstep(uWallHeight, uWallHeight - 0.24, vUv.y);
    color *= mix(0.88, 1.0, ceilAO);

    // Fine matte lime-plaster grain prevents gradient banding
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
  uniform float uArcRadius;
  uniform float uRInner;
  uniform float uROuter;
  uniform float uArtCount;
  uniform float uArtPhi[${MAX_ALL_ARTS}];
  uniform float uArtWallSide[${MAX_ALL_ARTS}]; // +1 right(outer), -1 left(inner)
  uniform float uArtFocus[${MAX_ALL_ARTS}];
  uniform vec3 uArtFloorColor[${MAX_ALL_ARTS}];

  void main() {
    // Tile terrazzo cleanly in world meters
    vec2 tileUv = vUv * 0.295;
    vec3 terrazzo = texture2D(uTerrazzoMap, tileUv).rgb;

    // Subtle cool skylight brightness band along center of curved walkway
    float across = vUv.y / uWidth; // 0 = inner wall, 1 = outer wall
    float centerLight = exp(-pow((across - 0.5) * 2.1, 2.0));

    // Recover fragment polar coordinates around arc center (-uArcRadius, 0)
    vec2 rel = vec2(vWorldPos.x + uArcRadius, -vWorldPos.z);
    float fragRadius = length(rel);
    float fragPhi = atan(rel.y, rel.x);

    // Subtle daylight skylight bay rhythm on the terrazzo floor (linear-calibrated)
    float skylightBay = 0.5 + 0.5 * sin(fragPhi * 22.0);
    vec3 floorColor = terrazzo * mix(vec3(0.84, 0.825, 0.805), vec3(0.92, 0.945, 0.975), centerLight * (0.58 + 0.34 * skylightBay));

    // Accumulate soft reflected artwork color pools directly below each painting
    vec3 reflAccum = vec3(0.0);
    float reflWeight = 0.0;

    for (int i = 0; i < ${MAX_ALL_ARTS}; i++) {
      if (float(i) >= uArtCount) break;
      float side = uArtWallSide[i];
      float wallR = side > 0.0 ? uROuter : uRInner;
      float dArc = (fragPhi - uArtPhi[i]) * wallR;
      float dPerp = abs(fragRadius - wallR); // distance inward from that painting's wall
      float focus = uArtFocus[i];

      // Elongated soft reflection pool stretching outward from the wall toward the center walkway
      float alongFalloff = exp(-pow(dArc / mix(1.6, 2.05, focus), 2.0));
      float depthFalloff = exp(-pow(dPerp / mix(2.75, 3.6, focus), 1.38));
      float pool = alongFalloff * depthFalloff * mix(0.55, 0.82, focus);

      // Slightly sharper vertical pigment reflection right along the floor near the wall
      float nearWallRefl = exp(-pow(dArc / 1.02, 2.0)) * exp(-pow((dPerp - 0.6) / 1.25, 2.0)) * mix(0.28, 0.48, focus);

      float w = pool + nearWallRefl;
      reflAccum += uArtFloorColor[i] * w;
      reflWeight += w;
    }

    if (reflWeight > 0.0001) {
      vec3 avgRefl = reflAccum / reflWeight;
      float blend = clamp(1.0 - exp(-reflWeight * 1.15), 0.0, 0.70);
      floorColor = mix(floorColor, avgRefl * 0.94 + vec3(0.06), blend * 0.78);
    }

    // Soft ambient occlusion darkening along both curved wall bases
    float wallDist = min(abs(fragRadius - uRInner), abs(fragRadius - uROuter));
    float coveAO = smoothstep(0.0, 0.52, wallDist);
    floorColor *= mix(0.76, 1.0, coveAO);

    // Subtle satin stone Fresnel sheen reflecting overhead blue skylights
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
  activeIndex: number
  focusedArtworkId: string | null
  artworkSizes: Record<string, SizeId>
  artworkFrames: Record<string, FrameId>
  textures: Record<string, THREE.Texture>
  onSelectArtwork: (artwork: Artwork) => void
  onHoverArtwork?: (artworkId: string | null) => void
  onBackgroundClick: () => void
}

export function GalleryScene({
  activeIndex,
  focusedArtworkId,
  artworkSizes,
  artworkFrames,
  textures,
  onSelectArtwork,
  onHoverArtwork,
  onBackgroundClick,
}: GallerySceneProps) {
  const rightWorks = useMemo(() => ARTWORKS.filter((a) => a.wall === 'right'), [])
  const leftWorks = useMemo(() => ARTWORKS.filter((a) => a.wall === 'left'), [])

  // Build curved architectural geometries once
  const geometries = useMemo(() => {
    const outerWall = createCurvedWallGeometry(R_OUTER, WALL_HEIGHT, PHI_START, PHI_END, 128, true)
    const innerWall = createCurvedWallGeometry(R_INNER, WALL_HEIGHT, PHI_START, PHI_END, 128, false)
    const floor = createCurvedRibbonGeometry(R_INNER, R_OUTER, 0, PHI_START, PHI_END, 128, true)

    // Recessed skylight ceiling soffits leaving a generous central sky channel
    const soffitLeft = createCurvedRibbonGeometry(
      R_INNER,
      ARC_RADIUS - 2.15,
      WALL_HEIGHT,
      PHI_START,
      PHI_END,
      96,
      false
    )
    const soffitRight = createCurvedRibbonGeometry(
      ARC_RADIUS + 2.15,
      R_OUTER,
      WALL_HEIGHT,
      PHI_START,
      PHI_END,
      96,
      false
    )
    // Bright blue daylight glass plane recessed above ceiling beams
    const skylightGlass = createCurvedRibbonGeometry(
      ARC_RADIUS - 2.4,
      ARC_RADIUS + 2.4,
      WALL_HEIGHT + 0.55,
      PHI_START,
      PHI_END,
      96,
      false
    )
    // Vertical coffer inner side cheeks framing the recessed skylight well
    const cofferLeft = createCurvedWallGeometry(
      ARC_RADIUS - 2.15,
      0.55,
      PHI_START,
      PHI_END,
      96,
      false
    )
    cofferLeft.translate(0, WALL_HEIGHT, 0)
    const cofferRight = createCurvedWallGeometry(
      ARC_RADIUS + 2.15,
      0.55,
      PHI_START,
      PHI_END,
      96,
      true
    )
    cofferRight.translate(0, WALL_HEIGHT, 0)

    return {
      outerWall,
      innerWall,
      floor,
      soffitLeft,
      soffitRight,
      skylightGlass,
      cofferLeft,
      cofferRight,
    }
  }, [])

  // Procedural high-DPI textures
  const procedural = useMemo(() => {
    const terrazzo = createTerrazzoTexture()
    const canvasBump = createCanvasBumpTexture()
    const shadow = createFrameShadowTexture()
    const skylight = createSkylightTexture()
    const frames: Record<FrameId, THREE.Texture> = {
      oak: createFrameTexture('oak'),
      black: createFrameTexture('black'),
      white: createFrameTexture('white'),
      walnut: createFrameTexture('walnut'),
      brass: createFrameTexture('brass'),
      none: createFrameTexture('oak'),
    }
    return { terrazzo, canvasBump, shadow, skylight, frames }
  }, [])

  // Animated uniform refs for smooth live size & focus halo transitions
  const rightFocusRef = useRef<number[]>(rightWorks.map(() => 0))
  const leftFocusRef = useRef<number[]>(leftWorks.map(() => 0))
  const rightScaleRef = useRef<number[]>(
    rightWorks.map((a) => getSizeOption(artworkSizes[a.id] ?? 'md').scale)
  )
  const leftScaleRef = useRef<number[]>(
    leftWorks.map((a) => getSizeOption(artworkSizes[a.id] ?? 'md').scale)
  )
  const allFocusRef = useRef<number[]>(ARTWORKS.map(() => 0))

  const createWallMaterial = (works: Artwork[], wallRadius: number) => {
    const uArr = new Array<number>(MAX_WALL_ARTS).fill(0)
    const sArr = new Array<number>(MAX_WALL_ARTS).fill(1)
    const fArr = new Array<number>(MAX_WALL_ARTS).fill(0)
    const cA = Array.from({ length: MAX_WALL_ARTS }, () => new THREE.Color('#f4f2ee'))
    const cB = Array.from({ length: MAX_WALL_ARTS }, () => new THREE.Color('#f4f2ee'))

    works.forEach((w, idx) => {
      if (idx >= MAX_WALL_ARTS) return
      uArr[idx] = (w.phi - PHI_START) * wallRadius
      sArr[idx] = getSizeOption(artworkSizes[w.id] ?? 'md').scale
      cA[idx] = new THREE.Color(w.spillColor)
      cB[idx] = new THREE.Color(w.secondaryColor)
    })

    return new THREE.ShaderMaterial({
      vertexShader: WALL_VERTEX_SHADER,
      fragmentShader: WALL_FRAGMENT_SHADER,
      uniforms: {
        uWallHeight: { value: WALL_HEIGHT },
        uArtCount: { value: Math.min(works.length, MAX_WALL_ARTS) },
        uArtU: { value: uArr },
        uArtScale: { value: sArr },
        uArtFocus: { value: fArr },
        uArtColorA: { value: cA },
        uArtColorB: { value: cB },
        uArtBaseW: { value: BASE_ART_WIDTH },
        uArtBaseH: { value: BASE_ART_HEIGHT },
        uArtCenterY: { value: ART_CENTER_Y },
      },
      toneMapped: true,
    })
  }

  const outerWallMaterial = useMemo(
    () => createWallMaterial(rightWorks, R_OUTER),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rightWorks]
  )
  const innerWallMaterial = useMemo(
    () => createWallMaterial(leftWorks, R_INNER),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leftWorks]
  )

  const floorMaterial = useMemo(() => {
    const phiArr = new Array<number>(MAX_ALL_ARTS).fill(0)
    const sideArr = new Array<number>(MAX_ALL_ARTS).fill(1)
    const focusArr = new Array<number>(MAX_ALL_ARTS).fill(0)
    const colArr = Array.from({ length: MAX_ALL_ARTS }, () => new THREE.Color('#ebe8e2'))
    ARTWORKS.forEach((a, i) => {
      if (i >= MAX_ALL_ARTS) return
      phiArr[i] = a.phi
      sideArr[i] = a.wall === 'right' ? 1 : -1
      colArr[i] = new THREE.Color(a.floorColor)
    })
    return new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERTEX_SHADER,
      fragmentShader: FLOOR_FRAGMENT_SHADER,
      uniforms: {
        uTerrazzoMap: { value: procedural.terrazzo },
        uWidth: { value: R_OUTER - R_INNER },
        uArcRadius: { value: ARC_RADIUS },
        uRInner: { value: R_INNER },
        uROuter: { value: R_OUTER },
        uArtCount: { value: Math.min(ARTWORKS.length, MAX_ALL_ARTS) },
        uArtPhi: { value: phiArr },
        uArtWallSide: { value: sideArr },
        uArtFocus: { value: focusArr },
        uArtFloorColor: { value: colArr },
      },
      toneMapped: true,
    })
  }, [procedural.terrazzo])

  // Clean up GPU resources on unmount
  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose())
      procedural.terrazzo.dispose()
      procedural.canvasBump.dispose()
      procedural.shadow.dispose()
      procedural.skylight.dispose()
      FRAME_OPTIONS.forEach((f) => procedural.frames[f.id]?.dispose())
      outerWallMaterial.dispose()
      innerWallMaterial.dispose()
      floorMaterial.dispose()
    }
  }, [geometries, procedural, outerWallMaterial, innerWallMaterial, floorMaterial])

  // Update color spill halo intensity & live size smoothly each frame
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const speed = 1 - Math.exp(-5.5 * dt)
    const activeArt = ARTWORKS[activeIndex]

    rightWorks.forEach((w, idx) => {
      const targetFocus = focusedArtworkId === w.id ? 1.0 : activeArt?.id === w.id ? 0.35 : 0.0
      const targetScale = getSizeOption(artworkSizes[w.id] ?? 'md').scale
      rightFocusRef.current[idx] = THREE.MathUtils.lerp(rightFocusRef.current[idx], targetFocus, speed)
      rightScaleRef.current[idx] = THREE.MathUtils.lerp(rightScaleRef.current[idx], targetScale, speed)
      outerWallMaterial.uniforms.uArtFocus.value[idx] = rightFocusRef.current[idx]
      outerWallMaterial.uniforms.uArtScale.value[idx] = rightScaleRef.current[idx]
    })

    leftWorks.forEach((w, idx) => {
      const targetFocus = focusedArtworkId === w.id ? 1.0 : activeArt?.id === w.id ? 0.35 : 0.0
      const targetScale = getSizeOption(artworkSizes[w.id] ?? 'md').scale
      leftFocusRef.current[idx] = THREE.MathUtils.lerp(leftFocusRef.current[idx], targetFocus, speed)
      leftScaleRef.current[idx] = THREE.MathUtils.lerp(leftScaleRef.current[idx], targetScale, speed)
      innerWallMaterial.uniforms.uArtFocus.value[idx] = leftFocusRef.current[idx]
      innerWallMaterial.uniforms.uArtScale.value[idx] = leftScaleRef.current[idx]
    })

    ARTWORKS.forEach((w, idx) => {
      const targetFocus = focusedArtworkId === w.id ? 1.0 : activeArt?.id === w.id ? 0.35 : 0.0
      allFocusRef.current[idx] = THREE.MathUtils.lerp(allFocusRef.current[idx], targetFocus, speed)
      floorMaterial.uniforms.uArtFocus.value[idx] = allFocusRef.current[idx]
    })
  })

  // Overhead skylight structural white louver beams arrayed along the arc (sleek spacing reveals bright sky blue!)
  const ceilingBeams = useMemo(() => {
    const beams: { pos: THREE.Vector3; rotY: number; key: string }[] = []
    const count = 17
    for (let i = 0; i <= count; i++) {
      const phi = PHI_START + (PHI_END - PHI_START) * (i / count)
      const pos = arcPoint(phi, ARC_RADIUS, WALL_HEIGHT + 0.12)
      beams.push({ pos, rotY: phi, key: `beam-${i}` })
    }
    return beams
  }, [])

  // Start & end architectural white wall closures so corridor never exposes void
  const endCaps = useMemo(() => {
    const startPos = arcPoint(PHI_START, ARC_RADIUS, WALL_HEIGHT / 2)
    const endPos = arcPoint(PHI_END, ARC_RADIUS, WALL_HEIGHT / 2)
    return [
      { pos: startPos, rotY: PHI_START, key: 'cap-start' },
      { pos: endPos, rotY: PHI_END + Math.PI, key: 'cap-end' },
    ]
  }, [])

  // Subtle curved recessed soffit lighting tracks
  const activeArtId = ARTWORKS[activeIndex]?.id

  return (
    <>
      <color attach="background" args={['#f0eee9']} />
      <fog attach="fog" args={['#f2f0ec', 20, 40]} />

      {/* Museum daylight lighting + soft metallic environment reflections for brass frames */}
      <ambientLight intensity={0.92} color="#faf8f5" />
      <hemisphereLight args={['#dcebfa', '#e7dfd4', 0.85]} />
      <directionalLight
        position={[4, 14, 2]}
        intensity={0.95}
        color="#fffbf3"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0005}
      />

      <Environment resolution={128} frames={1} environmentIntensity={0.62}>
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#d5e8fa"
          scale={[24, 6, 1]}
          position={[0, 8, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#fff7ea"
          scale={[14, 8, 1]}
          position={[10, 3, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#f4f1eb"
          scale={[14, 8, 1]}
          position={[-10, 3, -2]}
          rotation={[0, Math.PI / 2, 0]}
        />
      </Environment>

      {/* Curved White Gallery Walls with live multi-artwork color spill GLSL */}
      <mesh
        geometry={geometries.outerWall}
        material={outerWallMaterial}
        onClick={onBackgroundClick}
      />
      <mesh
        geometry={geometries.innerWall}
        material={innerWallMaterial}
        onClick={onBackgroundClick}
      />

      {/* Curved Terrazzo Floor with subtle skylight glow & reflected artwork color pools */}
      <mesh
        geometry={geometries.floor}
        material={floorMaterial}
        onClick={onBackgroundClick}
      />

      {/* Skylight Architecture: Luminous white soffits, crisp blue daylight sky glass & sleek radial beam ribs */}
      <mesh geometry={geometries.soffitLeft}>
        <meshStandardMaterial color="#f6f4f0" emissive="#ebe8e2" emissiveIntensity={0.42} roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh geometry={geometries.soffitRight}>
        <meshStandardMaterial color="#f6f4f0" emissive="#ebe8e2" emissiveIntensity={0.42} roughness={0.92} metalness={0.0} />
      </mesh>
      <mesh geometry={geometries.cofferLeft}>
        <meshStandardMaterial color="#eef2f6" emissive="#d8e7f4" emissiveIntensity={0.36} roughness={0.9} metalness={0.0} />
      </mesh>
      <mesh geometry={geometries.cofferRight}>
        <meshStandardMaterial color="#eef2f6" emissive="#d8e7f4" emissiveIntensity={0.36} roughness={0.9} metalness={0.0} />
      </mesh>
      <mesh geometry={geometries.skylightGlass}>
        <meshBasicMaterial map={procedural.skylight} />
      </mesh>

      {ceilingBeams.map((beam) => (
        <mesh
          key={beam.key}
          position={[beam.pos.x, beam.pos.y, beam.pos.z]}
          rotation={[0, beam.rotY, 0]}
        >
          <boxGeometry args={[4.42, 0.24, 0.19]} />
          <meshStandardMaterial color="#f8f7f4" emissive="#efede9" emissiveIntensity={0.45} roughness={0.9} metalness={0.0} />
        </mesh>
      ))}

      {/* Curved gallery corridor end walls */}
      {endCaps.map((cap) => (
        <mesh
          key={cap.key}
          position={[cap.pos.x, cap.pos.y, cap.pos.z]}
          rotation={[0, cap.rotY, 0]}
        >
          <planeGeometry args={[R_OUTER - R_INNER + 0.4, WALL_HEIGHT + 0.6]} />
          <meshStandardMaterial color="#f4f2ee" roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Framed 3D Paintings + Live Size & Molding Customization + Wall Plaques */}
      {ARTWORKS.map((artwork) => (
        <ArtworkFrame
          key={artwork.id}
          artwork={artwork}
          sizeId={artworkSizes[artwork.id] ?? 'md'}
          frameId={artworkFrames[artwork.id] ?? 'oak'}
          isFocused={focusedArtworkId === artwork.id}
          isActive={activeArtId === artwork.id}
          isAnyFocused={focusedArtworkId !== null}
          texture={textures[artwork.id] ?? null}
          canvasBump={procedural.canvasBump}
          shadowTexture={procedural.shadow}
          frameTextures={procedural.frames}
          onSelect={onSelectArtwork}
          onHoverChange={onHoverArtwork}
        />
      ))}
    </>
  )
}
