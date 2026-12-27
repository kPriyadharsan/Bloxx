import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { getSizeOption } from '../data/artworks'
import type { SizeId } from '../data/artworks'
import type { GalleryBayInstance } from './ArtworkFrame'
import {
  getCorridorCameraPoseAtS,
  getFocusCameraPoseAtS,
  loopDelta,
  sampleLoop,
  wrapS,
} from './curveMath'

interface CameraRigProps {
  bays: GalleryBayInstance[]
  scrollSTarget: number
  focusedBayId: string | null
  artworkSizes: Record<string, SizeId>
  isModalOpen: boolean
  isMobile: boolean
  cameraSRef: MutableRefObject<number>
  /** Fires ONLY when nearest bay index or zone name actually changes (zero per-frame React re-renders!) */
  onActiveChange?: (bayIndex: number, zoneName: string) => void
}

const UP = new THREE.Vector3(0, 1, 0)

export function CameraRig({
  bays,
  scrollSTarget,
  focusedBayId,
  artworkSizes,
  isModalOpen,
  isMobile,
  cameraSRef,
  onActiveChange,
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
  const lastReportedBayRef = useRef<number>(-1)
  const lastReportedZoneRef = useRef<string>('')

  // Pre-allocated scratch vectors eliminate GC pauses on mobile phones
  const fwdScratch = useRef(new THREE.Vector3())
  const rightScratch = useRef(new THREE.Vector3())
  const targetPosScratch = useRef(new THREE.Vector3())
  const targetLookScratch = useRef(new THREE.Vector3())

  const aspect = size.width / Math.max(size.height, 1)

  useEffect(() => {
    const cam = get().camera as THREE.PerspectiveCamera
    const targetFov = aspect < 0.65 ? 62 : aspect < 0.85 ? 58 : aspect < 1.05 ? 50 : 44
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }
  }, [aspect, get])

  useEffect(() => {
    if (isMobile) return
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1
      pointerRef.current.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => window.removeEventListener('pointermove', handleMove)
  }, [isMobile])

  useEffect(() => {
    return () => {
      tweenPosRef.current?.kill()
      tweenLookRef.current?.kill()
    }
  }, [])

  const getWallBiasAtS = (rawS: number) => {
    let bestBias = 1
    let bestDist = Infinity
    for (let i = 0; i < bays.length; i++) {
      const b = bays[i]
      const d = Math.abs(loopDelta(rawS, b.s))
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
    cameraSRef.current = wrapS(scrollSTarget)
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
      const targetPose = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, cam.fov, size.height)
      cameraSRef.current = wrapS(bay.s)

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
        duration: isMobile ? 0.85 : 1.05,
        ease: 'power3.inOut',
        onComplete: () => {
          isTransitioningRef.current = false
        },
      })
      tweenLookRef.current = gsap.to(lookAtRef.current, {
        x: targetPose.lookAt.x,
        y: targetPose.lookAt.y,
        z: targetPose.lookAt.z,
        duration: isMobile ? 0.85 : 1.05,
        ease: 'power3.inOut',
      })
    } else {
      const targetPose = getCorridorCameraPoseAtS(scrollSTarget, getWallBiasAtS(scrollSTarget), aspect)
      smoothSRef.current = scrollSTarget
      cameraSRef.current = wrapS(scrollSTarget)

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
        duration: isMobile ? 0.8 : 0.95,
        ease: 'power3.inOut',
        onComplete: () => {
          isTransitioningRef.current = false
        },
      })
      tweenLookRef.current = gsap.to(lookAtRef.current, {
        x: targetPose.lookAt.x,
        y: targetPose.lookAt.y,
        z: targetPose.lookAt.z,
        duration: isMobile ? 0.8 : 0.95,
        ease: 'power3.inOut',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedBayId])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const cam = get().camera as THREE.PerspectiveCamera

    if (!isMobile) {
      const pxTarget = isModalOpen ? 0 : pointerRef.current.x
      const pyTarget = isModalOpen ? 0 : pointerRef.current.y
      const pDamp = 1 - Math.exp(-3.5 * dt)
      smoothPointerRef.current.x = THREE.MathUtils.lerp(smoothPointerRef.current.x, pxTarget, pDamp)
      smoothPointerRef.current.y = THREE.MathUtils.lerp(smoothPointerRef.current.y, pyTarget, pDamp)
    }

    if (focusedBayId) {
      if (!isTransitioningRef.current) {
        const bay = bays.find((b) => b.bayId === focusedBayId)
        if (bay) {
          const scale = getSizeOption(artworkSizes[bay.artwork.id] ?? 'md').scale
          const goal = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, cam.fov, size.height)
          const damp = 1 - Math.exp(-6.5 * dt)

          if (isMobile) {
            targetPosScratch.current.copy(goal.position)
          } else {
            rightScratch.current
              .copy(goal.position)
              .sub(goal.lookAt)
              .cross(UP)
              .normalize()
            targetPosScratch.current
              .copy(goal.position)
              .addScaledVector(rightScratch.current, smoothPointerRef.current.x * 0.06)
            targetPosScratch.current.y -= smoothPointerRef.current.y * 0.035
          }

          cam.position.lerp(targetPosScratch.current, damp)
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

    const damp = 1 - Math.exp(-(isMobile ? 9.5 : 6.4) * dt)
    smoothSRef.current = THREE.MathUtils.lerp(smoothSRef.current, scrollSTarget, damp)
    const wrapped = wrapS(smoothSRef.current)
    cameraSRef.current = wrapped

    // Find nearest bay & zone inside useFrame, notify React ONLY when changed!
    if (onActiveChange && bays.length > 0) {
      let bestIdx = 0
      let bestDist = Infinity
      for (let i = 0; i < bays.length; i++) {
        const d = Math.abs(loopDelta(wrapped, bays[i].s))
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      }
      const zone = sampleLoop(wrapped).zoneName
      if (bestIdx !== lastReportedBayRef.current || zone !== lastReportedZoneRef.current) {
        lastReportedBayRef.current = bestIdx
        lastReportedZoneRef.current = zone
        onActiveChange(bestIdx, zone)
      }
    }

    const pose = getCorridorCameraPoseAtS(wrapped, getWallBiasAtS(wrapped), aspect)
    if (isMobile) {
      cam.position.lerp(pose.position, Math.min(1, damp * 1.45))
      lookAtRef.current.lerp(pose.lookAt, Math.min(1, damp * 1.45))
    } else {
      fwdScratch.current.copy(pose.lookAt).sub(pose.position).normalize()
      rightScratch.current.copy(fwdScratch.current).cross(UP).normalize()
      const px = smoothPointerRef.current.x * 0.16
      const py = -smoothPointerRef.current.y * 0.06
      targetPosScratch.current
        .copy(pose.position)
        .addScaledVector(rightScratch.current, px)
      targetPosScratch.current.y += py
      targetLookScratch.current
        .copy(pose.lookAt)
        .addScaledVector(rightScratch.current, px * 0.35)
      targetLookScratch.current.y += py * 0.4
      cam.position.lerp(targetPosScratch.current, Math.min(1, damp * 1.45))
      lookAtRef.current.lerp(targetLookScratch.current, Math.min(1, damp * 1.45))
    }

    cam.lookAt(lookAtRef.current)
  })

  return null
}
