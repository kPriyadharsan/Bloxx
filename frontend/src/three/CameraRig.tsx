import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import * as THREE from 'three'
import { getSizeOption } from '../data/artworks'
import type { SizeId } from '../data/artworks'
import type { GalleryBayInstance } from './ArtworkFrame'
import {
  MAX_SCROLL_LEAD,
  WALL_SAFETY_MARGIN,
  clampPositionInsideLoop,
  findClosestPointOnLoop,
  getCorridorCameraPoseAtS,
  getFocusCameraPoseAtS,
  loopDelta,
  railToWorld,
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
  cameraUnwrappedSRef: MutableRefObject<number>
  isCameraExitingRef: MutableRefObject<boolean>
  /** Fires ONLY when nearest bay index or zone name actually changes (zero per-frame React re-renders!) */
  onActiveChange?: (bayIndex: number, zoneName: string) => void
}

const UP = new THREE.Vector3(0, 1, 0)
const MAX_SCROLL_SPEED = 14.5
const BIAS_KERNEL_SIGMA = 3.2
const EXIT_WALL_MARGIN = Math.min(WALL_SAFETY_MARGIN, 0.92)

export function CameraRig({
  bays,
  scrollSTargetRef,
  scrollVelocityRef,
  focusedBayId,
  artworkSizes,
  isModalOpen,
  isMobile,
  cameraSRef,
  cameraUnwrappedSRef,
  isCameraExitingRef,
  onActiveChange,
}: CameraRigProps) {
  const { camera, size, get } = useThree()
  const smoothSRef = useRef(0)
  const smoothSpeedRef = useRef(0)
  const smoothWallBiasRef = useRef(1)
  const lookAtRef = useRef(new THREE.Vector3())
  const pointerRef = useRef({ x: 0, y: 0 })
  const smoothPointerRef = useRef({ x: 0, y: 0 })
  const initializedRef = useRef(false)
  const isTransitioningRef = useRef(false)
  const prevFocusedRef = useRef<string | null>(null)
  const tweenRailRef = useRef<gsap.core.Tween | null>(null)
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
      tweenRailRef.current?.kill()
      tweenGlideRef.current?.kill()
      isCameraExitingRef.current = false
    }
  }, [isCameraExitingRef])

  // Smooth C-infinity Gaussian-weighted wall bias around the closed loop:
  // never snaps even when opposite-wall bays share almost the same arc-length s.
  const getWallBiasAtS = (rawS: number) => {
    if (bays.length === 0) return 1
    if (bays.length === 1) return bays[0].wall === 'right' ? 1 : -1

    let weighted = 0
    let totalW = 0
    const invTwoSigmaSq = 1 / (2 * BIAS_KERNEL_SIGMA * BIAS_KERNEL_SIGMA)
    for (let i = 0; i < bays.length; i++) {
      const b = bays[i]
      const d = loopDelta(rawS, b.s)
      if (Math.abs(d) > BIAS_KERNEL_SIGMA * 3.0) continue
      const w = Math.exp(-(d * d) * invTwoSigmaSq)
      weighted += (b.wall === 'right' ? 1 : -1) * w
      totalW += w
    }
    return totalW > 0.0001 ? weighted / totalW : 0
  }

  // Rail-space transition between any two poses guarantees curved corners can never be clipped
  const runRailTransition = (
    targetPos: THREE.Vector3,
    targetLook: THREE.Vector3,
    duration: number,
    isExit: boolean,
    wallMargin: number
  ) => {
    const cam = get().camera as THREE.PerspectiveCamera
    const startCam = findClosestPointOnLoop(cam.position.x, cam.position.z)
    const endCam = findClosestPointOnLoop(targetPos.x, targetPos.z)
    const startLook = findClosestPointOnLoop(lookAtRef.current.x, lookAtRef.current.z)
    const endLook = findClosestPointOnLoop(targetLook.x, targetLook.z)

    const dCamS = loopDelta(startCam.s, endCam.s)
    const dLookS = loopDelta(startLook.s, endLook.s)
    const startY = cam.position.y
    const endY = targetPos.y
    const startLookY = lookAtRef.current.y
    const endLookY = targetLook.y
    const state = { t: 0 }

    isTransitioningRef.current = true
    isCameraExitingRef.current = isExit

    tweenRailRef.current = gsap.to(state, {
      t: 1,
      duration,
      ease: 'power3.inOut',
      onUpdate: () => {
        const t = state.t
        railToWorld(
          startCam.s + dCamS * t,
          THREE.MathUtils.lerp(startCam.lat, endCam.lat, t),
          THREE.MathUtils.lerp(startY, endY, t),
          cam.position,
          wallMargin
        )
        // Allow lookAt slightly closer to walls so framing stays centered on paintings
        railToWorld(
          startLook.s + dLookS * t,
          THREE.MathUtils.lerp(startLook.lat, endLook.lat, t),
          THREE.MathUtils.lerp(startLookY, endLookY, t),
          lookAtRef.current,
          0.01
        )
        cameraSRef.current = wrapS(startCam.s + dCamS * t)
        cam.lookAt(lookAtRef.current)
      },
      onComplete: () => {
        clampPositionInsideLoop(cam.position.copy(targetPos), wallMargin)
        lookAtRef.current.copy(targetLook)
        cam.lookAt(lookAtRef.current)
        cameraSRef.current = wrapS(scrollSTargetRef.current)
        isTransitioningRef.current = false
        isCameraExitingRef.current = false
      },
    })
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    const startS = scrollSTargetRef.current
    const startBias = getWallBiasAtS(startS)
    smoothSRef.current = startS
    smoothWallBiasRef.current = startBias
    cameraUnwrappedSRef.current = startS
    const pose = getCorridorCameraPoseAtS(startS, startBias, aspect, 0)
    const cam = get().camera as THREE.PerspectiveCamera
    cam.fov = targetFov
    cam.updateProjectionMatrix()
    clampPositionInsideLoop(camera.position.copy(pose.position))
    lookAtRef.current.copy(pose.lookAt)
    camera.lookAt(lookAtRef.current)
    cameraSRef.current = wrapS(startS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const prevId = prevFocusedRef.current
    if (focusedBayId === prevId) return
    prevFocusedRef.current = focusedBayId

    tweenRailRef.current?.kill()
    tweenGlideRef.current?.kill()
    isCameraExitingRef.current = false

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
      clampPositionInsideLoop(targetPose.position, 0.72)

      // Keep unwrapped corridor target aligned cleanly to focused bay
      smoothSRef.current = scrollSTargetRef.current
      cameraUnwrappedSRef.current = scrollSTargetRef.current
      smoothSpeedRef.current = 0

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
            clampPositionInsideLoop(cam.position.copy(pose.position), 0.72)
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

      runRailTransition(targetPose.position, targetPose.lookAt, isMobile ? 0.85 : 1.0, false, 0.72)
    } else {
      const targetS = scrollSTargetRef.current
      const targetBias = getWallBiasAtS(targetS)
      const targetPose = getCorridorCameraPoseAtS(targetS, targetBias, aspect, 0)
      clampPositionInsideLoop(targetPose.position, WALL_SAFETY_MARGIN)
      smoothSRef.current = targetS
      smoothSpeedRef.current = 0
      smoothWallBiasRef.current = targetBias
      scrollVelocityRef.current = 0
      cameraUnwrappedSRef.current = targetS
      cameraSRef.current = wrapS(targetS)

      if (prefersReduced) {
        cam.position.copy(targetPose.position)
        lookAtRef.current.copy(targetPose.lookAt)
        cam.lookAt(lookAtRef.current)
        isTransitioningRef.current = false
        isCameraExitingRef.current = false
        return
      }

      runRailTransition(targetPose.position, targetPose.lookAt, isMobile ? 0.72 : 0.82, true, EXIT_WALL_MARGIN)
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
          clampPositionInsideLoop(cam.position, 0.72)
          lookAtRef.current.lerp(goal.lookAt, damp)
        }
      }
      cam.lookAt(lookAtRef.current)
      return
    }

    if (isTransitioningRef.current) {
      clampPositionInsideLoop(cam.position, EXIT_WALL_MARGIN)
      cam.lookAt(lookAtRef.current)
      return
    }

    // Integrate frame-rate-independent touch momentum directly in WebGL render loop
    // while keeping scroll lead strictly bounded relative to the camera.
    const vel = scrollVelocityRef.current
    if (vel !== 0) {
      const frameScale = dt * 60
      scrollSTargetRef.current = THREE.MathUtils.clamp(
        scrollSTargetRef.current + vel * frameScale,
        smoothSRef.current - MAX_SCROLL_LEAD,
        smoothSRef.current + MAX_SCROLL_LEAD
      )
      const nextVel = vel * Math.pow(0.90, frameScale)
      scrollVelocityRef.current = Math.abs(nextVel) < 0.008 ? 0 : nextVel
    }

    // Follow arc-length s smoothly along the loop rail with a hard speed cap
    const sDamp = 1 - Math.exp(-(isMobile ? 6.0 : 5.8) * dt)
    const rawStep = (scrollSTargetRef.current - smoothSRef.current) * sDamp
    const maxStep = MAX_SCROLL_SPEED * dt
    const appliedStep = THREE.MathUtils.clamp(rawStep, -maxStep, maxStep)
    smoothSRef.current += appliedStep
    cameraUnwrappedSRef.current = smoothSRef.current
    const wrapped = wrapS(smoothSRef.current)
    cameraSRef.current = wrapped

    // Track smoothed linear travel speed so fast scrolling glides dead-center down the room
    const instSpeed = dt > 0.0001 ? Math.abs(appliedStep / dt) : 0
    smoothSpeedRef.current = THREE.MathUtils.lerp(
      smoothSpeedRef.current,
      instSpeed,
      1 - Math.exp(-5.0 * dt)
    )
    const fastFactor = THREE.MathUtils.smoothstep(smoothSpeedRef.current, 2.2, 8.5)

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
    const biasDamp = 1 - Math.exp(-(isMobile ? 3.8 : 3.6) * dt)
    smoothWallBiasRef.current = THREE.MathUtils.lerp(
      smoothWallBiasRef.current,
      targetBias,
      biasDamp
    )

    // Ride DIRECTLY along the curved rail pose & center symmetrically at high scroll speed
    const pose = getCorridorCameraPoseAtS(wrapped, smoothWallBiasRef.current, aspect, fastFactor)

    if (isMobile) {
      targetPosScratch.current.copy(pose.position)
      targetLookScratch.current.copy(pose.lookAt)
    } else {
      fwdScratch.current.copy(pose.lookAt).sub(pose.position).normalize()
      rightScratch.current.copy(fwdScratch.current).cross(UP).normalize()
      const parallaxCalm = 1 - fastFactor * 0.72
      const px = smoothPointerRef.current.x * 0.14 * parallaxCalm
      const py = -smoothPointerRef.current.y * 0.05 * parallaxCalm
      targetPosScratch.current
        .copy(pose.position)
        .addScaledVector(rightScratch.current, px)
      targetPosScratch.current.y += py
      targetLookScratch.current
        .copy(pose.lookAt)
        .addScaledVector(rightScratch.current, px * 0.35)
      targetLookScratch.current.y += py * 0.35
    }

    // Global mathematical room containment guarantee: never leave the curved walls or floor/ceiling
    clampPositionInsideLoop(targetPosScratch.current, WALL_SAFETY_MARGIN)

    cam.position.copy(targetPosScratch.current)
    lookAtRef.current.copy(targetLookScratch.current)
    cam.lookAt(lookAtRef.current)
  })

  return null
}
