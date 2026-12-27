import { useRef, useState } from 'react'
import { FRAME_OPTIONS, getFrameOption } from '../../data/artworks'
import type { Artwork, FrameId, WallSide } from '../../data/artworks'
import { processUploadedImageFile } from '../../services/customStore'
import { LOOP_LENGTH } from '../../three/curveMath'

export interface ArtworkDraft {
  title: string
  artist: string
  artistCity: string
  year: number
  medium: string
  edition: string
  description: string
  mood: Artwork['mood']
  image: string
  spillColor: string
  secondaryColor: string
  floorColor: string
  basePrice: number
  defaultFrame: FrameId
  preferredWall: 'auto' | WallSide
}

interface AdminPageProps {
  visible: boolean
  artworks: Artwork[]
  hiddenIds: Set<string>
  bayCount: number
  onAddArtwork: (draft: ArtworkDraft) => void
  onUpdateArtwork: (id: string, draft: Partial<ArtworkDraft>) => void
  onDeleteArtwork: (id: string) => void
  onToggleHidden: (id: string) => void
  onMoveArtwork: (id: string, direction: -1 | 1) => void
  onResetDefaults: () => void
  onViewIn3D: (artwork: Artwork) => void
  onClose: () => void
}

const DEFAULT_DRAFT: ArtworkDraft = {
  title: '',
  artist: '',
  artistCity: '',
  year: new Date().getFullYear(),
  medium: 'Giclée on archival cotton rag',
  edition: 'Open studio edition',
  description: '',
  mood: 'warm',
  image: '',
  spillColor: '#e2b96f',
  secondaryColor: '#b56e54',
  floorColor: '#dfbe82',
  basePrice: 88,
  defaultFrame: 'oak',
  preferredWall: 'auto',
}

