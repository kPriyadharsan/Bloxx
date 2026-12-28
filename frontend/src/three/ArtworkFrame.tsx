import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { getFrameOption, getSizeOption } from '../data/artworks'
import type { Artwork, FrameId, SizeId, WallSide } from '../data/artworks'
import { BASE_ART_HEIGHT, BASE_ART_WIDTH, getArtworkPlacementAtS } from './curveMath'
import { getSharedPlaqueTexture } from './textures'

export interface GalleryBayInstance {
  bayId: string
  bayIndex: number
  s: number
  wall: WallSide
  artwork: Artwork
  isPrimary: boolean
}

interface ArtworkFrameProps {
  bay: GalleryBayInstance
  sizeId: SizeId
  frameId: FrameId
  isFocused: boolean
  isActive: boolean
  hiddenInFocus?: boolean
  isMobile: boolean
  enableShadows: boolean
  enableBump: boolean
  plaqueWidth: number
  anisotropy: number
  texture: THREE.Texture | null
  canvasBump: THREE.Texture
  shadowTexture: THREE.Texture
  frameTextures: Record<FrameId, THREE.Texture>
  onSelectBay: (bay: GalleryBayInstance) => void
  onHoverChange?: (bayId: string | null) => void
}

function ArtworkFrameInner({
  bay,
  sizeId,
  frameId,
  isFocused,
  isActive,
  hiddenInFocus = false,
  isMobile,
  enableShadows,
  enableBump,
  plaqueWidth,
  anisotropy,
  texture,
  canvasBump,
  shadowTexture,
  frameTextures,
  onSelectBay,
  onHoverChange,
}: ArtworkFrameProps) {
  const { artwork } = bay
  const placement = useMemo(
    () => getArtworkPlacementAtS(bay.s, bay.wall),
    [bay.s, bay.wall]
  )
  const sizeOpt = useMemo(() => getSizeOption(sizeId), [sizeId])
  const frameOpt = useMemo(() => getFrameOption(frameId), [frameId])

  const groupRef = useRef<THREE.Group>(null)
  const artGroupRef = useRef<THREE.Group>(null)
  const plaqueRef = useRef<THREE.Mesh>(null)
  const shadowRef = useRef<THREE.Mesh>(null)

  const [hovered, setHovered] = useState(false)
  const currentScale = useRef(sizeOpt.scale)
  const currentHoverZ = useRef(0)

  // Shared plaque texture avoids allocating 33 duplicate canvases across the loop (~12x less VRAM!)
  const plaqueTexture = useMemo(
    () => getSharedPlaqueTexture(artwork.title, artwork.artist, plaqueWidth, anisotropy),
    [artwork.title, artwork.artist, plaqueWidth, anisotropy]
  )

  useEffect(() => {
    if (isMobile) return
    if (hovered) {
      document.body.style.cursor = 'pointer'
      onHoverChange?.(bay.bayId)
    } else {
      onHoverChange?.(null)
    }
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered, bay.bayId, onHoverChange, isMobile])

  useFrame((_, delta) => {
    const targetS = sizeOpt.scale
    const targetZ = !isMobile && hovered && !isFocused ? 0.036 : isFocused ? 0.015 : 0
    const dS = Math.abs(currentScale.current - targetS)
    const dZ = Math.abs(currentHoverZ.current - targetZ)
    // Skip redundant scene-graph writes once settled (major mobile CPU win across 33 bays!)
    if (dS < 0.0008 && dZ < 0.0004) return

    const dt = Math.min(delta, 0.05)
    const speed = 1 - Math.exp(-9.5 * dt)

    currentScale.current = THREE.MathUtils.lerp(currentScale.current, targetS, speed)
    currentHoverZ.current = THREE.MathUtils.lerp(currentHoverZ.current, targetZ, speed)

    const s = currentScale.current
    if (artGroupRef.current) {
      artGroupRef.current.scale.set(s, s, 1)
      artGroupRef.current.position.z = currentHoverZ.current
    }
    if (shadowRef.current) {
      const spread = 1.24 + currentHoverZ.current * 1.4
      shadowRef.current.scale.set(BASE_ART_WIDTH * s * spread, BASE_ART_HEIGHT * s * spread, 1)
      shadowRef.current.position.y = -0.058 * s - currentHoverZ.current * 0.4
    }
    if (plaqueRef.current) {
      const bottomEdge =
        -(BASE_ART_HEIGHT * s) / 2 - (frameId === 'none' ? 0 : frameOpt.moldingWidth * s)
      plaqueRef.current.position.y = bottomEdge - 0.165
    }
  })

  const w = BASE_ART_WIDTH
  const h = BASE_ART_HEIGHT
  const m = frameId === 'none' ? 0 : frameOpt.moldingWidth
  const d = frameOpt.moldingDepth
  const frameTex = frameTextures[frameId]

  const isFrameless = frameId === 'none'
  const canvasZ = isFrameless ? d * 0.5 : d * 0.46

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelectBay(bay)
  }

  return (
    <group
      ref={groupRef}
      visible={!hiddenInFocus}
      position={[placement.position.x, placement.position.y, placement.position.z]}
      rotation={[0, placement.rotationY, 0]}
    >
      {/* Soft cast drop shadow right on plaster wall surface (replaces costly mobile real-time shadows) */}
      <mesh
        ref={shadowRef}
        position={[0.025, -0.058, -0.008]}
        scale={[w * sizeOpt.scale * 1.24, h * sizeOpt.scale * 1.24, 1]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={isFocused ? 0.96 : isActive ? 0.88 : 0.8}
          depthWrite={false}
        />
      </mesh>

      {/* Scaled artwork + live frame assembly */}
      <group
        ref={artGroupRef}
        scale={[sizeOpt.scale, sizeOpt.scale, 1]}
        onClick={handleClick}
        onPointerOver={
          isMobile
            ? undefined
            : (e) => {
                e.stopPropagation()
                setHovered(true)
              }
        }
        onPointerOut={
          isMobile
            ? undefined
            : (e) => {
                e.stopPropagation()
                setHovered(false)
              }
        }
      >
        {/* Stretched canvas backing box */}
        <mesh
          position={[0, 0, canvasZ * 0.5 - 0.006]}
          castShadow={enableShadows}
          receiveShadow={enableShadows}
        >
          <boxGeometry args={[w, h, canvasZ]} />
          <meshStandardMaterial
            color={isFrameless ? artwork.spillColor : '#ddd8cf'}
            roughness={0.92}
            metalness={0.0}
          />
        </mesh>

        {/* Primary painting surface — keyed on texture UUID so async textures bind immediately */}
        <mesh position={[0, 0, canvasZ + 0.002]} receiveShadow={enableShadows}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial
            key={texture ? texture.uuid : 'placeholder'}
            map={texture ?? undefined}
            color={texture ? '#ffffff' : artwork.spillColor}
            bumpMap={enableBump ? canvasBump : undefined}
            bumpScale={0.018}
            roughness={0.44}
            metalness={0.03}
            envMapIntensity={0.82}
          />
        </mesh>

        {/* Architectural beveled 4-sided molding frame */}
        {!isFrameless && (
          <group>
            <mesh
              position={[0, h / 2 + m / 2, d / 2 - 0.004]}
              castShadow={enableShadows}
              receiveShadow={enableShadows}
            >
              <boxGeometry args={[w + m * 2, m, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.85 : 0.78}
              />
            </mesh>
            <mesh
              position={[0, -(h / 2 + m / 2), d / 2 - 0.004]}
              castShadow={enableShadows}
              receiveShadow={enableShadows}
            >
              <boxGeometry args={[w + m * 2, m, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.85 : 0.78}
              />
            </mesh>
            <mesh
              position={[-(w / 2 + m / 2), 0, d / 2 - 0.004]}
              castShadow={enableShadows}
              receiveShadow={enableShadows}
            >
              <boxGeometry args={[m, h, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.85 : 0.78}
              />
            </mesh>
            <mesh
              position={[w / 2 + m / 2, 0, d / 2 - 0.004]}
              castShadow={enableShadows}
              receiveShadow={enableShadows}
            >
              <boxGeometry args={[m, h, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.85 : 0.78}
              />
            </mesh>
            {/* Inner rabbet shadow lip */}
            <mesh position={[0, h / 2 - 0.005, canvasZ + 0.004]}>
              <planeGeometry args={[w, 0.016]} />
              <meshBasicMaterial color="#191614" transparent opacity={0.28} depthWrite={false} />
            </mesh>
            <mesh position={[-(w / 2 - 0.005), 0, canvasZ + 0.004]}>
              <planeGeometry args={[0.016, h]} />
              <meshBasicMaterial color="#191614" transparent opacity={0.22} depthWrite={false} />
            </mesh>
            <mesh position={[w / 2 - 0.005, 0, canvasZ + 0.004]}>
              <planeGeometry args={[0.016, h]} />
              <meshBasicMaterial color="#191614" transparent opacity={0.22} depthWrite={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Wall-mounted title + artist plaque painted cleanly below the frame */}
      <mesh
        ref={plaqueRef}
        position={[0, -(h * sizeOpt.scale) / 2 - m * sizeOpt.scale - 0.165, -0.004]}
      >
        <planeGeometry args={[0.96, 0.24]} />
        <meshBasicMaterial
          key={plaqueTexture.uuid}
          map={plaqueTexture}
          transparent
          opacity={isFocused ? 0.96 : 0.9}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

export const ArtworkFrame = memo(ArtworkFrameInner)
