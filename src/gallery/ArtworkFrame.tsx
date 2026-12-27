import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { getFrameOption, getSizeOption } from '../data/artworks'
import type { Artwork, FrameId, SizeId } from '../data/artworks'
import { BASE_ART_HEIGHT, BASE_ART_WIDTH, getArtworkPlacement } from './curveMath'
import { createPlaqueTexture } from './textures'

interface ArtworkFrameProps {
  artwork: Artwork
  sizeId: SizeId
  frameId: FrameId
  isFocused: boolean
  isActive: boolean
  isAnyFocused: boolean
  texture: THREE.Texture | null
  canvasBump: THREE.Texture
  shadowTexture: THREE.Texture
  frameTextures: Record<FrameId, THREE.Texture>
  onSelect: (artwork: Artwork) => void
  onHoverChange?: (artworkId: string | null) => void
}

export function ArtworkFrame({
  artwork,
  sizeId,
  frameId,
  isFocused,
  isActive,
  texture,
  canvasBump,
  shadowTexture,
  frameTextures,
  onSelect,
  onHoverChange,
}: ArtworkFrameProps) {
  const placement = useMemo(
    () => getArtworkPlacement(artwork.phi, artwork.wall),
    [artwork.phi, artwork.wall]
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

  const plaqueTexture = useMemo(
    () => createPlaqueTexture(artwork.title, artwork.artist),
    [artwork.title, artwork.artist]
  )

  useEffect(() => {
    return () => {
      plaqueTexture.dispose()
    }
  }, [plaqueTexture])

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer'
      onHoverChange?.(artwork.id)
    } else {
      onHoverChange?.(null)
    }
    return () => {
      if (hovered) document.body.style.cursor = 'auto'
    }
  }, [hovered, artwork.id, onHoverChange])

  // Smoothly animate live size changes & subtle hover lift
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const speed = 1 - Math.exp(-9.5 * dt)

    currentScale.current = THREE.MathUtils.lerp(currentScale.current, sizeOpt.scale, speed)
    const targetZ = hovered && !isFocused ? 0.036 : isFocused ? 0.015 : 0
    currentHoverZ.current = THREE.MathUtils.lerp(currentHoverZ.current, targetZ, speed)

    const s = currentScale.current
    if (artGroupRef.current) {
      artGroupRef.current.scale.set(s, s, 1)
      artGroupRef.current.position.z = currentHoverZ.current
    }
    if (shadowRef.current) {
      // Scale shadow proportionally with artwork + slight spread when hovering
      const spread = 1.24 + currentHoverZ.current * 1.4
      shadowRef.current.scale.set(BASE_ART_WIDTH * s * spread, BASE_ART_HEIGHT * s * spread, 1)
      shadowRef.current.position.y = -0.058 * s - currentHoverZ.current * 0.4
    }
    if (plaqueRef.current) {
      // Keep crisp gallery spacing beneath the bottom frame edge regardless of selected print size
      const bottomEdge = -(BASE_ART_HEIGHT * s) / 2 - (frameId === 'none' ? 0 : frameOpt.moldingWidth * s)
      plaqueRef.current.position.y = bottomEdge - 0.145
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
    onSelect(artwork)
  }

  return (
    <group
      ref={groupRef}
      position={[placement.position.x, placement.position.y, placement.position.z]}
      rotation={[0, placement.rotationY, 0]}
    >
      {/* Soft cast drop shadow right on plaster wall surface */}
      <mesh
        ref={shadowRef}
        position={[0.02, -0.058, -0.008]}
        scale={[w * sizeOpt.scale * 1.24, h * sizeOpt.scale * 1.24, 1]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={isFocused ? 0.85 : isActive ? 0.78 : 0.68}
          depthWrite={false}
        />
      </mesh>

      {/* Scaled artwork + live frame assembly */}
      <group
        ref={artGroupRef}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          setHovered(false)
        }}
      >
        {/* Stretched canvas backing box (visible deep wrapped edge when unframed) */}
        <mesh position={[0, 0, canvasZ * 0.5 - 0.006]} castShadow receiveShadow>
          <boxGeometry args={[w, h, canvasZ]} />
          <meshStandardMaterial
            color={isFrameless ? artwork.spillColor : '#ddd8cf'}
            roughness={0.92}
            metalness={0.0}
          />
        </mesh>

        {/* Primary impasto painting surface — keyed on texture UUID so R3F compiles USE_MAP immediately after async load */}
        <mesh position={[0, 0, canvasZ + 0.002]} receiveShadow>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial
            key={texture ? texture.uuid : 'placeholder'}
            map={texture ?? undefined}
            color={texture ? '#ffffff' : artwork.spillColor}
            bumpMap={canvasBump}
            bumpScale={0.014}
            roughness={0.62}
            metalness={0.02}
          />
        </mesh>

        {/* Architectural beveled 4-sided molding frame (live swaps wood / brass / black / white) */}
        {!isFrameless && (
          <group>
            {/* Top molding rail */}
            <mesh position={[0, h / 2 + m / 2, d / 2 - 0.004]} castShadow receiveShadow>
              <boxGeometry args={[w + m * 2, m, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.4 : 0.5}
              />
            </mesh>
            {/* Bottom molding rail */}
            <mesh position={[0, -(h / 2 + m / 2), d / 2 - 0.004]} castShadow receiveShadow>
              <boxGeometry args={[w + m * 2, m, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.4 : 0.5}
              />
            </mesh>
            {/* Left molding rail */}
            <mesh position={[-(w / 2 + m / 2), 0, d / 2 - 0.004]} castShadow receiveShadow>
              <boxGeometry args={[m, h, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.4 : 0.5}
              />
            </mesh>
            {/* Right molding rail */}
            <mesh position={[w / 2 + m / 2, 0, d / 2 - 0.004]} castShadow receiveShadow>
              <boxGeometry args={[m, h, d]} />
              <meshStandardMaterial
                map={frameTex}
                roughness={frameOpt.roughness}
                metalness={frameOpt.metalness}
                envMapIntensity={frameId === 'brass' ? 1.4 : 0.5}
              />
            </mesh>
            {/* Subtle dark inner rabbet shadow lip for museum framing depth */}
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
        position={[0, -(h * sizeOpt.scale) / 2 - m * sizeOpt.scale - 0.145, -0.004]}
      >
        <planeGeometry args={[0.88, 0.22]} />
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
