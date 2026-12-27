import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { ARTWORKS, getSizeOption } from '../data/artworks'
import type { SizeId } from '../data/artworks'
import { getCorridorCameraPose, getFocusCameraPose } from './curveMath'

interface CameraRigProps {
  /** Target continuous scroll progress [0 .. ARTWORKS.length - 1] */
  scrollTarget: number
  focusedArtworkId: string | null
  artworkSizes: Record<string, SizeId>
  isModalOpen: boolean
  onProgressChange?: (smoothIndex: number) => void
}

/**
 * Smooth cinematic camera controller:
 * - In corridor mode: glides smoothly along the curved gallery arc following scroll/drag/arrows
 *   with subtle pointer parallax for effortless physical presence.
 * - In focused mode: executes a silky GSAP flight straight in front of the selected artwork,
 *   framing it left-of-center on landscape screens (or upper-frame on mobile portrait).
 */
export function CameraRig({
  scrollTarget,
  focusedArtworkId,
  artworkSizes,
  isModalOpen,
  onProgressChange,
}: CameraRigProps) {
  const { camera, size } = useThree()
  const smoothScrollRef = useRef(scrollTarget)
  const lookAtRef = useRef(new THREE.Vector3())
  const pointerRef = useRef({ x: 0, y: 0 })
  const smoothPointerRef = useRef({ x: 0, y: 0 })
  const initializedRef = useRef(false)
  const isTransitioningRef = useRef(false)
  const prevFocusedRef = useRef<string | null>(null)
  const tweenPosRef = useRef<gsap.core.Tween | null>(null)
  const tweenLookRef = useRef<gsap.core.Tween | null>(null)

  const aspect = size.width / Math.max(size.height, 1)

  // Responsive camera FOV so narrow screens preserve generous architectural sightlines
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const targetFov = aspect < 0.72 ? 56 : aspect < 1.05 ? 50 : 44
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }
  }, [aspect, camera])

  // Subtle pointer parallax
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1
      pointerRef.current.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => window.removeEventListener('pointermove', handleMove)
  }, [])

  // Kill active tweens on unmount
  useEffect(() => {
    return () => {
      tweenPosRef.current?.kill()
      tweenLookRef.current?.kill()
    }
  }, [])

  // Helper: smoothly sample interpolated corridor pose for fractional index t
  const sampleCorridorPose = (t: number) => {
    const maxIdx = ARTWORKS.length - 1
    const clamped = THREE.MathUtils.clamp(t, -0.18, maxIdx + 0.12)
    const i0 = Math.max(0, Math.min(maxIdx, Math.floor(clamped)))
    const i1 = Math.max(0, Math.min(maxIdx, i0 + 1))
    const frac = THREE.MathUtils.clamp(clamped - i0, 0, 1)

    const a0 = ARTWORKS[i0]
    const a1 = ARTWORKS[i1]
    const phi = THREE.MathUtils.lerp(a0.phi, a1.phi, frac)
    const bias0 = a0.wall === 'right' ? 1 : -1
    const bias1 = a1.wall === 'right' ? 1 : -1
    const bias = THREE.MathUtils.lerp(bias0, bias1, frac)

    // Keep hero entry smoothly framed even at negative overshoot
    const extraPhi = clamped < 0 ? clamped * 0.12 : clamped > maxIdx ? (clamped - maxIdx) * 0.12 : 0
    return getCorridorCameraPose(phi + extraPhi, bias, aspect)
  }

  // Initial snap on mount so frame 1 opens on the exact hero corridor composition
  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    const pose = sampleCorridorPose(scrollTarget)
    camera.position.copy(pose.position)
    lookAtRef.current.copy(pose.lookAt)
    camera.lookAt(lookAtRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Handle focus / unfocus / switching focused painting with GSAP smooth camera flights
  useEffect(() => {
    if (focusedArtworkId === prevFocusedRef.current) return
    prevFocusedRef.current = focusedArtworkId

    tweenPosRef.current?.kill()
    tweenLookRef.current?.kill()

    const cam = camera as THREE.PerspectiveCamera
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (focusedArtworkId) {
      const art = ARTWORKS.find((a) => a.id === focusedArtworkId)
      if (!art) return
      const scale = getSizeOption(artworkSizes[art.id] ?? 'md').scale
      const targetPose = getFocusCameraPose(art.phi, art.wall, scale, aspect, cam.fov)
      smoothScrollRef.current = art.order

      if (prefersReduced) {
        camera.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        camera.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        return
      }

      isTransitioningRef.current = true
      tweenPosRef.current = gsap.to(camera.position, {
        x: targetPose.position.x,
        y: targetPose.position.y,
        z: targetPose.position.z,
        duration: 1.05,
        ease: 'power3.inOut',
        onComplete: () => {
          isTransitioningRef.current = false
        },
      })
      tweenLookRef.current = gsap.to(lookAtRef.current, {
        x: targetPose.lookAt.x,
        y: targetPose.lookAt.y,
        z: targetPose.lookAt.z,
        duration: 1.05,
        ease: 'power3.inOut',
      })
    } else {
      const targetPose = sampleCorridorPose(scrollTarget)
      smoothScrollRef.current = scrollTarget

      if (prefersReduced) {
        camera.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        camera.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        return
      }

      isTransitioningRef.current = true
      tweenPosRef.current = gsap.to(camera.position, {
        x: targetPose.position.x,
        y: targetPose.position.y,
        z: targetPose.position.z,
        duration: 0.95,
        ease: 'power3.inOut',
        onComplete: () => {
          isTransitioningRef.current = false
        },
      })
      tweenLookRef.current = gsap.to(lookAtRef.current, {
        x: targetPose.lookAt.x,
        y: targetPose.lookAt.y,
        z: targetPose.lookAt.z,
        duration: 0.95,
        ease: 'power3.inOut',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedArtworkId])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const cam = camera as THREE.PerspectiveCamera

    // Subtle smoothed mouse parallax
    const pxTarget = isModalOpen ? 0 : pointerRef.current.x
    const pyTarget = isModalOpen ? 0 : pointerRef.current.y
    const pDamp = 1 - Math.exp(-3.5 * dt)
    smoothPointerRef.current.x = THREE.MathUtils.lerp(smoothPointerRef.current.x, pxTarget, pDamp)
    smoothPointerRef.current.y = THREE.MathUtils.lerp(smoothPointerRef.current.y, pyTarget, pDamp)

    if (focusedArtworkId) {
      if (!isTransitioningRef.current) {
        // Adapt camera distance smoothly whenever user switches artwork size (40x50 / 60x75 / 80x100) or resizes window
        const art = ARTWORKS.find((a) => a.id === focusedArtworkId)
        if (art) {
          const scale = getSizeOption(artworkSizes[art.id] ?? 'md').scale
          const goal = getFocusCameraPose(art.phi, art.wall, scale, aspect, cam.fov)
          const damp = 1 - Math.exp(-6.0 * dt)
          const parX = smoothPointerRef.current.x * 0.06
          const parY = -smoothPointerRef.current.y * 0.035

          const rightOffset = goal.position
            .clone()
            .sub(goal.lookAt)
            .cross(new THREE.Vector3(0, 1, 0))
            .normalize()

          camera.position.lerp(
            goal.position
              .clone()
              .addScaledVector(rightOffset, parX)
              .add(new THREE.Vector3(0, parY, 0)),
            damp
          )
          lookAtRef.current.lerp(goal.lookAt, damp)
        }
      }
      camera.lookAt(lookAtRef.current)
      return
    }

    if (isTransitioningRef.current) {
      camera.lookAt(lookAtRef.current)
      return
    }

    // Smooth corridor walkthrough damping
    const damp = 1 - Math.exp(-6.2 * dt)
    smoothScrollRef.current = THREE.MathUtils.lerp(smoothScrollRef.current, scrollTarget, damp)
    onProgressChange?.(smoothScrollRef.current)

    const pose = sampleCorridorPose(smoothScrollRef.current)
    const forward = pose.lookAt.clone().sub(pose.position).normalize()
    const right = forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize()

    const px = smoothPointerRef.current.x * 0.16
    const py = -smoothPointerRef.current.y * 0.06

    const targetPos = pose.position
      .clone()
      .addScaledVector(right, px)
      .add(new THREE.Vector3(0, py, 0))
    const targetLook = pose.lookAt
      .clone()
      .addScaledVector(right, px * 0.35)
      .add(new THREE.Vector3(0, py * 0.4, 0))

    camera.position.lerp(targetPos, Math.min(1, damp * 1.45))
    lookAtRef.current.lerp(targetLook, Math.min(1, damp * 1.45))
    camera.lookAt(lookAtRef.current)
  })

  return null
}
