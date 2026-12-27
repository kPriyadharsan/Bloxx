import { useState } from 'react'
import { ARTISTS, FRAME_OPTIONS, SIZE_OPTIONS } from '../../data/artworks'
import type { Artwork } from '../../data/artworks'
import { GALLERY_INFO, JOURNAL_ESSAYS } from '../../data/journal'
import type { NavSection } from '../layout/TopNav'

interface InfoOverlaysProps {
  section: NavSection
  artworks: Artwork[]
  onSelectArtwork: (artwork: Artwork) => void
  onClose: () => void
}

export function InfoOverlays({ section, artworks, onSelectArtwork, onClose }: InfoOverlaysProps) {
  const [openEssayId, setOpenEssayId] = useState<string>(JOURNAL_ESSAYS[0].id)
  const [visitSubmitted, setVisitSubmitted] = useState(false)
  const [visitName, setVisitName] = useState('')
  const [visitDate, setVisitDate] = useState('2026-12-30')

  if (section === 'gallery' || section === 'list' || section === 'admin') return null

  const knownNames = new Set(ARTISTS.map((a) => a.name))
  const guestArtists = Array.from(
    new Map(
      artworks
        .filter((a) => !knownNames.has(a.artist))
        .map((a) => [
          a.artist,
          {
            name: a.artist,
            city: a.artistCity || 'Guest Studio',
            born: a.year,
            studio: 'Guest submission',
            bio: `Added to the Bloxx exhibition via Admin Control. Currently hanging live along the gallery loop.`,
            statement: a.description,
          },
        ])
    ).values()
  )
  const roster = [...guestArtists, ...ARTISTS]

  return (
    <div
      role="region"
      aria-label={`${section} information`}
      className="fixed inset-0 z-30 overflow-y-auto gallery-scroll bg-[#f4f2ee]/98 px-6 pb-20 pt-24 sm:px-10 md:px-14"
    >
      <div className="mx-auto max-w-[1180px]">
        {/* Section Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1f1e1b]/14 pb-7">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/brand/logo.png"
                alt="Bloxx logo"
                className="h-5 w-5 object-contain"
              />
              <p className="gallery-label text-[#5d5851]">Bloxx Gallery</p>
            </div>
            <h1 className="mt-2 font-display text-[42px] uppercase leading-[0.95] tracking-[0.02em] text-[#1f1e1b] sm:text-[54px]">
              {section}
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="gallery-label gallery-underline cursor-pointer text-[#1f1e1b]"
          >
            Back to the gallery
          </button>
        </div>

        {/* ARTISTS */}
        {section === 'artists' && (
          <div className="mt-10 divide-y divide-[#1f1e1b]/12">
            {roster.map((artist) => {
              const works = artworks.filter((a) => a.artist === artist.name)
              if (works.length === 0) return null
              return (
                <article
                  key={artist.name}
                  className="grid grid-cols-1 gap-8 py-10 md:grid-cols-12"
                >
                  <div className="md:col-span-5">
                    <p className="gallery-label text-[#6d6861]">
                      {artist.studio} · {artist.city} · b. {artist.born}
                    </p>
                    <h2 className="mt-2 font-display text-[30px] uppercase tracking-[0.02em] text-[#1f1e1b]">
                      {artist.name}
                    </h2>
                    <p className="mt-3 text-[13.5px] leading-[1.65] text-[#45413b]">
                      {artist.bio}
                    </p>
                    <blockquote className="mt-4 border-l border-[#1f1e1b]/25 pl-4 font-editorial text-[17px] italic text-[#36332e]">
                      “{artist.statement}”
                    </blockquote>
                  </div>

                  <div className="flex flex-wrap items-start gap-6 md:col-span-7 md:justify-end">
                    {works.map((work) => (
                      <button
                        key={work.id}
                        type="button"
                        onClick={() => onSelectArtwork(work)}
                        className="group flex w-[148px] cursor-pointer flex-col text-left sm:w-[164px]"
                      >
                        <div className="relative p-2.5">
                          <div
                            className="pointer-events-none absolute inset-0 opacity-35 blur-xl transition-opacity group-hover:opacity-65"
                            style={{ backgroundColor: work.spillColor }}
                          />
                          <div className="relative aspect-[4/5] w-full overflow-hidden border-[5px] border-[#a97b52] bg-[#fbfaf8] shadow-[0_10px_24px_rgba(31,30,27,0.16)]">
                            <img
                              src={work.image}
                              alt={work.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        </div>
                        <span className="mt-1 px-2.5 font-display text-[14px] uppercase text-[#1f1e1b]">
                          {work.title}
                        </span>
                        <span className="px-2.5 text-[10px] uppercase tracking-[0.12em] text-[#6d6861]">
                          View in 3D →
                        </span>
                      </button>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* FRAMING */}
        {section === 'framing' && (
          <div className="mt-12 space-y-16">
            <div className="max-w-2xl">
              <p className="text-[15px] leading-[1.7] text-[#3d3a35]">
                Every edition is printed to order on 310 gsm museum-grade cotton rag with archival pigment inks, then hand-joined in our workshop using sustainably sourced hardwood or brushed architectural brass. Preview any finish live directly on the curved gallery wall.
              </p>
            </div>

            {/* Frame profiles */}
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {FRAME_OPTIONS.map((frame) => {
                const isNone = frame.id === 'none'
                return (
                  <div
                    key={frame.id}
                    className="flex flex-col border-t border-[#1f1e1b]/14 pt-6"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-[26px] uppercase text-[#1f1e1b]">
                        {frame.name}
                      </h2>
                      <span className="text-[12px] text-[#5d5851] tabular-nums">
                        {frame.priceDelta === 0 ? 'Included' : `+$${frame.priceDelta}`}
                      </span>
                    </div>

                    {/* Visual corner molding sample */}
                    <div className="mt-5 flex h-32 items-center justify-center bg-[#fbfaf8] border border-[#1f1e1b]/8">
                      <div
                        className="h-20 w-16 shadow-[0_8px_20px_rgba(31,30,27,0.14)]"
                        style={{
                          border: isNone ? 'none' : `8px solid ${frame.swatchHex}`,
                          background: 'linear-gradient(135deg, #67c2c4 0%, #ef8e6f 100%)',
                          outline: frame.ringHex ? `1px solid ${frame.ringHex}` : undefined,
                        }}
                      />
                    </div>

                    <p className="mt-5 text-[13px] leading-[1.6] text-[#45413b]">
                      {frame.description}
                    </p>
                    <p className="mt-3 text-[10.5px] uppercase tracking-[0.12em] text-[#757068]">
                      {frame.materialSpec}
                    </p>
                  </div>
                )
              })}
            </div>

            {/* Scale comparison */}
            <div className="border-t border-[#1f1e1b]/14 pt-12">
              <p className="gallery-label text-[#5d5851]">Edition scale guide</p>
              <div className="mt-8 flex flex-wrap items-end gap-12">
                {SIZE_OPTIONS.map((size) => (
                  <div key={size.id} className="flex flex-col items-start">
                    <div
                      className="border-[6px] border-[#a97b52] bg-[#ece8e0] shadow-[0_12px_26px_rgba(31,30,27,0.12)]"
                      style={{
                        width: `${size.widthCm * 2.15}px`,
                        height: `${size.heightCm * 2.15}px`,
                      }}
                    />
                    <span className="mt-4 font-display text-[20px] text-[#1f1e1b]">
                      {size.label}
                    </span>
                    <span className="mt-1 text-[10.5px] uppercase tracking-[0.12em] text-[#6d6861]">
                      {size.priceDelta === 0 ? 'Base edition' : `+$${size.priceDelta} over 40 × 50`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* JOURNAL */}
        {section === 'journal' && (
          <div className="mt-10 divide-y divide-[#1f1e1b]/14">
            {JOURNAL_ESSAYS.map((essay) => {
              const isOpen = openEssayId === essay.id
              return (
                <article key={essay.id} className="py-8">
                  <button
                    type="button"
                    onClick={() => setOpenEssayId(isOpen ? '' : essay.id)}
                    className="flex w-full cursor-pointer items-baseline justify-between gap-6 text-left"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:gap-8">
                      <span className="gallery-label shrink-0 text-[#6d6861]">
                        {essay.issue} · {essay.date}
                      </span>
                      <h2 className="font-display text-[26px] uppercase leading-tight text-[#1f1e1b] sm:text-[32px]">
                        {essay.title}
                      </h2>
                    </div>
                    <span className="gallery-label shrink-0 text-[#5d5851]">
                      {isOpen ? 'Close' : 'Read'}
                    </span>
                  </button>

                  {!isOpen && (
                    <p className="mt-3 max-w-2xl text-[13.5px] leading-[1.6] text-[#5d5851] sm:ml-[156px]">
                      {essay.excerpt}
                    </p>
                  )}

                  {isOpen && (
                    <div className="mt-6 max-w-2xl space-y-4 sm:ml-[156px]">
                      <div
                        className="h-[2px] w-14"
                        style={{ backgroundColor: essay.accentColor }}
                      />
                      {essay.body.map((para, i) => (
                        <p key={i} className="text-[14.5px] leading-[1.78] text-[#3a3732]">
                          {para}
                        </p>
                      ))}
                      <p className="pt-2 gallery-label text-[#78726a]">{essay.readTime}</p>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}

        {/* VISIT */}
        {section === 'visit' && (
          <div className="mt-12 grid grid-cols-1 gap-14 md:grid-cols-12">
            <div className="space-y-9 md:col-span-6">
              <div>
                <p className="gallery-label text-[#5d5851]">Flagship corridor</p>
                <p className="mt-3 font-display text-[28px] uppercase leading-snug text-[#1f1e1b]">
                  {GALLERY_INFO.addressLine1}
                  <br />
                  {GALLERY_INFO.addressLine2}
                </p>
              </div>

              <div className="border-t border-[#1f1e1b]/14 pt-6">
                <p className="gallery-label text-[#5d5851]">Opening hours</p>
                <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#3d3a35]">
                  {GALLERY_INFO.hours.map((h) => (
                    <li key={h.days} className="flex max-w-xs justify-between gap-4">
                      <span>{h.days}</span>
                      <span className="tabular-nums text-[#6d6861]">{h.time}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[#1f1e1b]/14 pt-6 text-[13.5px] leading-[1.7] text-[#45413b]">
                <p>{GALLERY_INFO.shippingNote}</p>
                <p className="mt-4 text-[#1f1e1b]">
                  {GALLERY_INFO.email} · {GALLERY_INFO.phone}
                </p>
              </div>
            </div>

            <div className="border-t border-[#1f1e1b]/14 pt-8 md:col-span-6 md:border-l md:border-t-0 md:pl-12 md:pt-0">
              <p className="gallery-label text-[#5d5851]">Book a private viewing</p>
              {visitSubmitted ? (
                <div className="mt-6 space-y-3">
                  <p className="font-display text-[28px] uppercase text-[#1f1e1b]">
                    Appointment requested
                  </p>
                  <p className="text-[13.5px] leading-[1.6] text-[#45413b]">
                    We have noted a preview appointment for {visitName || 'your party'} on {visitDate}. Our curator will confirm by email (simulated demo).
                  </p>
                  <button
                    type="button"
                    onClick={() => setVisitSubmitted(false)}
                    className="gallery-label gallery-underline mt-4 cursor-pointer text-[#1f1e1b]"
                  >
                    Book another date
                  </button>
                </div>
              ) : (
                <form
                  className="mt-6 space-y-6"
                  onSubmit={(e) => {
                    e.preventDefault()
                    setVisitSubmitted(true)
                  }}
                >
                  <label className="block">
                    <span className="gallery-label text-[#5d5851]">Name</span>
                    <input
                      type="text"
                      required
                      value={visitName}
                      onChange={(e) => setVisitName(e.target.value)}
                      placeholder="Your name"
                      className="mt-2 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[14px] outline-none focus:border-[#1f1e1b]"
                    />
                  </label>
                  <label className="block">
                    <span className="gallery-label text-[#5d5851]">Email</span>
                    <input
                      type="email"
                      required
                      placeholder="name@example.com"
                      className="mt-2 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[14px] outline-none focus:border-[#1f1e1b]"
                    />
                  </label>
                  <label className="block">
                    <span className="gallery-label text-[#5d5851]">Preferred date</span>
                    <input
                      type="date"
                      required
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="mt-2 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2 text-[14px] outline-none focus:border-[#1f1e1b]"
                    />
                  </label>
                  <button
                    type="submit"
                    className="h-[50px] w-full cursor-pointer border border-[#1f1e1b]/75 text-[#1f1e1b] transition-colors hover:bg-[#1f1e1b] hover:text-[#fbfaf8]"
                  >
                    <span className="gallery-label">Request private viewing</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