export function AdminPage({
  visible,
  artworks,
  hiddenIds,
  bayCount,
  onAddArtwork,
  onUpdateArtwork,
  onDeleteArtwork,
  onToggleHidden,
  onMoveArtwork,
  onResetDefaults,
  onViewIn3D,
  onClose,
}: AdminPageProps) {
  const [draft, setDraft] = useState<ArtworkDraft>(DEFAULT_DRAFT)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload')
  const [urlInput, setUrlInput] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [formError, setFormError] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [listTab, setListTab] = useState<'all' | 'custom' | 'builtin' | 'hidden'>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!visible) return null

  const customCount = artworks.filter((a) => a.isCustom).length
  const hiddenCount = hiddenIds.size
  const selectedFrameObj = getFrameOption(draft.defaultFrame)
  const isFrameless = selectedFrameObj.id === 'none'

  const filteredList = artworks.filter((a) => {
    if (listTab === 'custom') return Boolean(a.isCustom)
    if (listTab === 'builtin') return !a.isCustom
    if (listTab === 'hidden') return hiddenIds.has(a.id)
    return true
  })

  const notify = (msg: string) => {
    setStatusNote(msg)
    window.setTimeout(() => setStatusNote((prev) => (prev === msg ? '' : prev)), 3200)
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a PNG, JPG, or WEBP image file.')
      return
    }
    setFormError('')
    setUploading(true)
    try {
      const { dataUrl, palette } = await processUploadedImageFile(file)
      setDraft((prev) => ({
        ...prev,
        image: dataUrl,
        spillColor: palette.spillColor,
        secondaryColor: palette.secondaryColor,
        floorColor: palette.floorColor,
        title: prev.title || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      }))
      notify('Image loaded & wall color halo auto-matched.')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process image.')
    } finally {
      setUploading(false)
    }
  }

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim()
    if (!trimmed) return
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/') && !trimmed.startsWith('data:image/')) {
      setFormError('Enter a valid http(s) image URL or relative /path.')
      return
    }
    setFormError('')
    setDraft((prev) => ({ ...prev, image: trimmed }))
    notify('Image URL attached to preview.')
  }

  const startEdit = (art: Artwork) => {
    setEditingId(art.id)
    setFormError('')
    setDraft({
      title: art.title,
      artist: art.artist,
      artistCity: art.artistCity,
      year: art.year,
      medium: art.medium,
      edition: art.edition,
      description: art.description,
      mood: art.mood,
      image: art.image,
      spillColor: art.spillColor,
      secondaryColor: art.secondaryColor,
      floorColor: art.floorColor,
      basePrice: art.basePrice,
      defaultFrame: art.defaultFrame ?? 'oak',
      preferredWall: art.preferredWall ?? 'auto',
    })
    setUrlInput(art.image.startsWith('data:') ? '' : art.image)
    setImageMode(art.image.startsWith('data:') ? 'upload' : 'url')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setDraft(DEFAULT_DRAFT)
    setUrlInput('')
    setFormError('')
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.image) {
      setFormError('Upload an image or provide an image URL before hanging it.')
      return
    }
    if (!draft.title.trim() || !draft.artist.trim()) {
      setFormError('Title and artist name are required.')
      return
    }
    setFormError('')

    const cleanDraft: ArtworkDraft = {
      ...draft,
      title: draft.title.trim(),
      artist: draft.artist.trim(),
      artistCity: draft.artistCity.trim() || 'Studio',
      description:
        draft.description.trim() ||
        'Original work hung live in the Bloxx exhibition circuit.',
      basePrice: Math.max(10, Number(draft.basePrice) || 88),
      year: Number(draft.year) || new Date().getFullYear(),
    }

    if (editingId) {
      onUpdateArtwork(editingId, cleanDraft)
      notify(`Saved changes to “${cleanDraft.title}”.`)
      setEditingId(null)
      setDraft(DEFAULT_DRAFT)
      setUrlInput('')
    } else {
      onAddArtwork(cleanDraft)
      notify(`Hung “${cleanDraft.title}” live in the 3D gallery.`)
      setDraft(DEFAULT_DRAFT)
      setUrlInput('')
    }
  }

  return (
    <div
      role="region"
      aria-label="Gallery Admin Control"
      className="fixed inset-0 z-30 overflow-y-auto gallery-scroll bg-[#f4f2ee] px-5 pb-24 pt-24 sm:px-9 md:px-12"
    >
      <div className="mx-auto max-w-[1340px]">
        {/* Header */}
        <div className="flex flex-col gap-5 border-b border-[#1f1e1b]/14 pb-7 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/brand/logo.png"
                alt="Bloxx logo"
                className="h-6 w-6 object-contain"
              />
              <p className="gallery-label text-[#5d5851]">Curator Studio · Admin Control</p>
            </div>
            <h1 className="mt-2 font-display text-[40px] uppercase leading-[0.95] tracking-[0.02em] text-[#1f1e1b] sm:text-[52px]">
              Exhibition Manager
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            {statusNote && (
              <span
                role="status"
                className="border border-[#1f1e1b]/20 bg-[#fbfaf8] px-3.5 py-2 text-[11px] text-[#1f1e1b]"
              >
                {statusNote}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="gallery-label gallery-underline cursor-pointer text-[#1f1e1b]"
            >
              Return to 3D loop
            </button>
          </div>
        </div>

        {/* Summary Stats Strip */}
        <div className="grid grid-cols-2 gap-6 border-b border-[#1f1e1b]/12 py-6 sm:grid-cols-4">
          <div>
            <p className="gallery-label text-[#6d6861]">Works in catalog</p>
            <p className="mt-2 font-display text-[32px] leading-none text-[#1f1e1b] tabular-nums">
              {artworks.length}
            </p>
          </div>
          <div>
            <p className="gallery-label text-[#6d6861]">Custom uploads</p>
            <p className="mt-2 font-display text-[32px] leading-none text-[#1f1e1b] tabular-nums">
              {customCount}
            </p>
          </div>
          <div>
            <p className="gallery-label text-[#6d6861]">Hidden works</p>
            <p className="mt-2 font-display text-[32px] leading-none text-[#1f1e1b] tabular-nums">
              {hiddenCount}
            </p>
          </div>
          <div>
            <p className="gallery-label text-[#6d6861]">Loop circuit</p>
            <p className="mt-2 font-display text-[32px] leading-none text-[#1f1e1b] tabular-nums">
              {Math.round(LOOP_LENGTH)} m · {bayCount} bays
            </p>
          </div>
        </div>

        {/* Two-column studio layout: Form left, Exhibition Control list right */}
        <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* LEFT: Add / Edit Artwork Form */}
          <section className="lg:col-span-5" aria-label={editingId ? 'Edit artwork' : 'Add artwork'}>
            <div className="flex items-center justify-between pb-4">
              <h2 className="font-display text-[26px] uppercase tracking-[0.02em] text-[#1f1e1b]">
                {editingId ? 'Edit Work Details' : 'Add New Painting'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="gallery-label gallery-underline cursor-pointer text-[#6d6861] hover:text-[#1f1e1b]"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 border-t border-[#1f1e1b]/14 pt-6">
              {/* Live Framed Preview + Wall Spill Halo */}
              <div className="relative flex min-h-[260px] items-center justify-center overflow-hidden border border-[#1f1e1b]/12 bg-[#f8f7f4] p-7">
                <div
                  className="pointer-events-none absolute inset-4 rounded-full opacity-55 blur-2xl transition-colors duration-300"
                  style={{
                    background: `radial-gradient(circle, ${draft.spillColor} 0%, ${draft.secondaryColor}55 55%, transparent 78%)`,
                  }}
                />
                {draft.image ? (
                  <div className="relative flex flex-col items-center">
                    <div
                      className="h-[190px] w-[152px] overflow-hidden shadow-[0_14px_28px_rgba(31,30,27,0.2)] transition-all duration-200"
                      style={{
                        padding: isFrameless ? '0px' : '7px',
                        backgroundColor: isFrameless ? 'transparent' : selectedFrameObj.swatchHex,
                        outline: selectedFrameObj.ringHex
                          ? `1px solid ${selectedFrameObj.ringHex}`
                          : undefined,
                      }}
                    >
                      <img
                        src={draft.image}
                        alt={draft.title || 'Preview'}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="mt-2.5 font-display text-[13px] uppercase text-[#1f1e1b]">
                      {draft.title || 'Untitled work'}
                    </span>
                    <span className="text-[9px] uppercase tracking-[0.14em] text-[#5d5851]">
                      {draft.artist || 'Artist name'}
                    </span>
                  </div>
                ) : (
                  <div className="relative text-center">
                    <p className="font-display text-[20px] uppercase text-[#3d3a35]/80">
                      Live wall preview
                    </p>
                    <p className="mt-1.5 text-[12px] text-[#6d6861]">
                      Upload an artwork below to preview frame & wall color spill.
                    </p>
                  </div>
                )}
              </div>

              {/* Image Source Tabs: Upload File vs Paste URL */}
              <div>
                <div className="mb-3 flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => setImageMode('upload')}
                    className={`gallery-label gallery-underline cursor-pointer ${
                      imageMode === 'upload'
                        ? 'text-[#1f1e1b]'
                        : 'gallery-underline-inactive text-[#6d6861]'
                    }`}
                  >
                    Upload file
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageMode('url')}
                    className={`gallery-label gallery-underline cursor-pointer ${
                      imageMode === 'url'
                        ? 'text-[#1f1e1b]'
                        : 'gallery-underline-inactive text-[#6d6861]'
                    }`}
                  >
                    Image URL
                  </button>
                </div>

                {imageMode === 'upload' ? (
                  <div
                    key="mode-upload"
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOver(true)
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragOver(false)
                      void handleFile(e.dataTransfer.files[0])
                    }}
                    className={`flex flex-col items-center justify-center border border-dashed px-5 py-6 text-center transition-colors ${
                      dragOver
                        ? 'border-[#1f1e1b] bg-[#fbfaf8]'
                        : 'border-[#1f1e1b]/30 bg-[#fbfaf8]/60'
                    }`}
                  >
                    <input
                      key="admin-file-input"
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      aria-label="Upload painting image"
                      data-testid="admin-file-input"
                      onChange={(e) => void handleFile(e.target.files?.[0])}
                      className="hidden"
                    />
                    <p className="text-[12.5px] text-[#3d3a35]">
                      {uploading ? 'Processing image & extracting palette…' : 'Drag & drop PNG, JPG, or WEBP here'}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="gallery-label gallery-underline mt-3 cursor-pointer text-[#1f1e1b]"
                    >
                      Choose image file
                    </button>
                  </div>
                ) : (
                  <div key="mode-url" className="flex gap-2">
                    <input
                      key="admin-url-input"
                      type="text"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/painting.jpg"
                      className="min-w-0 flex-1 border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] text-[#1f1e1b] outline-none placeholder:text-[#9c968d] focus:border-[#1f1e1b]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyUrl}
                      className="cursor-pointer border border-[#1f1e1b]/60 px-4 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#1f1e1b] hover:bg-[#1f1e1b] hover:text-[#fbfaf8]"
                    >
                      Attach
                    </button>
                  </div>
                )}
              </div>

              {/* Metadata Inputs */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Title *</span>
                  <input
                    type="text"
                    required
                    data-testid="admin-title-input"
                    value={draft.title}
                    onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Sunlit Mango"
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13.5px] text-[#1f1e1b] outline-none focus:border-[#1f1e1b]"
                  />
                </label>
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Artist *</span>
                  <input
                    type="text"
                    required
                    data-testid="admin-artist-input"
                    value={draft.artist}
                    onChange={(e) => setDraft((p) => ({ ...p, artist: e.target.value }))}
                    placeholder="Elena Vance"
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13.5px] text-[#1f1e1b] outline-none focus:border-[#1f1e1b]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">City</span>
                  <input
                    type="text"
                    value={draft.artistCity}
                    onChange={(e) => setDraft((p) => ({ ...p, artistCity: e.target.value }))}
                    placeholder="Lisbon"
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] outline-none focus:border-[#1f1e1b]"
                  />
                </label>
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Year</span>
                  <input
                    type="number"
                    min="1500"
                    max="2100"
                    value={draft.year}
                    onChange={(e) => setDraft((p) => ({ ...p, year: Number(e.target.value) }))}
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] tabular-nums outline-none focus:border-[#1f1e1b]"
                  />
                </label>
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Base $ (40×50)</span>
                  <input
                    type="number"
                    min="10"
                    max="9999"
                    value={draft.basePrice}
                    onChange={(e) => setDraft((p) => ({ ...p, basePrice: Number(e.target.value) }))}
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] tabular-nums outline-none focus:border-[#1f1e1b]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="gallery-label text-[#5d5851]">Description</span>
                <textarea
                  rows={2}
                  data-testid="admin-desc-input"
                  value={draft.description}
                  onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Short poetic note displayed beside the painting on the wall."
                  className="mt-1.5 w-full resize-none border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] leading-[1.5] outline-none focus:border-[#1f1e1b]"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Medium</span>
                  <input
                    type="text"
                    value={draft.medium}
                    onChange={(e) => setDraft((p) => ({ ...p, medium: e.target.value }))}
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] outline-none focus:border-[#1f1e1b]"
                  />
                </label>
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Edition</span>
                  <input
                    type="text"
                    value={draft.edition}
                    onChange={(e) => setDraft((p) => ({ ...p, edition: e.target.value }))}
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[13px] outline-none focus:border-[#1f1e1b]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Palette mood</span>
                  <select
                    value={draft.mood}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, mood: e.target.value as Artwork['mood'] }))
                    }
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[12px] uppercase tracking-[0.1em] outline-none focus:border-[#1f1e1b]"
                  >
                    <option value="warm">Warm</option>
                    <option value="cool">Cool</option>
                    <option value="botanical">Botanical</option>
                    <option value="blush">Blush</option>
                  </select>
                </label>
                <label className="block">
                  <span className="gallery-label text-[#5d5851]">Preferred wall</span>
                  <select
                    value={draft.preferredWall}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        preferredWall: e.target.value as 'auto' | WallSide,
                      }))
                    }
                    className="mt-1.5 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[12px] uppercase tracking-[0.1em] outline-none focus:border-[#1f1e1b]"
                  >
                    <option value="auto">Auto balance</option>
                    <option value="right">Outer sweeping wall</option>
                    <option value="left">Inner courtyard wall</option>
                  </select>
                </label>
              </div>

              {/* Default Frame Swatches */}
              <div className="flex items-center justify-between border-t border-[#1f1e1b]/12 pt-4">
                <span className="gallery-label text-[#5d5851]">Default frame</span>
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-[#1f1e1b]">
                    {selectedFrameObj.name}
                  </span>
                  {FRAME_OPTIONS.map((frame) => {
                    const active = draft.defaultFrame === frame.id
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, defaultFrame: frame.id }))}
                        aria-label={`Default ${frame.name} frame`}
                        className={`relative flex h-5 w-5 cursor-pointer items-center justify-center rounded-full ${
                          active ? 'ring-1 ring-[#1f1e1b] ring-offset-2 ring-offset-[#f4f2ee]' : ''
                        }`}
                      >
                        {frame.id === 'none' ? (
                          <span className="relative block h-4 w-4 rounded-full border border-[#6c6861]/60">
                            <span className="absolute left-1/2 top-1/2 block h-[1px] w-[18px] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-[#6c6861]/80" />
                          </span>
                        ) : (
                          <span
                            className="block h-4 w-4 rounded-full"
                            style={{
                              backgroundColor: frame.swatchHex,
                              boxShadow: frame.ringHex ? `inset 0 0 0 1px ${frame.ringHex}` : undefined,
                            }}
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Wall & Floor Spill Colors */}
              <div className="grid grid-cols-3 gap-4 border-t border-[#1f1e1b]/12 pt-4">
                <label className="flex flex-col gap-1.5">
                  <span className="gallery-label text-[#5d5851]">Wall halo</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.spillColor}
                      onChange={(e) => setDraft((p) => ({ ...p, spillColor: e.target.value }))}
                      className="h-7 w-9 cursor-pointer border border-[#1f1e1b]/20 bg-transparent p-0"
                    />
                    <span className="text-[10.5px] uppercase text-[#5d5851] tabular-nums">
                      {draft.spillColor}
                    </span>
                  </div>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="gallery-label text-[#5d5851]">Secondary</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.secondaryColor}
                      onChange={(e) => setDraft((p) => ({ ...p, secondaryColor: e.target.value }))}
                      className="h-7 w-9 cursor-pointer border border-[#1f1e1b]/20 bg-transparent p-0"
                    />
                    <span className="text-[10.5px] uppercase text-[#5d5851] tabular-nums">
                      {draft.secondaryColor}
                    </span>
                  </div>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="gallery-label text-[#5d5851]">Floor tint</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.floorColor}
                      onChange={(e) => setDraft((p) => ({ ...p, floorColor: e.target.value }))}
                      className="h-7 w-9 cursor-pointer border border-[#1f1e1b]/20 bg-transparent p-0"
                    />
                    <span className="text-[10.5px] uppercase text-[#5d5851] tabular-nums">
                      {draft.floorColor}
                    </span>
                  </div>
                </label>
              </div>

              {formError && (
                <p role="alert" className="text-[12px] text-[#9b2c2c]">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                data-testid="admin-submit-btn"
                className="h-[52px] w-full cursor-pointer border border-[#1f1e1b] bg-[#1f1e1b] text-[#fbfaf8] transition-opacity hover:opacity-90"
              >
                <span className="gallery-label">
                  {editingId ? 'Save artwork changes' : 'Hang painting in gallery'}
                </span>
              </button>
            </form>
          </section>

          {/* RIGHT: Manage Existing Exhibition List */}
          <section className="lg:col-span-7" aria-label="Manage exhibition works">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
              <div className="flex flex-wrap items-center gap-5">
                {(['all', 'custom', 'builtin', 'hidden'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setListTab(tab)}
                    className={`gallery-label gallery-underline cursor-pointer ${
                      listTab === tab
                        ? 'text-[#1f1e1b]'
                        : 'gallery-underline-inactive text-[#6d6861] hover:text-[#1f1e1b]'
                    }`}
                  >
                    {tab === 'builtin' ? 'Built-in' : tab}
                  </button>
                ))}
              </div>

              <div>
                {confirmReset ? (
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[#5d5851]">Reset all edits?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetDefaults()
                        setConfirmReset(false)
                        cancelEdit()
                        notify('Exhibition reset to default 12 paintings.')
                      }}
                      className="gallery-label cursor-pointer border-b border-[#9b2c2c] text-[#9b2c2c]"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="gallery-label cursor-pointer text-[#6d6861]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="gallery-label cursor-pointer text-[#6d6861] hover:text-[#9b2c2c]"
                  >
                    Reset defaults
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-[#1f1e1b]/12 border-t border-[#1f1e1b]/14">
              {filteredList.map((art) => {
                const isHidden = hiddenIds.has(art.id)
                const frame = getFrameOption(art.defaultFrame ?? 'oak')
                const globalIndex = artworks.findIndex((x) => x.id === art.id)

                return (
                  <div
                    key={art.id}
                    className={`flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between ${
                      isHidden ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      {/* Thumbnail with live frame & color dot */}
                      <div
                        className="h-[68px] w-[54px] shrink-0 overflow-hidden shadow-[0_6px_14px_rgba(31,30,27,0.14)]"
                        style={{
                          padding: frame.id === 'none' ? '0px' : '4px',
                          backgroundColor: frame.id === 'none' ? 'transparent' : frame.swatchHex,
                        }}
                      >
                        <img
                          src={art.image}
                          alt={art.title}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-display text-[20px] uppercase leading-tight text-[#1f1e1b]">
                            {art.title}
                          </h3>
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border border-[#1f1e1b]/15"
                            style={{ backgroundColor: art.spillColor }}
                            title={`Wall spill ${art.spillColor}`}
                          />
                          {art.isCustom && (
                            <span className="border border-[#1f1e1b]/35 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.12em] text-[#1f1e1b]">
                              Custom
                            </span>
                          )}
                          {isHidden && (
                            <span className="border border-[#9b2c2c]/40 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.12em] text-[#9b2c2c]">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[10.5px] uppercase tracking-[0.12em] text-[#6d6861]">
                          {art.artist} · {art.year} · ${art.basePrice}+
                        </p>
                      </div>
                    </div>

                    {/* Row Controls */}
                    <div className="flex flex-wrap items-center gap-3.5 sm:shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onMoveArtwork(art.id, -1)}
                          disabled={globalIndex <= 0}
                          aria-label={`Move ${art.title} earlier`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center border border-[#1f1e1b]/20 text-[11px] text-[#1f1e1b] hover:border-[#1f1e1b] disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveArtwork(art.id, 1)}
                          disabled={globalIndex >= artworks.length - 1}
                          aria-label={`Move ${art.title} later`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center border border-[#1f1e1b]/20 text-[11px] text-[#1f1e1b] hover:border-[#1f1e1b] disabled:opacity-30"
                        >
                          ↓
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onViewIn3D(art)}
                        disabled={isHidden}
                        aria-label={`View ${art.title} in 3D`}
                        className="gallery-label gallery-underline cursor-pointer text-[#1f1e1b] disabled:cursor-default disabled:opacity-35"
                      >
                        3D
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(art)}
                        className="gallery-label cursor-pointer text-[#5d5851] hover:text-[#1f1e1b]"
                      >
                        Edit
                      </button>

                      {art.isCustom ? (
                        confirmDeleteId === art.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteArtwork(art.id)
                                setConfirmDeleteId(null)
                                if (editingId === art.id) cancelEdit()
                                notify(`Removed “${art.title}”.`)
                              }}
                              className="gallery-label cursor-pointer border-b border-[#9b2c2c] text-[#9b2c2c]"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="gallery-label cursor-pointer text-[#6d6861]"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(art.id)}
                            className="gallery-label cursor-pointer text-[#7a3535] hover:text-[#9b2c2c]"
                          >
                            Remove
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleHidden(art.id)}
                          className="gallery-label cursor-pointer text-[#5d5851] hover:text-[#1f1e1b]"
                        >
                          {isHidden ? 'Restore' : 'Hide'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}

              {filteredList.length === 0 && (
                <p className="py-14 text-center text-[13px] text-[#6d6861]">
                  No paintings in this view yet.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
