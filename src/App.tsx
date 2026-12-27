import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { ARTWORKS } from './data/artworks'
import type { Artwork, FrameId, SizeId } from './data/artworks'
import { GalleryScene } from './gallery/GalleryScene'
import { CameraRig } from './gallery/CameraRig'
import { TopNav } from './components/TopNav'
import type { NavSection } from './components/TopNav'
import { CorridorHUD } from './components/CorridorHUD'
import { DetailPanel } from './components/DetailPanel'
import { BagDrawer } from './components/BagDrawer'
import type { BagItem } from './components/BagDrawer'
import { ListView } from './components/ListView'
import { InfoOverlays } from './components/InfoOverlays'
import { LoadingOverlay } from './components/LoadingOverlay'

const STORAGE_KEY = 'rind-gallery-bag-v1'

function loadSavedBag(): BagItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D Gallery error:', error, info)
  }

  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('gallery')
  const [scrollTarget, setScrollTarget] = useState<number>(0)
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const [focusedArtworkId, setFocusedArtworkId] = useState<string | null>(null)
  const [bagOpen, setBagOpen] = useState(false)
  const [bagItems, setBagItems] = useState<BagItem[]>(loadSavedBag)
  const [quantity, setQuantity] = useState<number>(1)
  const [addedFeedback, setAddedFeedback] = useState(false)
  const [webglLost, setWebglLost] = useState(false)

  // Live customization state per artwork (persisted as you walk around the gallery!)
  const [artworkSizes, setArtworkSizes] = useState<Record<string, SizeId>>(() =>
    Object.fromEntries(ARTWORKS.map((a) => [a.id, 'md' as SizeId]))
  )
  const [artworkFrames, setArtworkFrames] = useState<Record<string, FrameId>>(() =>
    Object.fromEntries(ARTWORKS.map((a) => [a.id, 'oak' as FrameId]))
  )

  // Preload painting textures with progress tracking
  const [textures, setTextures] = useState<Record<string, THREE.Texture>>({})
  const [loadProgress, setLoadProgress] = useState(0)
  const [sceneReady, setSceneReady] = useState(false)

  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const dragStartRef = useRef<{ y: number; scroll: number } | null>(null)
  const isDraggingRef = useRef(false)
  const addedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const loader = new THREE.TextureLoader()
    const loaded: Record<string, THREE.Texture> = {}
    let completed = 0

    const finishOne = () => {
      completed += 1
      if (cancelled) return
      setLoadProgress(completed / ARTWORKS.length)
      if (completed === ARTWORKS.length) {
        setTextures({ ...loaded })
        window.setTimeout(() => {
          if (!cancelled) setSceneReady(true)
        }, 280)
      }
    }

    ARTWORKS.forEach((art) => {
      loader.load(
        art.image,
        (tex) => {
          if (cancelled) {
            tex.dispose()
            return
          }
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 8
          tex.needsUpdate = true
          loaded[art.id] = tex
          finishOne()
        },
        undefined,
        () => {
          finishOne()
        }
      )
    })

    // Safety release so gallery opens even if an asset lags
    const safety = window.setTimeout(() => {
      if (!cancelled) setSceneReady(true)
    }, 3500)

    return () => {
      cancelled = true
      window.clearTimeout(safety)
      Object.values(loaded).forEach((t) => t.dispose())
    }
  }, [])

  // Persist bag locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bagItems))
    } catch {
      // ignore storage quota errors
    }
  }, [bagItems])

  const activeArtwork = ARTWORKS[activeIndex] ?? ARTWORKS[0]
  const focusedArtwork = useMemo(
    () => (focusedArtworkId ? ARTWORKS.find((a) => a.id === focusedArtworkId) ?? null : null),
    [focusedArtworkId]
  )

  const bagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems]
  )

  // Handle wheel scrolling through the 3D gallery corridor
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (activeSection !== 'gallery' || bagOpen || focusedArtworkId) return
      e.preventDefault()
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      const step = delta * 0.00185
      setScrollTarget((prev) => {
        const next = Math.max(0, Math.min(ARTWORKS.length - 1, prev + step))
        return next
      })
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => window.removeEventListener('wheel', onWheel)
  }, [activeSection, bagOpen, focusedArtworkId])

  // Keyboard navigation (arrows, escape, enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (bagOpen) {
          setBagOpen(false)
        } else if (focusedArtworkId) {
          setFocusedArtworkId(null)
        } else if (activeSection !== 'gallery') {
          setActiveSection('gallery')
        }
        return
      }
      if (bagOpen || activeSection !== 'gallery') return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        const nextIdx = Math.min(ARTWORKS.length - 1, activeIndex + 1)
        setActiveIndex(nextIdx)
        setScrollTarget(nextIdx)
        if (focusedArtworkId) {
          setFocusedArtworkId(ARTWORKS[nextIdx].id)
          setQuantity(1)
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        const prevIdx = Math.max(0, activeIndex - 1)
        setActiveIndex(prevIdx)
        setScrollTarget(prevIdx)
        if (focusedArtworkId) {
          setFocusedArtworkId(ARTWORKS[prevIdx].id)
          setQuantity(1)
        }
      } else if (e.key === 'Enter' && !focusedArtworkId) {
        setFocusedArtworkId(ARTWORKS[activeIndex].id)
        setQuantity(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeSection, activeIndex, bagOpen, focusedArtworkId])

  // Keep activeIndex synced cleanly with smooth camera corridor progress
  const handleProgressChange = useCallback(
    (smoothIdx: number) => {
      if (focusedArtworkId) return
      const rounded = Math.max(0, Math.min(ARTWORKS.length - 1, Math.round(smoothIdx)))
      setActiveIndex((prev) => (prev === rounded ? prev : rounded))
    },
    [focusedArtworkId]
  )

  const handleSelectArtwork = useCallback((artwork: Artwork) => {
    setActiveSection('gallery')
    setActiveIndex(artwork.order)
    setScrollTarget(artwork.order)
    setFocusedArtworkId(artwork.id)
    setQuantity(1)
    setAddedFeedback(false)
  }, [])

  const handleStep = useCallback(
    (delta: number) => {
      const targetIdx = Math.max(0, Math.min(ARTWORKS.length - 1, activeIndex + delta))
      setActiveIndex(targetIdx)
      setScrollTarget(targetIdx)
      if (focusedArtworkId) {
        setFocusedArtworkId(ARTWORKS[targetIdx].id)
        setQuantity(1)
        setAddedFeedback(false)
      }
    },
    [activeIndex, focusedArtworkId]
  )

  const handleSelectSize = useCallback(
    (sizeId: SizeId) => {
      if (!focusedArtwork) return
      setArtworkSizes((prev) => ({ ...prev, [focusedArtwork.id]: sizeId }))
    },
    [focusedArtwork]
  )

  const handleSelectFrame = useCallback(
    (frameId: FrameId) => {
      if (!focusedArtwork) return
      setArtworkFrames((prev) => ({ ...prev, [focusedArtwork.id]: frameId }))
    },
    [focusedArtwork]
  )

  const handleAddToBag = useCallback(() => {
    if (!focusedArtwork) return
    const sizeId = artworkSizes[focusedArtwork.id] ?? 'md'
    const frameId = artworkFrames[focusedArtwork.id] ?? 'oak'
    const key = `${focusedArtwork.id}:${sizeId}:${frameId}`

    setBagItems((prev) => {
      const existing = prev.find((item) => item.key === key)
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + quantity } : item
        )
      }
      return [...prev, { key, artworkId: focusedArtwork.id, sizeId, frameId, quantity }]
    })

    setAddedFeedback(true)
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current)
    addedTimerRef.current = window.setTimeout(() => {
      setAddedFeedback(false)
      setBagOpen(true)
    }, 320)
  }, [focusedArtwork, artworkSizes, artworkFrames, quantity])

  const handleUpdateBagQty = useCallback((key: string, delta: number) => {
    setBagItems((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    )
  }, [])

  const handleClearBag = useCallback(() => {
    setBagItems([])
  }, [])

  const handleTouchStart = (e: React.TouchEvent) => {
    if (activeSection !== 'gallery' || bagOpen || focusedArtworkId) return
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || activeSection !== 'gallery' || bagOpen || focusedArtworkId) return
    const dx = touchStartRef.current.x - e.touches[0].clientX
    const dy = touchStartRef.current.y - e.touches[0].clientY
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    const step = (dy + dx * 0.85) * 0.0045
    setScrollTarget((prev) => Math.max(0, Math.min(ARTWORKS.length - 1, prev + step)))
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || activeSection !== 'gallery' || bagOpen || focusedArtworkId) return
    dragStartRef.current = { y: e.clientX, scroll: scrollTarget }
    isDraggingRef.current = false
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current || e.buttons !== 1) return
    const dx = dragStartRef.current.y - e.clientX
    if (Math.abs(dx) > 6) isDraggingRef.current = true
    if (isDraggingRef.current) {
      setScrollTarget(
        Math.max(0, Math.min(ARTWORKS.length - 1, dragStartRef.current.scroll + dx * 0.0042))
      )
    }
  }

  const handlePointerUp = () => {
    dragStartRef.current = null
    window.setTimeout(() => {
      isDraggingRef.current = false
    }, 50)
  }

  const handleBackgroundClick = useCallback(() => {
    if (isDraggingRef.current) return
    if (focusedArtworkId) {
      setFocusedArtworkId(null)
    }
  }, [focusedArtworkId])

  const handleNavSelect = (section: NavSection) => {
    setActiveSection(section)
    if (section !== 'gallery') {
      setFocusedArtworkId(null)
    }
  }

  const handleHome = () => {
    setActiveSection('gallery')
    setFocusedArtworkId(null)
    setActiveIndex(0)
    setScrollTarget(0)
    setBagOpen(false)
  }

  const fallbackView = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#f4f2ee] px-6 text-center">
      <h1 className="font-display text-[36px] uppercase text-[#1f1e1b]">RIND Gallery</h1>
      <p className="mt-3 max-w-md text-[14px] text-[#5d5851]">
        Interactive 3D rendering is unavailable on this device. Browse the full exhibition in the catalog list below.
      </p>
      <button
        type="button"
        onClick={() => setActiveSection('list')}
        className="mt-6 h-[46px] cursor-pointer border border-[#1f1e1b]/70 px-7 text-[#1f1e1b]"
      >
        <span className="gallery-label">Open Exhibition List</span>
      </button>
    </div>
  )

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#f4f2ee] select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Loading Curtain */}
      <LoadingOverlay ready={sceneReady} progress={loadProgress} />

      {/* 3D Curved Gallery Canvas */}
      <SceneErrorBoundary fallback={fallbackView}>
        {webglLost ? (
          fallbackView
        ) : (
          <div className="h-full w-full">
            <Canvas
              shadows={{ type: THREE.PCFShadowMap }}
              dpr={[1, 2]}
              camera={{ fov: 44, near: 0.1, far: 80, position: [0, 1.62, 4] }}
              gl={{
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.04,
                powerPreference: 'high-performance',
              }}
              onCreated={({ gl }) => {
                gl.domElement.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault()
                  setWebglLost(true)
                })
              }}
            >
              <CameraRig
                scrollTarget={scrollTarget}
                focusedArtworkId={focusedArtworkId}
                artworkSizes={artworkSizes}
                isModalOpen={bagOpen || activeSection !== 'gallery'}
                onProgressChange={handleProgressChange}
              />
              <GalleryScene
                activeIndex={activeIndex}
                focusedArtworkId={focusedArtworkId}
                artworkSizes={artworkSizes}
                artworkFrames={artworkFrames}
                textures={textures}
                onSelectArtwork={(art) => {
                  if (!isDraggingRef.current) handleSelectArtwork(art)
                }}
                onBackgroundClick={handleBackgroundClick}
              />
            </Canvas>
          </div>
        )}
      </SceneErrorBoundary>

      {/* Fixed Minimal Editorial Header */}
      <TopNav
        activeSection={activeSection}
        bagCount={bagCount}
        isDetailOpen={focusedArtworkId !== null}
        onSelectSection={handleNavSelect}
        onOpenBag={() => setBagOpen(true)}
        onHome={handleHome}
      />

      {/* Corridor Bottom Artwork HUD & Walk Controls */}
      <CorridorHUD
        artwork={activeArtwork}
        activeIndex={activeIndex}
        totalCount={ARTWORKS.length}
        visible={activeSection === 'gallery' && !focusedArtworkId}
        onPrev={() => handleStep(-1)}
        onNext={() => handleStep(1)}
        onLookCloser={() => handleSelectArtwork(activeArtwork)}
      />

      {/* Frameless Live Customization Detail Panel */}
      {focusedArtwork && (
        <DetailPanel
          artwork={focusedArtwork}
          visible={activeSection === 'gallery' && focusedArtworkId !== null}
          activeIndex={activeIndex}
          totalCount={ARTWORKS.length}
          selectedSize={artworkSizes[focusedArtwork.id] ?? 'md'}
          selectedFrame={artworkFrames[focusedArtwork.id] ?? 'oak'}
          quantity={quantity}
          addedFeedback={addedFeedback}
          onSelectSize={handleSelectSize}
          onSelectFrame={handleSelectFrame}
          onChangeQuantity={setQuantity}
          onAddToBag={handleAddToBag}
          onPrev={() => handleStep(-1)}
          onNext={() => handleStep(1)}
          onBack={() => setFocusedArtworkId(null)}
        />
      )}

      {/* Exhibition Catalog List View */}
      <ListView
        visible={activeSection === 'list'}
        artworkFrames={artworkFrames}
        onSelectArtwork={handleSelectArtwork}
        onClose={() => setActiveSection('gallery')}
      />

      {/* Artists, Framing, Journal & Visit Overlays */}
      <InfoOverlays
        section={activeSection}
        onSelectArtwork={handleSelectArtwork}
        onClose={() => setActiveSection('gallery')}
      />

      {/* Slide-Over Your Bag Drawer */}
      <BagDrawer
        open={bagOpen}
        items={bagItems}
        onClose={() => setBagOpen(false)}
        onUpdateQty={handleUpdateBagQty}
        onClearBag={handleClearBag}
        onJumpToArtwork={(id) => {
          const found = ARTWORKS.find((a) => a.id === id)
          if (found) handleSelectArtwork(found)
        }}
      />

      {/* Subtle keyframes for active title fade */}
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  )
}
