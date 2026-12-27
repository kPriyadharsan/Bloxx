import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { getSizeOption } from '../data/artworks'
import type { SizeId } from '../data/artworks'
import type { GalleryBayInstance } from './ArtworkFrame'
import { getCorridorCameraPoseAtS, getFocusCameraPoseAtS, wrapS } from './curveMath'

interface CameraRigProps {
  bays: GalleryBayInstance[]
  /** Unbounded continuous loop distance target (-inf .. +inf) for infinite seamless walkthrough! */
  scrollSTarget: number
  focusedBayId: string | null
  artworkSizes: Record<string, SizeId>
  isModalOpen: boolean
  onProgressS?: (smoothS: number) => void
}

/**
 * Infinite looping cinematic camera controller:
 * - Corridor mode: glides continuously forward OR backward around the 118 m closed asymmetric loop
 *   with zero dead-ends, zero teleport jumps, and subtle mouse parallax.
 * - Focus mode: executes a silky GSAP flight straight in front of any clicked painting on any straight,
 *   beveled, curved, or corner wall.
 */
export function CameraRig({
  bays,
  scrollSTarget,
  focusedBayId,
  artworkSizes,
  isModalOpen,
  onProgressS,
}: CameraRigProps) {
  const { camera, size, get } = useThree()
  const smoothSRef = useRef(scrollSTarget)
  const lookAtRef = useRef(new THREE.Vector3())
  const pointerRef = useRef({ x: 0, y: 0 })
  const smoothPointerRef = useRef({ x: 0, y: 0 })
  const initializedRef = useRef(false)
  const isTransitioningRef = useRef(false)
  const prevFocusedRef = useRef<string | null>(null)
  const tweenPosRef = useRef<gsap.core.Tween | null>(null)
  const tweenLookRef = useRef<gsap.core.Tween | null>(null)

  const aspect = size.width / Math.max(size.height, 1)

  // Responsive FOV via Three store instance (cleanly avoids React Compiler hook-arg mutation lint!)
  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera
    const targetFov = aspect < 0.72 ? 56 : aspect < 1.05 ? 50 : 44
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }
  }, [aspect, get])

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1
      pointerRef.current.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => window.removeEventListener('pointermove', handleMove)
  }, [])

  useEffect(() => {
    return () => {
      tweenPosRef.current?.kill()
      tweenLookRef.current?.kill()
    }
  }, [])

  // Estimate gentle wall-side gaze bias from the nearest bay to current wrapped loop coordinate s
  const getWallBiasAtS = (rawS: number) => {
    const wrapped = wrapS(rawS)
    let bestBias = 1
    let bestDist = Infinity
    for (const b of bays) {
      let d = Math.abs(wrapped - b.s)
      if (d > 50) d = Math.min(d, Math.abs(wrapped - b.s - 120), Math.abs(wrapped - b.s + 120))
      if (d < bestDist) {
        bestDist = d
        bestBias = b.wall === 'right' ? 0.92 : -0.78
      }
    }
    return bestBias
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    const pose = getCorridorCameraPoseAtS(scrollSTarget, getWallBiasAtS(scrollSTarget), aspect)
    camera.position.copy(pose.position)
    lookAtRef.current.copy(pose.lookAt)
    camera.lookAt(lookAtRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (focusedBayId === prevFocusedRef.current) return
    prevFocusedRef.current = focusedBayId

    tweenPosRef.current?.kill()
    tweenLookRef.current?.kill()

    const cam = get().camera as THREE.PerspectiveCamera
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (focusedBayId) {
      const bay = bays.find((b) => b.bayId === focusedBayId)
      if (!bay) return
      const scale = getSizeOption(artworkSizes[bay.artwork.id] ?? 'md').scale
      const targetPose = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, cam.fov)

      if (prefersReduced) {
        cam.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        cam.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        return
      }

      isTransitioningRef.current = true
      tweenPosRef.current = gsap.to(cam.position, {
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
      const targetPose = getCorridorCameraPoseAtS(scrollSTarget, getWallBiasAtS(scrollSTarget), aspect)
      smoothSRef.current = scrollSTarget

      if (prefersReduced) {
        cam.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        cam.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        return
      }

      isTransitioningRef.current = true
      tweenPosRef.current = gsap.to(cam.position, {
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
  }, [focusedBayId])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const cam = get().camera as THREE.PerspectiveCamera

    const pxTarget = isModalOpen ? 0 : pointerRef.current.x
    const pyTarget = isModalOpen ? 0 : pointerRef.current.y
    const pDamp = 1 - Math.exp(-3.5 * dt)
    smoothPointerRef.current.x = THREE.MathUtils.lerp(smoothPointerRef.current.x, pxTarget, pDamp)
    smoothPointerRef.current.y = THREE.MathUtils.lerp(smoothPointerRef.current.y, pyTarget, pDamp)

    if (focusedBayId) {
      if (!isTransitioningRef.current) {
        const bay = bays.find((b) => b.bayId === focusedBayId)
        if (bay) {
          const scale = getSizeOption(artworkSizes[bay.artwork.id] ?? 'md').scale
          const goal = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, cam.fov)
          const damp = 1 - Math.exp(-6.0 * dt)
          const parX = smoothPointerRef.current.x * 0.06
          const parY = -smoothPointerRef.current.y * 0.035

          const rightOffset = goal.position
            .clone()
            .sub(goal.lookAt)
            .cross(new THREE.Vector3(0, 1, 0))
            .normalize()

          cam.position.lerp(
            goal.position
              .clone()
              .addScaledVector(rightOffset, parX)
              .add(new THREE.Vector3(0, parY, 0)),
            damp
          )
          lookAtRef.current.lerp(goal.lookAt, damp)
        }
      }
      cam.lookAt(lookAtRef.current)
      return
    }

    if (isTransitioningRef.current) {
      cam.lookAt(lookAtRef.current)
      return
    }

    const damp = 1 - Math.exp(-6.2 * dt)
    smoothSRef.current = THREE.MathUtils.lerp(smoothSRef.current, scrollSTarget, damp)
    onProgressS?.(smoothSRef.current)

    const pose = getCorridorCameraPoseAtS(
      smoothSRef.current,
      getWallBiasAtS(smoothSRef.current),
      aspect
    )
    const forward = pose.lookAt.clone().sub(pose.position).normalize()
    const right = forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize()

    const px = smoothPointerRef.current.x * 0.16
    const py = -smoothPointerRef.current.y * 0.06

    cam.position.lerp(
      pose.position.clone().addScaledVector(right, px).add(new THREE.Vector3(0, py, 0)),
      Math.min(1, damp * 1.45)
    )
    lookAtRef.current.lerp(
      pose.lookAt.clone().addScaledVector(right, px * 0.35).add(new THREE.Vector3(0, py * 0.4, 0)),
      Math.min(1, damp * 1.45)
    )
    cam.lookAt(lookAtRef.current)
  })

  return null
}
