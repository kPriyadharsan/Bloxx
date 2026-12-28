import { useMemo, useState } from 'react'
import { getFrameOption } from '../../data/artworks'
import type { Artwork, FrameId } from '../../data/artworks'

interface ListViewProps {
  visible: boolean
  artworks: Artwork[]
  artworkFrames: Record<string, FrameId>
  onSelectArtwork: (artwork: Artwork) => void
  onOpenAdmin: () => void
  onClose: () => void
}

type MoodFilter = 'all' | Artwork['mood']

export function ListView({
  visible,
  artworks,
  artworkFrames,
  onSelectArtwork,
  onOpenAdmin,
  onClose,
}: ListViewProps) {
  const [mood, setMood] = useState<MoodFilter>('all')
  const [artistFilter, setArtistFilter] = useState<string>('all')

  const artistNames = useMemo(
    () => Array.from(new Set(artworks.map((a) => a.artist))).sort(),
    [artworks]
  )

  const filtered = useMemo(() => {
    return artworks.filter((art) => {
      if (mood !== 'all' && art.mood !== mood) return false
      if (artistFilter !== 'all' && art.artist !== artistFilter) return false
      return true
    })
  }, [artworks, mood, artistFilter])

  if (!visible) return null

  return (
    <div
      role="region"
      aria-label="Artwork catalog index"
      className="fixed inset-0 z-30 overflow-y-auto gallery-scroll bg-[#f4f2ee]/98 px-6 pb-20 pt-24 sm:px-10 md:px-14"
    >
      <div className="mx-auto max-w-[1280px]">
        {/* Header Row */}
        <div className="flex flex-col gap-6 border-b border-[#1f1e1b]/14 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="gallery-label text-[#5d5851]">Index · {filtered.length} works</p>
            <h1 className="mt-2 font-display text-[42px] uppercase leading-[0.95] tracking-[0.02em] text-[#1f1e1b] sm:text-[54px]">
              Exhibition List
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {/* Mood Filter */}
            <div className="flex flex-wrap items-center gap-4">
              {(['all', 'warm', 'cool', 'botanical', 'blush'] as MoodFilter[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`gallery-label gallery-underline cursor-pointer ${
                    mood === m
                      ? 'text-[#1f1e1b]'
                      : 'gallery-underline-inactive text-[#6d6861] hover:text-[#1f1e1b]'
                  }`}
                >
                  {m === 'all' ? 'All palettes' : m}
                </button>
              ))}
            </div>

            <select
              value={artistFilter}
              onChange={(e) => setArtistFilter(e.target.value)}
              aria-label="Filter by artist"
              className="border-b border-[#1f1e1b]/30 bg-transparent pb-1 text-[10.5px] uppercase tracking-[0.14em] text-[#1f1e1b] outline-none"
            >
              <option value="all">All artists</option>
              {artistNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onOpenAdmin}
              className="gallery-label gallery-underline cursor-pointer text-[#5d5851] hover:text-[#1f1e1b]"
            >
              + Add painting
            </button>

            <button
              type="button"
              onClick={onClose}
              className="gallery-label gallery-underline cursor-pointer text-[#1f1e1b]"
            >
              Walk 3D gallery
            </button>
          </div>
        </div>

        {/* Clean Museum Grid with Live Frame Preview & Soft Wall Halo */}
        <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((art) => {
            const frame = getFrameOption(artworkFrames[art.id] ?? art.defaultFrame ?? 'oak')
            const isFrameless = frame.id === 'none'
            return (
              <button
                key={art.id}
                type="button"
                onClick={() => onSelectArtwork(art)}
                className="group flex cursor-pointer flex-col text-left"
              >
                <div className="relative flex aspect-[4/5] w-full items-center justify-center p-7 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1">
                  {/* Soft ambient pigment spill halo echoing the 3D gallery walls */}
                  <div
                    className="pointer-events-none absolute inset-3 rounded-full opacity-35 blur-2xl transition-opacity duration-500 group-hover:opacity-65"
                    style={{
                      background: `radial-gradient(circle, ${art.spillColor} 0%, ${art.secondaryColor}44 55%, transparent 78%)`,
                    }}
                  />
                  <div
                    className="relative h-full w-full overflow-hidden shadow-[0_14px_28px_rgba(31,30,27,0.16)] transition-shadow duration-500 group-hover:shadow-[0_20px_38px_rgba(31,30,27,0.22)]"
                    style={{
                      padding: isFrameless ? '0px' : '9px',
                      backgroundColor: isFrameless ? 'transparent' : frame.swatchHex,
                    }}
                  >
                    <img
                      src={art.image}
                      alt={`${art.title} by ${art.artist}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>

                <div className="mt-2 flex items-baseline justify-between border-t border-[#1f1e1b]/12 pt-3">
                  <div>
                    <h2 className="font-display text-[21px] uppercase leading-tight tracking-[0.02em] text-[#1f1e1b]">
                      {art.title}
                    </h2>
                    <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-[#6d6861]">
                      {art.artist} · {art.year}
                    </p>
                  </div>
                  <span className="text-[12px] text-[#3d3a35] tabular-nums">
                    ${art.basePrice}+
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {filtered.length === 0 && (
          <p className="py-20 text-center text-[14px] text-[#6d6861]">
            No works match this filter. Try resetting palette or artist.
          </p>
        )}
      </div>
    </div>
  )
}
