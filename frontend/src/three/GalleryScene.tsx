import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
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
  HERO_START_S,
  INNER_WALL_LENGTH,
  OUTER_WALL_LENGTH,
  WALL_HEIGHT,
  buildCeilingBeams,
  createLoopRibbonGeometry,
  createLoopWallGeometry,
  getArtworkPlacementAtS,
  loopDelta,
  loopSToWallU,
  sampleLoop,
} from './curveMath'
import {
  createCanvasBumpTexture,
  createFrameShadowTexture,
  createFrameTexture,
  createSkylightTexture,
  createSunShaftTexture,
  createTerrazzoTexture,
  disposeSharedPlaqueCache,
} from './textures'
import { ArtworkFrame } from './ArtworkFrame'
import type { GalleryBayInstance, SharedArtworkResources } from './ArtworkFrame'

// Max GLSL uniform array slots (desktop fills up to 12/14/4, mobile trims ALU cost cleanly)
const MAX_WALL_SLOTS = 12
const MAX_FLOOR_SLOTS = 14
const MAX_OPP_SLOTS = 4

// Maps mirror camera NDC [-1, 1] directly to render-target UV [0, 1]
const BIAS_MATRIX = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
)

const WALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const WALL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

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
  uniform float uFocusMode;

  // Cross-wall global-illumination bounce from nearest opposite-wall paintings
  uniform float uOppCount;
  uniform vec2 uOppPosXZ[${MAX_OPP_SLOTS}];
  uniform vec3 uOppColor[${MAX_OPP_SLOTS}];

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 boostSaturation(vec3 c, float sat) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return clamp(mix(vec3(l), c, sat), 0.0, 1.0);
  }

  // Late-morning skylight sun apertures shared identically between curved walls & terrazzo floor
  float computeSkylightSunMask(vec2 roofXZ) {
    float z1 = exp(-pow(length((roofXZ - vec2(15.2, 0.5)) / vec2(9.2, 11.8)), 2.2));
    float z2 = exp(-pow(length((roofXZ - vec2(-9.5, -14.2)) / vec2(11.0, 8.8)), 2.2));
    float z3 = exp(-pow(length((roofXZ - vec2(-16.2, 4.5)) / vec2(8.8, 10.5)), 2.2));
    float zone = clamp(max(max(z1, z2), z3), 0.0, 1.0);

    // Distinct yet delicate architectural louver shadow contrast inside the 3 sunlit zones
    float louverCoord = dot(roofXZ, normalize(vec2(0.42, 0.91))) * 1.48;
    float louverBars = smoothstep(-0.22, 0.34, sin(louverCoord * 1.72));
    float softBreak = smoothstep(-0.40, 0.60, sin(louverCoord * 0.52 + 1.1));
    return zone * mix(0.14, 1.0, louverBars) * mix(0.62, 1.0, softBreak);
  }

  void main() {
    // Slightly cooler serene gallery plaster base lets real golden skylight sun patches visibly glow
    vec3 baseWhite = vec3(0.925, 0.926, 0.928);

    // Subtle azure skylight daylight wash across the upper curve
    float topGrad = smoothstep(2.05, uWallHeight, vUv.y);
    float bayWave = 0.5 + 0.5 * sin(vUv.x * 1.08 - vUv.y * 0.44 + 0.35);
    vec3 skyWash = vec3(0.70, 0.85, 1.0);
    vec3 color = mix(baseWhite, mix(vec3(0.95, 0.96, 0.97), skyWash, 0.28), topGrad * (0.46 + 0.26 * bayWave));

    // Natural diagonal late-morning sun pouring through select skylight louver zones
    vec3 sunDir = normalize(vec3(-0.56, 0.72, -0.41));
    float tRoof = max(uWallHeight - vUv.y, 0.0) / sunDir.y;
    vec2 roofXZ = vWorldPos.xz + sunDir.xz * tRoof;
    float sunFacing = smoothstep(-0.08, 0.50, dot(normalize(vWorldNormal.xz), normalize(sunDir.xz)));
    float sunMask = computeSkylightSunMask(roofXZ) * sunFacing;
    // Soft cool sky-blue shade on walls turned naturally away from the sun
    color = mix(color, color * vec3(0.915, 0.955, 1.015), (1.0 - sunFacing) * 0.58);

    vec3 tintAccum = vec3(0.0);
    float weightAccum = 0.0;
    float focusMax = 0.0;

    for (int i = 0; i < ${MAX_WALL_SLOTS}; i++) {
      if (float(i) >= uArtCount) break;
      float s = uArtScale[i];
      float hw = uArtBaseW * 0.5 * s;
      float hh = uArtBaseH * 0.5 * s;
      float focus = uArtFocus[i];
      focusMax = max(focusMax, focus);

      float dx = vUv.x - uArtU[i];
      dx = dx - uWallLen * floor((dx + uWallLen * 0.5) / uWallLen);
      vec2 d = vec2(dx, vUv.y - uArtCenterY);

      vec2 q = max(abs(d) - vec2(hw, hh), vec2(0.0));
      float dEdge = length(q);

      float bottomFactor = smoothstep(0.15 * hh, -hh * 1.25, d.y);
      vec3 artHue = mix(uArtColorA[i], uArtColorB[i], bottomFactor * 0.40);

      // Rich saturated backlit-style bounce hue preserved cleanly through ACES tone mapping
      vec3 vividHue = boostSaturation(artHue, 1.62);

      // Tight vivid radiant core right around the large oak frame + clean crisp bloom
      float coreDecay = mix(1.62, 0.94, focus);
      float innerGlow = exp(-dEdge * coreDecay) * mix(1.22, 1.66, focus);

      float haloRadius = mix(0.96, 2.02, focus);
      float outerGlow = exp(-pow(dEdge / haloRadius, 1.40)) * mix(0.64, 1.06, focus);

      float ellipDist = length(vec2(d.x / (hw + mix(1.18, 1.88, focus)), d.y / (hh + 1.38)));
      float ambientWash = smoothstep(1.30, 0.04, ellipDist) * mix(0.18, 0.48, focus);

      // Quiet adjacent neighbor halos while inspecting a single artwork up close
      float neighborMask = mix(1.0, 0.20, uFocusMode * (1.0 - smoothstep(0.0, 0.45, focus)));
      float w = (innerGlow + outerGlow + ambientWash) * neighborMask;
      tintAccum += vividHue * w;
      weightAccum += w;
    }

    if (weightAccum > 0.0001) {
      vec3 avgHue = tintAccum / weightAccum;
      float blendAmt = clamp(1.0 - exp(-weightAccum * 1.12), 0.0, 0.94);
      // Keep distant white walls crisp while soaking near-frame plaster in vivid luminous color
      color = mix(color, avgHue, blendAmt * mix(0.84, 0.94, focusMax));
      // Subtle radiant bounce lift keeps vibrant pastels from darkening under ACES
      color += avgHue * blendAmt * mix(0.07, 0.11, focusMax);
    }

    // Ray-traced style cross-wall multi-bounce radiosity from opposite corridor paintings
    vec3 oppAccum = vec3(0.0);
    float oppWeight = 0.0;
    float oppVertMask = smoothstep(3.4, 0.35, vUv.y) * smoothstep(-0.1, 0.3, vUv.y);
    if (oppVertMask > 0.001) {
      for (int j = 0; j < ${MAX_OPP_SLOTS}; j++) {
        if (float(j) >= uOppCount) break;
        float distXZ = length(vWorldPos.xz - uOppPosXZ[j]);
        float reach = exp(-pow(distXZ / 7.2, 2.0));
        vec3 oppHue = boostSaturation(uOppColor[j], 1.45);
        oppAccum += oppHue * reach;
        oppWeight += reach;
      }
      if (oppWeight > 0.0001) {
        vec3 oppAvg = oppAccum / oppWeight;
        float oppBlend = clamp(oppWeight * 0.14, 0.0, 0.22) * oppVertMask;
        color = mix(color, mix(color, oppAvg, 0.65), oppBlend);
      }
    }

    // Subtle warm golden-terrazzo indirect bounce lifting the lower curved wall naturally
    float floorBounce = exp(-vUv.y * 1.85) * mix(0.095, 0.048, uFocusMode);
    color += vec3(1.0, 0.82, 0.40) * floorBounce;

    // Crisp museum cove contact AO where curved plaster meets the glossy terrazzo
    float floorAO = smoothstep(0.0, 0.34, vUv.y);
    color *= mix(0.76, 1.0, floorAO);

    float ceilAO = smoothstep(uWallHeight, uWallHeight - 0.22, vUv.y);
    color *= mix(0.90, 1.0, ceilAO);

    // Layer natural golden morning sunlight AFTER halos so walls visibly glow in sunlit zones
    vec3 warmSun = vec3(1.0, 0.84, 0.46);
    float sunEdgeFade = smoothstep(0.0, 0.20, vUv.y) * smoothstep(uWallHeight, uWallHeight - 0.14, vUv.y);
    color += warmSun * sunMask * sunEdgeFade * mix(0.30, 0.10, uFocusMode);

    float grain = (hash21(vUv * 88.0) - 0.5) * 0.007;
    color += vec3(grain);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const FLOOR_VERTEX_SHADER = /* glsl */ `
  uniform mat4 uMirrorMatrix;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vMirrorCoord;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vMirrorCoord = uMirrorMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const FLOOR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec4 vMirrorCoord;

  uniform sampler2D uTerrazzoMap;
  uniform sampler2D uMirrorMap;
  uniform float uMirrorEnabled;
  uniform float uMirrorMobile;
  uniform float uWidth;
  uniform float uWallHeight;
  uniform float uArtCount;
  uniform vec2 uArtPosXZ[${MAX_FLOOR_SLOTS}];
  uniform vec2 uArtNormalXZ[${MAX_FLOOR_SLOTS}];
  uniform float uArtFocus[${MAX_FLOOR_SLOTS}];
  uniform vec3 uArtFloorColor[${MAX_FLOOR_SLOTS}];

  vec3 boostSaturation(vec3 c, float sat) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return clamp(mix(vec3(l), c, sat), 0.0, 1.5);
  }

  // Fast 5-tap cross blur on mobile vs 9-tap Poisson GGX blur on desktop
  vec3 sampleRoughMirror(vec2 baseUv, float radius, vec2 chipRipple) {
    vec2 uv = baseUv + chipRipple;
    vec3 sum = vec3(0.0);
    if (uMirrorMobile > 0.5) {
      sum = texture2D(uMirrorMap, clamp(uv, 0.002, 0.998)).rgb * 0.36;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( radius,  0.000), 0.002, 0.998)).rgb * 0.16;
      sum += texture2D(uMirrorMap, clamp(uv + vec2(-radius,  0.000), 0.002, 0.998)).rgb * 0.16;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( 0.000,  radius * 1.4), 0.002, 0.998)).rgb * 0.16;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( 0.000, -radius * 1.4), 0.002, 0.998)).rgb * 0.16;
    } else {
      sum = texture2D(uMirrorMap, clamp(uv, 0.002, 0.998)).rgb * 0.22;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( radius,  0.000), 0.002, 0.998)).rgb * 0.11;
      sum += texture2D(uMirrorMap, clamp(uv + vec2(-radius,  0.000), 0.002, 0.998)).rgb * 0.11;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( 0.000,  radius * 1.45), 0.002, 0.998)).rgb * 0.10;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( 0.000, -radius * 1.45), 0.002, 0.998)).rgb * 0.10;
      float d = radius * 0.72;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( d,  d * 1.35), 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(uMirrorMap, clamp(uv + vec2(-d,  d * 1.35), 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(uMirrorMap, clamp(uv + vec2( d, -d * 1.35), 0.002, 0.998)).rgb * 0.09;
      sum += texture2D(uMirrorMap, clamp(uv + vec2(-d, -d * 1.35), 0.002, 0.998)).rgb * 0.09;
    }
    return sum;
  }

  float computeSkylightSunMask(vec2 roofXZ) {
    float z1 = exp(-pow(length((roofXZ - vec2(15.2, 0.5)) / vec2(9.2, 11.8)), 2.2));
    float z2 = exp(-pow(length((roofXZ - vec2(-9.5, -14.2)) / vec2(11.0, 8.8)), 2.2));
    float z3 = exp(-pow(length((roofXZ - vec2(-16.2, 4.5)) / vec2(8.8, 10.5)), 2.2));
    float zone = clamp(max(max(z1, z2), z3), 0.0, 1.0);

    // Distinct yet delicate architectural louver shadow contrast inside the 3 sunlit zones
    float louverCoord = dot(roofXZ, normalize(vec2(0.42, 0.91))) * 1.48;
    float louverBars = smoothstep(-0.22, 0.34, sin(louverCoord * 1.72));
    float softBreak = smoothstep(-0.40, 0.60, sin(louverCoord * 0.52 + 1.1));
    return zone * mix(0.14, 1.0, louverBars) * mix(0.62, 1.0, softBreak);
  }

  void main() {
    vec2 tileUv = vWorldPos.xz * 0.30;
    vec3 terrazzo = texture2D(uTerrazzoMap, tileUv).rgb;

    float stoneLuma = dot(terrazzo, vec3(0.2126, 0.7152, 0.0722));
    // Smooth cream binder & quartz chips reflect sharper than matte dark aggregate specks
    float gloss = smoothstep(0.42, 0.93, stoneLuma);

    // Natural architectural warm-gold floor illumination pouring gently down from the overhead skylight
    float across = vUv.y / uWidth;
    float centerLight = exp(-pow((across - 0.5) * 1.85, 2.0));
    float broadWarm = exp(-pow((across - 0.5) * 1.18, 2.0));
    float skylightBay = 0.5 + 0.5 * sin(vWorldPos.x * 0.44 + vWorldPos.z * 0.32 + 0.4);
    float goldenCadence = 0.72 + 0.28 * skylightBay;

    // Rich sunlit champagne-gold terrazzo toned for ACES Filmic (keeps golden chroma without blowing out to white)
    vec3 edgeShade = vec3(0.76, 0.71, 0.62);
    vec3 warmCenter = vec3(1.04, 0.83, 0.42);
    vec3 floorColor = terrazzo * mix(edgeShade, warmCenter, broadWarm * goldenCadence);

    // Soft organic overhead louver cadence modulating golden daylight naturally across the stone
    float bayLouver = smoothstep(-0.38, 0.62, sin(dot(vWorldPos.xz, normalize(vec2(0.42, 0.91))) * 1.52));
    float ambientGold = centerLight * (0.58 + 0.42 * bayLouver) * (0.76 + 0.24 * skylightBay);

    // Vibrant ray-traced multi-bounce colored pigment pools radiating off each painting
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

      float alongFalloff = exp(-pow(dAlong / mix(1.32, 2.0, focus), 2.0));
      float depthFalloff = exp(-pow(max(dPerp, 0.0) / mix(2.95, 4.1, focus), 1.24));
      float pool = alongFalloff * depthFalloff * mix(0.86, 1.12, focus);

      float streak = exp(-pow(dAlong / 0.78, 2.0)) * exp(-pow((dPerp - 1.38) / 1.72, 2.0)) * mix(0.62, 0.86, focus);

      vec3 vividPool = boostSaturation(uArtFloorColor[i], 1.48);
      float w = pool + streak;
      reflAccum += vividPool * w;
      reflWeight += w;
    }

    if (reflWeight > 0.0001) {
      vec3 avgRefl = reflAccum / reflWeight;
      float blend = clamp(1.0 - exp(-reflWeight * 1.26), 0.0, 0.82);
      floorColor = mix(floorColor, avgRefl * 0.94 + vec3(0.04, 0.03, 0.01), blend * 0.56);
    }

    // Crisp wall-floor cove contact AO grounding the curved walls tightly onto the stone
    float distEdge = min(vUv.y, uWidth - vUv.y);
    float coveAO = smoothstep(0.0, 0.36, distEdge);
    floorColor *= mix(0.72, 1.0, coveAO);

    // Physical Schlick Fresnel grazing reflectance
    vec3 viewVec = cameraPosition - vWorldPos;
    float camDist = length(viewVec);
    vec3 viewDir = viewVec / max(camDist, 0.0001);
    float cosTheta = clamp(viewDir.y, 0.0, 1.0);
    float fresnel = 0.22 + 0.68 * pow(1.0 - cosTheta, 2.25);

    if (uMirrorEnabled > 0.5 && vMirrorCoord.w > 0.0001) {
      vec2 mirrorUv = vMirrorCoord.xy / vMirrorCoord.w;
      // Velvety honed-terrazzo blur: clear readable painting shapes softened organically with distance
      float blurRadius = mix(0.0024, 0.0072, smoothstep(0.05, 1.8, distEdge) * 0.62 + smoothstep(3.5, 17.0, camDist) * 0.38);
      // Micro-facet variation makes reflection shimmer subtly across real marble chips
      vec2 chipRipple = (terrazzo.rg - 0.5) * 0.0022 * (1.15 - gloss * 0.65);
      vec3 mirrorColor = sampleRoughMirror(mirrorUv, blurRadius, chipRipple);
      mirrorColor = boostSaturation(mirrorColor, 1.28);

      // Rich warm golden-stone tint inside the honed reflection so mirror & terrazzo feel unified
      mirrorColor = mix(mirrorColor, mirrorColor * vec3(1.08, 0.90, 0.58), broadWarm * 0.42);

      // Balanced ray-traced stone reflectance lets speckled terrazzo & vivid pools glow through
      float reflStrength = clamp(fresnel * mix(0.32, 0.66, gloss), 0.11, 0.40);
      // Softly attenuate at the deepest wall-floor cove seam so curved walls stay crisply grounded
      reflStrength *= mix(0.48, 1.0, coveAO);
      floorColor = mix(floorColor, mirrorColor, reflStrength);
    } else {
      // Lightweight glossy warm-gold sky-sheen fallback for low-end mobile GPUs
      vec3 skyReflect = mix(vec3(0.84, 0.90, 0.96), vec3(1.0, 0.84, 0.42), 0.72 * centerLight);
      floorColor = mix(floorColor, skyReflect, fresnel * (0.28 + 0.24 * centerLight));
    }

    // Grand natural golden daylight sheen resting softly across the top of the honed terrazzo
    // (balanced chroma avoids ACES highlight desaturation so the glow stays warm honey-gold, never white)
    vec3 honeyGold = vec3(0.98, 0.76, 0.26);
    float distFade = smoothstep(1.0, 6.0, camDist);
    float grazingGold = ambientGold * (0.065 + 0.135 * fresnel * mix(0.55, 1.15, gloss) * (0.62 + 0.38 * distFade));
    floorColor = mix(floorColor, floorColor * vec3(1.05, 0.90, 0.58) + honeyGold * 0.16, clamp(grazingGold * 1.45, 0.0, 0.52) * coveAO);

    // Matching diagonal warm morning sunlight pools & subtle marble sparkle aligned with the walls
    vec3 sunDir = normalize(vec3(-0.56, 0.72, -0.41));
    vec2 roofXZ = vWorldPos.xz + sunDir.xz * (uWallHeight / sunDir.y);
    float acrossBias = smoothstep(0.05, 0.32, across) * smoothstep(1.02, 0.78, across);
    float floorSunMask = computeSkylightSunMask(roofXZ) * acrossBias;
    vec3 warmSun = vec3(1.0, 0.80, 0.32);
    floorColor += warmSun * floorSunMask * (0.18 + 0.13 * gloss * fresnel);

    // Delicate honey-gold specular catch right down the central crown of the corridor
    float crownHighlight = pow(max(1.0 - cosTheta, 0.0), 2.8) * centerLight * mix(0.45, 1.0, gloss);
    floorColor += vec3(1.0, 0.82, 0.36) * crownHighlight * (0.11 + 0.07 * bayLouver) * coveAO;

    gl_FragColor = vec4(floorColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

interface GallerySceneProps {
  bays: GalleryBayInstance[]
  activeBayIndex: number
  focusedBayId: string | null
  leavingBayId?: string | null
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
  leavingBayId = null,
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

  const bayById = useMemo(() => {
    const map = new Map<string, GalleryBayInstance>()
    for (let i = 0; i < bays.length; i++) map.set(bays[i].bayId, bays[i])
    return map
  }, [bays])

  const rightMeta = useMemo(() => bayMeta.filter((m) => m.bay.wall === 'right'), [bayMeta])
  const leftMeta = useMemo(() => bayMeta.filter((m) => m.bay.wall === 'left'), [bayMeta])

  // Lower segment count on mobile (156–196 vs 320) keeps corners silky while cutting vertex cost ~40%
  const geometries = useMemo(() => {
    const SEG = perf.loopSegments
    const outerWall = createLoopWallGeometry(HALF_WIDTH, WALL_HEIGHT, 0, SEG, true)
    const innerWall = createLoopWallGeometry(-HALF_WIDTH, WALL_HEIGHT, 0, SEG, false)
    const floor = createLoopRibbonGeometry(-HALF_WIDTH, HALF_WIDTH, 0, SEG, true)

    const soffitLeft = createLoopRibbonGeometry(-HALF_WIDTH, -1.58, WALL_HEIGHT, SEG, false)
    const soffitRight = createLoopRibbonGeometry(1.58, HALF_WIDTH, WALL_HEIGHT, SEG, false)
    const skylightGlass = createLoopRibbonGeometry(-1.95, 1.95, WALL_HEIGHT + 0.52, SEG, false)
    const cofferLeft = createLoopWallGeometry(-1.58, 0.52, WALL_HEIGHT, SEG, false)
    const cofferRight = createLoopWallGeometry(1.58, 0.52, WALL_HEIGHT, SEG, true)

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
  }, [perf.loopSegments])

  const ceilingBeams = useMemo(() => buildCeilingBeams(), [])

  // 3 soft diagonal volumetric sunlight shafts pouring through the sunlit skylight zones
  const sunShafts = useMemo(() => {
    const stops = [HERO_START_S + 6.0, HERO_START_S + 44.5, HERO_START_S + 82.0]
    return stops.map((s, idx) => {
      const smp = sampleLoop(s)
      const pos = smp.position.clone().addScaledVector(smp.right, 0.65).setY(WALL_HEIGHT * 0.56)
      return {
        key: `sun-shaft-${idx}`,
        position: pos,
        rotationY: Math.atan2(smp.tangent.x, smp.tangent.z),
      }
    })
  }, [])

  const procedural = useMemo(() => {
    const terrazzo = createTerrazzoTexture(perf.terrazzoSize, perf.anisotropy)
    const canvasBump = createCanvasBumpTexture()
    const shadow = createFrameShadowTexture()
    const skylight = createSkylightTexture()
    const sunShaft = createSunShaftTexture()
    skylight.repeat.set(16, 1)
    const frames: Record<FrameId, THREE.Texture> = {
      oak: createFrameTexture('oak'),
      black: createFrameTexture('black'),
      white: createFrameTexture('white'),
      walnut: createFrameTexture('walnut'),
      brass: createFrameTexture('brass'),
      none: createFrameTexture('oak'),
    }
    return { terrazzo, canvasBump, shadow, skylight, sunShaft, frames }
  }, [perf.terrazzoSize, perf.anisotropy])

  // Single shared geometry + material pool across all 58 bays (~380 → ~15 GPU resources)
  const sharedArtwork = useMemo<SharedArtworkResources>(() => {
    const planeGeo = new THREE.PlaneGeometry(1, 1)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1)
    const backingMat = new THREE.MeshStandardMaterial({
      color: '#ddd8cf',
      roughness: 0.92,
      metalness: 0.0,
    })
    const rabbetTopMat = new THREE.MeshBasicMaterial({
      color: '#191614',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
    const rabbetSideMat = new THREE.MeshBasicMaterial({
      color: '#191614',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
    const frameMats = {} as Record<FrameId, THREE.MeshStandardMaterial>
    for (const opt of FRAME_OPTIONS) {
      frameMats[opt.id] = new THREE.MeshStandardMaterial({
        map: procedural.frames[opt.id],
        roughness: opt.roughness,
        metalness: opt.metalness,
        envMapIntensity: opt.id === 'brass' ? 1.85 : 0.78,
      })
    }
    return { planeGeo, boxGeo, backingMat, rabbetTopMat, rabbetSideMat, frameMats }
  }, [procedural.frames])

  // Shared skylight architecture materials & instanced ceiling beam geometry (120 → 2 draw calls!)
  const archMaterials = useMemo(() => {
    const soffitMat = new THREE.MeshStandardMaterial({
      color: '#fbfaf8',
      emissive: '#f4f3ef',
      emissiveIntensity: 0.56,
      roughness: 0.9,
    })
    const cofferMat = new THREE.MeshStandardMaterial({
      color: '#f5f8fc',
      emissive: '#e3effa',
      emissiveIntensity: 0.44,
      roughness: 0.88,
    })
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#f8f7f4',
      emissiveIntensity: 0.58,
      roughness: 0.88,
    })
    const beamGeo = new THREE.BoxGeometry(1, 1, 1)
    return { soffitMat, cofferMat, beamMat, beamGeo }
  }, [])

  const beamsMeshRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const mesh = beamsMeshRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < ceilingBeams.length; i++) {
      const b = ceilingBeams[i]
      dummy.position.set(b.position.x, b.position.y, b.position.z)
      dummy.rotation.set(0, b.rotationY, 0)
      dummy.scale.set(b.width, b.height, b.depth)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [ceilingBeams])

  const { gl } = useThree()
  const floorMeshRef = useRef<THREE.Mesh>(null)
  const sunShaftsGroupRef = useRef<THREE.Group>(null)
  const virtualCamRef = useRef(new THREE.PerspectiveCamera())
  const camPosScratch = useRef(new THREE.Vector3())
  const camDirScratch = useRef(new THREE.Vector3())
  const lookScratch = useRef(new THREE.Vector3())
  const mirrorMatrixScratch = useRef(new THREE.Matrix4())
  const lastMirrorPosRef = useRef(new THREE.Vector3(NaN, NaN, NaN))
  const lastMirrorQuatRef = useRef(new THREE.Quaternion(NaN, NaN, NaN, NaN))
  const lastMirrorFovRef = useRef<number>(NaN)

  // Offscreen planar mirror render target for real-time honed terrazzo floor reflections
  const mirrorResources = useMemo(() => {
    const fallbackData = new Uint8Array([255, 255, 255, 255])
    const fallbackTex = new THREE.DataTexture(fallbackData, 1, 1, THREE.RGBAFormat)
    fallbackTex.needsUpdate = true

    if (perf.mirrorSize <= 0) {
      return { rt: null as THREE.WebGLRenderTarget | null, fallbackTex }
    }
    const useHalfFloat = gl.capabilities.isWebGL2
    const rt = new THREE.WebGLRenderTarget(perf.mirrorSize, perf.mirrorSize, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    })
    rt.texture.generateMipmaps = false
    return { rt, fallbackTex }
  }, [perf.mirrorSize, gl])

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
        uArtColorA: { value: Array.from({ length: MAX_WALL_SLOTS }, () => new THREE.Color('#f8f6f2')) },
        uArtColorB: { value: Array.from({ length: MAX_WALL_SLOTS }, () => new THREE.Color('#f8f6f2')) },
        uArtBaseW: { value: BASE_ART_WIDTH },
        uArtBaseH: { value: BASE_ART_HEIGHT },
        uArtCenterY: { value: ART_CENTER_Y },
        uFocusMode: { value: 0 },
        uOppCount: { value: 0 },
        uOppPosXZ: { value: Array.from({ length: MAX_OPP_SLOTS }, () => new THREE.Vector2()) },
        uOppColor: { value: Array.from({ length: MAX_OPP_SLOTS }, () => new THREE.Color('#f8f6f2')) },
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
          uMirrorMap: { value: mirrorResources.rt?.texture ?? mirrorResources.fallbackTex },
          uMirrorMatrix: { value: new THREE.Matrix4() },
          uMirrorEnabled: { value: mirrorResources.rt ? 1.0 : 0.0 },
          uMirrorMobile: { value: perf.isMobile ? 1.0 : 0.0 },
          uWidth: { value: HALF_WIDTH * 2 },
          uWallHeight: { value: WALL_HEIGHT },
          uArtCount: { value: 0 },
          uArtPosXZ: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Vector2()) },
          uArtNormalXZ: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Vector2(1, 0)) },
          uArtFocus: { value: new Array<number>(MAX_FLOOR_SLOTS).fill(0) },
          uArtFloorColor: { value: Array.from({ length: MAX_FLOOR_SLOTS }, () => new THREE.Color('#ebe8e2')) },
        },
        toneMapped: true,
      }),
    [procedural.terrazzo, mirrorResources, perf.isMobile]
  )

  // Pre-allocated uniform slot indices avoid creating & sorting arrays every frame
  const focusMapRef = useRef<Map<string, number>>(new Map())
  const scaleMapRef = useRef<Map<string, number>>(new Map())
  const focusModeRef = useRef(0)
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
    lastMirrorPosRef.current.set(NaN, NaN, NaN)
  }, [rightMeta, leftMeta, bayMeta])

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose())
      procedural.terrazzo.dispose()
      procedural.canvasBump.dispose()
      procedural.shadow.dispose()
      procedural.skylight.dispose()
      procedural.sunShaft.dispose()
      FRAME_OPTIONS.forEach((f) => procedural.frames[f.id]?.dispose())
      sharedArtwork.planeGeo.dispose()
      sharedArtwork.boxGeo.dispose()
      sharedArtwork.backingMat.dispose()
      sharedArtwork.rabbetTopMat.dispose()
      sharedArtwork.rabbetSideMat.dispose()
      FRAME_OPTIONS.forEach((f) => sharedArtwork.frameMats[f.id]?.dispose())
      archMaterials.soffitMat.dispose()
      archMaterials.cofferMat.dispose()
      archMaterials.beamMat.dispose()
      archMaterials.beamGeo.dispose()
      disposeSharedPlaqueCache()
      mirrorResources.rt?.dispose()
      mirrorResources.fallbackTex.dispose()
      outerWallMaterial.dispose()
      innerWallMaterial.dispose()
      floorMaterial.dispose()
    }
  }, [geometries, procedural, sharedArtwork, archMaterials, mirrorResources, outerWallMaterial, innerWallMaterial, floorMaterial])

  const maxWallCount = Math.min(perf.wallSlots, MAX_WALL_SLOTS)
  const maxFloorCount = Math.min(perf.floorSlots, MAX_FLOOR_SLOTS)
  const maxOppCount = perf.isMobile ? 2 : MAX_OPP_SLOTS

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

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const speed = 1 - Math.exp(-5.5 * dt)
    const activeBayId = bays[activeBayIndex]?.bayId

    let dirty = false
    const targetFocusMode = focusedBayId ? 1.0 : 0.0
    if (Math.abs(focusModeRef.current - targetFocusMode) > 0.002) {
      focusModeRef.current = THREE.MathUtils.lerp(focusModeRef.current, targetFocusMode, speed)
      dirty = true
    } else if (focusModeRef.current !== targetFocusMode) {
      focusModeRef.current = targetFocusMode
      dirty = true
    }
    for (let i = 0; i < bayMeta.length; i++) {
      const m = bayMeta[i]
      const id = m.bay.bayId
      const targetFocus = focusedBayId === id ? 1.0 : activeBayId === id ? 0.35 : 0.0
      const targetScale = getSizeOption(artworkSizes[m.bay.artwork.id] ?? 'md').scale
      const curF = focusMapRef.current.get(id) ?? 0.0
      const curS = scaleMapRef.current.get(id) ?? 1.0
      if (!focusMapRef.current.has(id)) {
        focusMapRef.current.set(id, targetFocus)
        dirty = true
      } else if (Math.abs(curF - targetFocus) > 0.001) {
        focusMapRef.current.set(id, THREE.MathUtils.lerp(curF, targetFocus, speed))
        dirty = true
      } else if (curF !== targetFocus) {
        focusMapRef.current.set(id, targetFocus)
        dirty = true
      }
      if (!scaleMapRef.current.has(id)) {
        scaleMapRef.current.set(id, targetScale)
        dirty = true
      } else if (Math.abs(curS - targetScale) > 0.001) {
        scaleMapRef.current.set(id, THREE.MathUtils.lerp(curS, targetScale, speed))
        dirty = true
      } else if (curS !== targetScale) {
        scaleMapRef.current.set(id, targetScale)
        dirty = true
      }
    }

    const refS = focusedBayId
      ? bayById.get(focusedBayId)?.s ?? cameraSRef.current
      : cameraSRef.current

    // Only re-sort nearest artworks when camera moves > 0.45 m or focus changes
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

    if (dirty) {
      const writeWall = (
        indices: number[],
        metaList: typeof rightMeta,
        oppIndices: number[],
        oppList: typeof rightMeta,
        mat: THREE.ShaderMaterial
      ) => {
        const count = Math.min(indices.length, maxWallCount)
        mat.uniforms.uArtCount.value = count
        mat.uniforms.uFocusMode.value = focusModeRef.current
        for (let i = 0; i < count; i++) {
          const m = metaList[indices[i]]
          if (!m) continue
          mat.uniforms.uArtU.value[i] = m.wallU
          mat.uniforms.uArtScale.value[i] = scaleMapRef.current.get(m.bay.bayId) ?? 1.0
          mat.uniforms.uArtFocus.value[i] = focusMapRef.current.get(m.bay.bayId) ?? 0.0
          mat.uniforms.uArtColorA.value[i].copy(m.colorA)
          mat.uniforms.uArtColorB.value[i].copy(m.colorB)
        }
        const oCount = Math.min(oppIndices.length, maxOppCount)
        mat.uniforms.uOppCount.value = oCount
        for (let j = 0; j < oCount; j++) {
          const om = oppList[oppIndices[j]]
          if (!om) continue
          mat.uniforms.uOppPosXZ.value[j].copy(om.posXZ)
          mat.uniforms.uOppColor.value[j].copy(om.colorA)
        }
      }

      writeWall(rightOrderRef.current, rightMeta, leftOrderRef.current, leftMeta, outerWallMaterial)
      writeWall(leftOrderRef.current, leftMeta, rightOrderRef.current, rightMeta, innerWallMaterial)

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
    }

    // Real-time planar mirror pass across y = 0 for authentic honed-terrazzo painting & skylight reflections
    const mirrorRT = mirrorResources.rt
    const floorMesh = floorMeshRef.current
    const mainCam = state.camera
    const curFov = mainCam instanceof THREE.PerspectiveCamera ? mainCam.fov : 44
    const camMoved =
      !lastMirrorPosRef.current.equals(mainCam.position) ||
      !lastMirrorQuatRef.current.equals(mainCam.quaternion) ||
      lastMirrorFovRef.current !== curFov

    if (mirrorRT && floorMesh && (camMoved || dirty)) {
      lastMirrorPosRef.current.copy(mainCam.position)
      lastMirrorQuatRef.current.copy(mainCam.quaternion)
      lastMirrorFovRef.current = curFov

      mainCam.getWorldPosition(camPosScratch.current)
      mainCam.getWorldDirection(camDirScratch.current)

      const vCam = virtualCamRef.current
      if (mainCam instanceof THREE.PerspectiveCamera) {
        vCam.fov = mainCam.fov
        vCam.aspect = mainCam.aspect
        vCam.near = mainCam.near
        vCam.far = mainCam.far
        vCam.updateProjectionMatrix()
      } else {
        vCam.projectionMatrix.copy(mainCam.projectionMatrix)
        vCam.projectionMatrixInverse.copy(mainCam.projectionMatrixInverse)
      }
      vCam.position.set(camPosScratch.current.x, -camPosScratch.current.y, camPosScratch.current.z)
      lookScratch.current.set(
        camPosScratch.current.x + camDirScratch.current.x * 12,
        -(camPosScratch.current.y + camDirScratch.current.y * 12),
        camPosScratch.current.z + camDirScratch.current.z * 12
      )
      vCam.up.set(0, 1, 0)
      vCam.lookAt(lookScratch.current)
      vCam.updateMatrixWorld()
      vCam.matrixWorldInverse.copy(vCam.matrixWorld).invert()

      mirrorMatrixScratch.current
        .copy(BIAS_MATRIX)
        .multiply(vCam.projectionMatrix)
        .multiply(vCam.matrixWorldInverse)
      floorMaterial.uniforms.uMirrorMatrix.value.copy(mirrorMatrixScratch.current)

      const renderer = state.gl
      const prevRT = renderer.getRenderTarget()
      const prevShadowAuto = renderer.shadowMap.autoUpdate
      floorMesh.visible = false
      if (sunShaftsGroupRef.current) sunShaftsGroupRef.current.visible = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(mirrorRT)
      renderer.clear()
      renderer.render(state.scene, vCam)
      renderer.setRenderTarget(prevRT)
      renderer.shadowMap.autoUpdate = prevShadowAuto
      if (sunShaftsGroupRef.current) sunShaftsGroupRef.current.visible = true
      floorMesh.visible = true
    }
  })

  const activeBayId = bays[activeBayIndex]?.bayId
  const focusedBayObj = focusedBayId ? bayById.get(focusedBayId) ?? null : null

  return (
    <>
      <color attach="background" args={['#faf9f6']} />
      <fog attach="fog" args={['#faf9f6', 26, 62]} />

      <ambientLight intensity={0.98} color="#f8fbff" />
      <hemisphereLight args={['#d9ecff', '#f3d8a3', 1.0]} />
      <directionalLight
        position={[-22, 28, -16]}
        intensity={1.24}
        color="#ffefcc"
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

      <Environment resolution={perf.envResolution} frames={1} environmentIntensity={0.78}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#cce7ff"
          scale={[32, 8, 1]}
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#ffe6cc"
          scale={[16, 8, 1]}
          position={[14, 3, 2]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#e4f2ff"
          scale={[16, 8, 1]}
          position={[-14, 3, -2]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.45}
          color="#ffe3b0"
          scale={[26, 12, 1]}
          position={[0, -2, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#ffe2ea"
          scale={[14, 6, 1]}
          position={[0, 2.5, -14]}
          rotation={[0, 0, 0]}
        />
      </Environment>

      {/* Seamless Closed Looping Gallery Walls (no baseboard or vertical pilaster breaks) */}
      <mesh geometry={geometries.outerWall} material={outerWallMaterial} onClick={onBackgroundClick} />
      <mesh geometry={geometries.innerWall} material={innerWallMaterial} onClick={onBackgroundClick} />

      {/* Seamless Closed-Loop Polished Terrazzo Floor with Real-Time Planar Reflections */}
      <mesh
        ref={floorMeshRef}
        geometry={geometries.floor}
        material={floorMaterial}
        onClick={onBackgroundClick}
      />

      {/* Sculpted Curved White Skylight Architecture (shared materials + instanced louvers) */}
      <mesh geometry={geometries.soffitLeft} material={archMaterials.soffitMat} />
      <mesh geometry={geometries.soffitRight} material={archMaterials.soffitMat} />
      <mesh geometry={geometries.cofferLeft} material={archMaterials.cofferMat} />
      <mesh geometry={geometries.cofferRight} material={archMaterials.cofferMat} />
      <mesh geometry={geometries.skylightGlass}>
        <meshBasicMaterial map={procedural.skylight} />
      </mesh>

      <instancedMesh
        ref={beamsMeshRef}
        args={[archMaterials.beamGeo, archMaterials.beamMat, ceilingBeams.length]}
        frustumCulled={false}
      />

      {/* Soft diagonal volumetric sunlight veils inside the sunlit skylight zones */}
      <group ref={sunShaftsGroupRef}>
        {sunShafts.map((shaft) => (
          <mesh
            key={shaft.key}
            position={[shaft.position.x, shaft.position.y, shaft.position.z]}
            rotation={[0, shaft.rotationY, -0.44]}
            raycast={() => null}
          >
            <planeGeometry args={[3.4, WALL_HEIGHT * 1.18]} />
            <meshBasicMaterial
              map={procedural.sunShaft}
              color="#ffe9b8"
              transparent
              opacity={focusedBayId ? 0.015 : 0.21}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>

      {/* Memoized 3D painting frames around the loop */}
      {bays.map((bay) => (
        <ArtworkFrame
          key={bay.bayId}
          bay={bay}
          sizeId={artworkSizes[bay.artwork.id] ?? 'md'}
          frameId={artworkFrames[bay.artwork.id] ?? bay.artwork.defaultFrame ?? 'oak'}
          isFocused={focusedBayId === bay.bayId}
          isActive={activeBayId === bay.bayId}
          hiddenInFocus={
            focusedBayObj !== null &&
            focusedBayObj.bayId !== bay.bayId &&
            leavingBayId !== bay.bayId &&
            focusedBayObj.wall === bay.wall &&
            Math.abs(loopDelta(focusedBayObj.s, bay.s)) < 9.5
          }
          isMobile={perf.isMobile}
          enableShadows={perf.enableShadows}
          enableBump={perf.enableBump}
          plaqueWidth={perf.plaqueWidth}
          anisotropy={perf.anisotropy}
          texture={textures[bay.artwork.id] ?? null}
          canvasBump={procedural.canvasBump}
          shadowTexture={procedural.shadow}
          shared={sharedArtwork}
          onSelectBay={onSelectBay}
          onHoverChange={onHoverBay}
        />
      ))}
    </>
  )
}
