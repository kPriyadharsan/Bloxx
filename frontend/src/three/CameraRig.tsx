import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { getSizeOption } from '../data/artworks'
import type { SizeId } from '../data/artworks'
import type { GalleryBayInstance } from './ArtworkFrame'
import {
  HALF_WIDTH,
  WALL_HEIGHT,
  getCorridorCameraPoseAtS,
  getFocusCameraPoseAtS,
  loopDelta,
  sampleLoop,
  wrapS,
} from './curveMath'

interface CameraRigProps {
  bays: GalleryBayInstance[]
  scrollSTargetRef: MutableRefObject<number>
  scrollVelocityRef: MutableRefObject<number>
  focusedBayId: string | null
  artworkSizes: Record<string, SizeId>
  isModalOpen: boolean
  isMobile: boolean
  cameraSRef: MutableRefObject<number>
  /** Fires ONLY when nearest bay index or zone name actually changes (zero per-frame React re-renders!) */
  onActiveChange?: (bayIndex: number, zoneName: string) => void
}

const UP = new THREE.Vector3(0, 1, 0)
const MAX_SCROLL_LEAD = 7.5
const MAX_SCROLL_SPEED = 24.0
const WALL_SAFETY_MARGIN = 0.65

export function CameraRig({
  bays,
  scrollSTargetRef,
  scrollVelocityRef,
  focusedBayId,
  artworkSizes,
  isModalOpen,
  isMobile,
  cameraSRef,
  onActiveChange,
}: CameraRigProps) {
  const { camera, size, get } = useThree()
  const smoothSRef = useRef(0)
  const smoothWallBiasRef = useRef(1)
  const lookAtRef = useRef(new THREE.Vector3())
  const pointerRef = useRef({ x: 0, y: 0 })
  const smoothPointerRef = useRef({ x: 0, y: 0 })
  const initializedRef = useRef(false)
  const isTransitioningRef = useRef(false)
  const prevFocusedRef = useRef<string | null>(null)
  const tweenPosRef = useRef<gsap.core.Tween | null>(null)
  const tweenLookRef = useRef<gsap.core.Tween | null>(null)
  const tweenGlideRef = useRef<gsap.core.Tween | null>(null)
  const focusGlideSRef = useRef<number>(0)
  const focusGlideScaleRef = useRef<number>(1)
  const lastReportedBayRef = useRef<number>(-1)
  const lastReportedZoneRef = useRef<string>('')

  // Pre-allocated scratch vectors eliminate GC pauses on mobile phones
  const fwdScratch = useRef(new THREE.Vector3())
  const rightScratch = useRef(new THREE.Vector3())
  const targetPosScratch = useRef(new THREE.Vector3())
  const targetLookScratch = useRef(new THREE.Vector3())

  const aspect = size.width / Math.max(size.height, 1)
  // Wider FOV in mobile portrait corridor shows BOTH gallery walls simultaneously;
  // smoothly narrows to distortion-free 60° when looking closer at a painting.
  const corridorFov = aspect < 0.65 ? 82 : aspect < 0.85 ? 70 : aspect < 1.05 ? 50 : 44
  const focusFov = aspect < 0.65 ? 62 : aspect < 0.85 ? 58 : aspect < 1.05 ? 50 : 44
  const targetFov = focusedBayId ? focusFov : corridorFov

  useEffect(() => {
    if (initializedRef.current) return
    const cam = get().camera as THREE.PerspectiveCamera
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }
  }, [targetFov, get])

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
      tweenGlideRef.current?.kill()
    }
  }, [])

  // Smoothstep-interpolated wall bias between the two bracketing bays along the loop:
  // hits exact ±1 at every painting AND glides seamlessly through 0 between opposite walls (zero cuts!).
  const getWallBiasAtS = (rawS: number) => {
    if (bays.length === 0) return 1
    if (bays.length === 1) return bays[0].wall === 'right' ? 1 : -1

    let prevBay = bays[0]
    let nextBay = bays[0]
    let prevDist = -Infinity
    let nextDist = Infinity

    for (let i = 0; i < bays.length; i++) {
      const b = bays[i]
      // loopDelta(rawS, b.s) is positive when b is ahead of rawS, negative when behind
      const d = loopDelta(rawS, b.s)
      if (d <= 0 && d > prevDist) {
        prevDist = d
        prevBay = b
      }
      if (d >= 0 && d < nextDist) {
        nextDist = d
        nextBay = b
      }
    }

    const aBias = prevBay.wall === 'right' ? 1 : -1
    const bBias = nextBay.wall === 'right' ? 1 : -1
    const span = nextDist - prevDist
    if (span < 0.001) return aBias
    const rawT = THREE.MathUtils.clamp(-prevDist / span, 0, 1)
    const smoothT = rawT * rawT * (3 - 2 * rawT)
    return THREE.MathUtils.lerp(aBias, bBias, smoothT)
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    const startS = scrollSTargetRef.current
    const startBias = getWallBiasAtS(startS)
    smoothSRef.current = startS
    smoothWallBiasRef.current = startBias
    const pose = getCorridorCameraPoseAtS(startS, startBias, aspect)
    const cam = get().camera as THREE.PerspectiveCamera
    cam.fov = targetFov
    cam.updateProjectionMatrix()
    camera.position.copy(pose.position)
    lookAtRef.current.copy(pose.lookAt)
    camera.lookAt(lookAtRef.current)
    cameraSRef.current = wrapS(startS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const prevId = prevFocusedRef.current
    if (focusedBayId === prevId) return
    prevFocusedRef.current = focusedBayId

    tweenPosRef.current?.kill()
    tweenLookRef.current?.kill()
    tweenGlideRef.current?.kill()

    const cam = get().camera as THREE.PerspectiveCamera
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (focusedBayId) {
      const bay = bays.find((b) => b.bayId === focusedBayId)
      if (!bay) return
      const prevBay = prevId ? bays.find((b) => b.bayId === prevId) ?? null : null
      const scale = getSizeOption(artworkSizes[bay.artwork.id] ?? 'md').scale
      const targetPose = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, focusFov, size.height)

      if (prefersReduced) {
        focusGlideSRef.current = wrapS(bay.s)
        focusGlideScaleRef.current = scale
        cameraSRef.current = wrapS(bay.s)
        cam.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        cam.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        return
      }

      // Same-wall switching in close-up view: glide smoothly & linearly along the curved wall arc
      if (prevBay && prevBay.wall === bay.wall) {
        const startS = focusGlideSRef.current
        const startScale = focusGlideScaleRef.current
        const ds = loopDelta(wrapS(startS), bay.s)
        const glideState = { s: startS, scale: startScale }

        isTransitioningRef.current = true
        tweenGlideRef.current = gsap.to(glideState, {
          s: startS + ds,
          scale,
          duration: isMobile ? 0.56 : 0.65,
          ease: 'power2.inOut',
          onUpdate: () => {
            const curS = wrapS(glideState.s)
            focusGlideSRef.current = curS
            focusGlideScaleRef.current = glideState.scale
            cameraSRef.current = curS
            const pose = getFocusCameraPoseAtS(
              curS,
              bay.wall,
              glideState.scale,
              aspect,
              focusFov,
              size.height
            )
            cam.position.copy(pose.position)
            lookAtRef.current.copy(pose.lookAt)
            cam.lookAt(lookAtRef.current)
          },
          onComplete: () => {
            focusGlideSRef.current = wrapS(bay.s)
            focusGlideScaleRef.current = scale
            cameraSRef.current = wrapS(bay.s)
            isTransitioningRef.current = false
          },
        })
        return
      }

      focusGlideSRef.current = wrapS(bay.s)
      focusGlideScaleRef.current = scale
      cameraSRef.current = wrapS(bay.s)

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
      const targetS = scrollSTargetRef.current
      const targetBias = getWallBiasAtS(targetS)
      const targetPose = getCorridorCameraPoseAtS(targetS, targetBias, aspect)
      smoothSRef.current = targetS
      smoothWallBiasRef.current = targetBias
      scrollVelocityRef.current = 0
      cameraSRef.current = wrapS(targetS)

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

    // Smoothly morph FOV between wide two-wall mobile corridor and distortion-free close-up view
    if (Math.abs(cam.fov - targetFov) > 0.04) {
      cam.fov = THREE.MathUtils.lerp(cam.fov, targetFov, 1 - Math.exp(-5.5 * dt))
      cam.updateProjectionMatrix()
    } else if (cam.fov !== targetFov) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }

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
          focusGlideSRef.current = wrapS(bay.s)
          focusGlideScaleRef.current = scale
          const goal = getFocusCameraPoseAtS(bay.s, bay.wall, scale, aspect, focusFov, size.height)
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

    // Integrate frame-rate-independent touch momentum directly in WebGL render loop
    const vel = scrollVelocityRef.current
    if (vel !== 0) {
      const frameScale = dt * 60
      scrollSTargetRef.current += vel * frameScale
      const nextVel = vel * Math.pow(0.91, frameScale)
      scrollVelocityRef.current = Math.abs(nextVel) < 0.008 ? 0 : nextVel
    }

    // Prevent runaway scroll backlog on rapid wheel spins / fast phone flicks
    const lead = scrollSTargetRef.current - smoothSRef.current
    if (Math.abs(lead) > MAX_SCROLL_LEAD) {
      scrollSTargetRef.current = smoothSRef.current + Math.sign(lead) * MAX_SCROLL_LEAD
    }

    // Follow arc-length s smoothly along the loop rail with a hard speed cap
    const sDamp = 1 - Math.exp(-(isMobile ? 6.4 : 6.0) * dt)
    const rawStep = (scrollSTargetRef.current - smoothSRef.current) * sDamp
    const maxStep = MAX_SCROLL_SPEED * dt
    smoothSRef.current += THREE.MathUtils.clamp(rawStep, -maxStep, maxStep)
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

    const targetBias = getWallBiasAtS(wrapped)
    const biasDamp = 1 - Math.exp(-(isMobile ? 4.4 : 4.2) * dt)
    smoothWallBiasRef.current = THREE.MathUtils.lerp(
      smoothWallBiasRef.current,
      targetBias,
      biasDamp
    )

    // Ride DIRECTLY along the curved rail pose instead of straight-line Euclidean chord lerp,
    // so rapid corner scrolling can NEVER cut outside either curved wall!
    const pose = getCorridorCameraPoseAtS(wrapped, smoothWallBiasRef.current, aspect)
    const camSmp = sampleLoop(wrapped - (aspect < 0.85 ? 7.0 : 4.15))

    if (isMobile) {
      targetPosScratch.current.copy(pose.position)
      targetLookScratch.current.copy(pose.lookAt)
    } else {
      fwdScratch.current.copy(pose.lookAt).sub(pose.position).normalize()
      rightScratch.current.copy(fwdScratch.current).cross(UP).normalize()
      const px = smoothPointerRef.current.x * 0.14
      const py = -smoothPointerRef.current.y * 0.05
      targetPosScratch.current
        .copy(pose.position)
        .addScaledVector(rightScratch.current, px)
      targetPosScratch.current.y += py
      targetLookScratch.current
        .copy(pose.lookAt)
        .addScaledVector(rightScratch.current, px * 0.35)
      targetLookScratch.current.y += py * 0.35
    }

    // Hard geometric containment guard keeps the camera strictly between both curved walls & floor/ceiling
    const maxLat = HALF_WIDTH - WALL_SAFETY_MARGIN
    const dxCenter = targetPosScratch.current.x - camSmp.position.x
    const dzCenter = targetPosScratch.current.z - camSmp.position.z
    const lat = dxCenter * camSmp.right.x + dzCenter * camSmp.right.z
    if (Math.abs(lat) > maxLat) {
      const push = Math.sign(lat) * maxLat - lat
      targetPosScratch.current.x += camSmp.right.x * push
      targetPosScratch.current.z += camSmp.right.z * push
    }
    targetPosScratch.current.y = THREE.MathUtils.clamp(
      targetPosScratch.current.y,
      0.65,
      WALL_HEIGHT - 0.55
    )

    cam.position.copy(targetPosScratch.current)
    lookAtRef.current.copy(targetLookScratch.current)
    cam.lookAt(lookAtRef.current)
  })

  return null
}
