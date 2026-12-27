import type { Artwork } from '../../data/artworks'

interface CorridorHUDProps {
  artwork: Artwork
  activeIndex: number
  totalCount: number
  zoneName: string
  visible: boolean
  onPrev: () => void
  onNext: () => void
  onLookCloser: () => void
}

export function CorridorHUD({
  artwork,
  activeIndex,
  totalCount,
  zoneName,
  visible,
  onPrev,
  onNext,
  onLookCloser,
}: CorridorHUDProps) {
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col justify-end pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] transition-all duration-500 sm:px-8 sm:pb-8 short-landscape:flex-row short-landscape:items-end short-landscape:justify-between short-landscape:pb-[max(0.9rem,env(safe-area-inset-bottom))] md:flex-row md:items-end md:justify-between md:px-10 md:pb-9 ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      }`}
    >
      {/* Active Artwork Title Overlay — positioned cleanly over the open terrazzo center floor */}
      <div
        key={artwork.id}
        className="pointer-events-auto max-w-xl animate-[fadeUp_520ms_cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] short-landscape:ml-0 md:ml-[21vw] short-landscape:md:ml-[4vw]"
      >
        <button
          type="button"
          onClick={onLookCloser}
          className="group cursor-pointer text-left"
        >
          <h1 className="font-display text-[34px] uppercase leading-[0.94] tracking-[0.015em] text-[#1f1e1b] transition-opacity duration-200 group-hover:opacity-75 sm:text-[48px] short-landscape:text-[32px] lg:text-[60px]">
            {artwork.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] tracking-[0.14em] text-[#3d3a35]/85 uppercase sm:mt-2.5 sm:gap-x-5 sm:text-[10.5px]">
            <span>{artwork.artist}</span>
            <span className="tabular-nums">From ${artwork.basePrice}</span>
            <span className="text-[#5d5851]/75 tabular-nums">
              {zoneName} · {String(activeIndex + 1).padStart(2, '0')}/{String(totalCount).padStart(2, '0')}
            </span>
          </div>
        </button>
      </div>

      {/* Bottom-Right Walk Controls & Look Closer */}
      <div className="pointer-events-auto mt-4 flex items-center justify-between gap-5 short-landscape:mt-0 md:mt-0 md:justify-end">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous painting"
            className="gallery-circle-btn"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M11.5 7H2.5" />
              <path d="M6 3.5L2.5 7 6 10.5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next painting"
            className="gallery-circle-btn"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 7h9" />
              <path d="M8 3.5L11.5 7 8 10.5" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          onClick={onLookCloser}
          className="gallery-label gallery-underline cursor-pointer whitespace-nowrap text-[#1f1e1b] transition-opacity duration-200 hover:opacity-65"
        >
          Look closer
        </button>
      </div>
    </div>
  )
}
