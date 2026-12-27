import { FRAME_OPTIONS, SIZE_OPTIONS, computePrice, getFrameOption } from '../../data/artworks'
import type { Artwork, FrameId, SizeId } from '../../data/artworks'

interface DetailPanelProps {
  artwork: Artwork
  visible: boolean
  selectedSize: SizeId
  selectedFrame: FrameId
  quantity: number
  addedFeedback: boolean
  onSelectSize: (size: SizeId) => void
  onSelectFrame: (frame: FrameId) => void
  onChangeQuantity: (qty: number) => void
  onAddToBag: () => void
  onPrev: () => void
  onNext: () => void
  onBack: () => void
}

export function DetailPanel({
  artwork,
  visible,
  selectedSize,
  selectedFrame,
  quantity,
  addedFeedback,
  onSelectSize,
  onSelectFrame,
  onChangeQuantity,
  onAddToBag,
  onPrev,
  onNext,
  onBack,
}: DetailPanelProps) {
  const unitPrice = computePrice(artwork, selectedSize, selectedFrame)
  const totalPrice = unitPrice * quantity
  const frameObj = getFrameOption(selectedFrame)

  return (
    <aside
      aria-label={`${artwork.title} details and customization`}
      aria-hidden={!visible}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-end transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] short-landscape:inset-y-0 short-landscape:left-auto short-landscape:right-0 short-landscape:w-[49vw] short-landscape:max-w-[420px] short-landscape:items-stretch short-landscape:pt-12 lg:inset-y-0 lg:left-auto lg:right-0 lg:w-[44vw] lg:max-w-[560px] lg:items-center lg:pt-0 lg:pr-10 xl:pr-16 ${
        visible
          ? 'translate-y-0 opacity-100 short-landscape:translate-x-0 lg:translate-x-0'
          : 'translate-y-8 opacity-0 short-landscape:translate-x-8 short-landscape:translate-y-0 lg:translate-x-8 lg:translate-y-0'
      }`}
    >
      <div
        className={`w-full overflow-visible border-t border-[#1f1e1b]/10 bg-[#f7f5f1]/97 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-3 short-portrait:pb-[max(0.75rem,env(safe-area-inset-bottom))] short-portrait:pt-2.5 short-landscape:flex short-landscape:h-full short-landscape:flex-col short-landscape:justify-center short-landscape:border-l short-landscape:border-t-0 short-landscape:bg-[#f7f5f1] short-landscape:px-5 short-landscape:py-2 short-landscape:pr-[max(1.25rem,env(safe-area-inset-right))] lg:block lg:h-auto lg:overflow-visible lg:border-l-0 lg:border-t-0 lg:bg-transparent lg:px-0 lg:py-0 ${
          visible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="mx-auto w-full max-w-[420px] short-landscape:max-w-none lg:max-w-[388px]">
          {/* Title + Artist + Curatorial Note */}
          <h2 className="font-display text-[26px] uppercase leading-[0.98] tracking-[0.015em] text-[#1f1e1b] short-portrait:text-[22px] sm:text-[36px] short-landscape:text-[22px] lg:text-[48px]">
            {artwork.title}
          </h2>
          <p className="mt-1 gallery-label text-[#3d3a35]/80 short-portrait:mt-0.5 short-landscape:mt-0.5 lg:mt-2">
            {artwork.artist}
          </p>
          <p className="mt-2 max-w-[340px] text-[12.5px] leading-[1.46] text-[#45413b] short-portrait:hidden short-landscape:hidden lg:mt-2.5 lg:block lg:max-w-[320px] lg:text-[13px] lg:leading-[1.52]">
            {artwork.description}
          </p>

          {/* SIZE Live Selector */}
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#1f1e1b]/14 py-2 short-portrait:mt-2 short-portrait:py-1.5 short-landscape:mt-2 short-landscape:py-1.5 lg:mt-7 lg:gap-4 lg:py-4">
            <span className="gallery-label shrink-0 text-[#5d5851]">Size</span>
            <div className="flex flex-wrap items-center justify-end gap-x-3.5 gap-y-1 sm:gap-x-4">
              {SIZE_OPTIONS.map((size) => {
                const isSelected = size.id === selectedSize
                return (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => onSelectSize(size.id)}
                    aria-pressed={isSelected}
                    className={`gallery-underline cursor-pointer whitespace-nowrap text-[11px] tracking-[0.02em] transition-colors duration-200 sm:text-[11.5px] ${
                      isSelected
                        ? 'font-medium text-[#1f1e1b]'
                        : 'gallery-underline-inactive text-[#6d6861] hover:text-[#1f1e1b]'
                    }`}
                  >
                    {size.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* FRAME Live Swatch Selector */}
          <div className="flex items-center justify-between gap-3 border-t border-[#1f1e1b]/14 py-2 short-portrait:py-1.5 short-landscape:py-1.5 lg:gap-4 lg:py-4">
            <span className="gallery-label shrink-0 text-[#5d5851]">Frame</span>
            <div className="flex items-center gap-2.5 sm:gap-3">
              <span className="gallery-label hidden text-[#1f1e1b] sm:inline short-landscape:inline">{frameObj.name}</span>
              <div className="flex items-center gap-2" role="group" aria-label="Select frame">
                {FRAME_OPTIONS.map((frame) => {
                  const isSelected = frame.id === selectedFrame
                  const isNoFrame = frame.id === 'none'
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      onClick={() => onSelectFrame(frame.id)}
                      aria-label={`${frame.name} frame`}
                      aria-pressed={isSelected}
                      title={frame.name}
                      className={`relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 lg:h-5 lg:w-5 ${
                        isSelected
                          ? 'ring-1 ring-[#1f1e1b] ring-offset-2 ring-offset-[#f4f2ee]'
                          : ''
                      }`}
                    >
                      {isNoFrame ? (
                        <span className="relative block h-4 w-4 rounded-full border border-[#6c6861]/60 bg-transparent">
                          <span className="absolute left-1/2 top-1/2 block h-[1px] w-[18px] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-[#6c6861]/80" />
                        </span>
                      ) : (
                        <span
                          className="block h-4 w-4 rounded-full"
                          style={{
                            backgroundColor: frame.swatchHex,
                            boxShadow: frame.ringHex
                              ? `inset 0 0 0 1px ${frame.ringHex}`
                              : 'inset 0 1px 2px rgba(0,0,0,0.18)',
                          }}
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* QUANTITY Selector */}
          <div className="flex items-center justify-between gap-4 border-t border-[#1f1e1b]/14 py-2 short-portrait:py-1.5 short-landscape:py-1.5 lg:py-4">
            <span className="gallery-label text-[#5d5851]">Quantity</span>
            <div className="flex items-center gap-4 text-[13px] text-[#1f1e1b]">
              <button
                type="button"
                onClick={() => onChangeQuantity(Math.max(1, quantity - 1))}
                aria-label="Decrease quantity"
                className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#5d5851] transition-colors hover:text-[#1f1e1b] lg:h-6 lg:w-6"
              >
                −
              </button>
              <span className="min-w-4 text-center tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => onChangeQuantity(Math.min(12, quantity + 1))}
                aria-label="Increase quantity"
                className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#5d5851] transition-colors hover:text-[#1f1e1b] lg:h-6 lg:w-6"
              >
                +
              </button>
            </div>
          </div>

          {/* ADD TO BAG Outlined Primary Action */}
          <button
            type="button"
            onClick={onAddToBag}
            data-testid="add-to-bag-btn"
            className={`mt-1 flex h-[44px] w-full cursor-pointer items-center justify-between border px-5 transition-all duration-250 short-portrait:h-[40px] short-landscape:h-[38px] lg:mt-2 lg:h-[52px] ${
              addedFeedback
                ? 'border-[#1f1e1b] bg-[#1f1e1b] text-[#fbfaf8]'
                : 'border-[#1f1e1b]/70 bg-transparent text-[#1f1e1b] hover:bg-[#1f1e1b] hover:text-[#fbfaf8]'
            }`}
          >
            <span className="gallery-label">
              {addedFeedback ? 'Added to bag' : 'Add to bag'}
            </span>
            <span className="text-[15px] font-normal tabular-nums tracking-[0.01em]">
              ${totalPrice}
            </span>
          </button>

          {/* Detail Navigation Footer — always fixed and visible without scrolling */}
          <div className="mt-3 flex items-center justify-between short-portrait:mt-2 short-landscape:mt-2 lg:mt-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous artwork"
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
                aria-label="Next artwork"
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
              onClick={onBack}
              className="gallery-label gallery-underline cursor-pointer text-[#1f1e1b] transition-opacity duration-200 hover:opacity-65"
            >
              Back to the gallery
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}
