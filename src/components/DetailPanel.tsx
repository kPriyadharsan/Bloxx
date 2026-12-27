import { FRAME_OPTIONS, SIZE_OPTIONS, computePrice, getFrameOption } from '../data/artworks'
import type { Artwork, FrameId, SizeId } from '../data/artworks'

interface DetailPanelProps {
  artwork: Artwork
  visible: boolean
  activeIndex: number
  totalCount: number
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
  activeIndex,
  totalCount,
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
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-end transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:inset-y-0 lg:left-auto lg:right-0 lg:w-[44vw] lg:max-w-[560px] lg:items-center lg:pr-10 xl:pr-16 ${
        visible ? 'translate-y-0 opacity-100 lg:translate-x-0' : 'translate-y-8 opacity-0 lg:translate-x-8 lg:translate-y-0'
      }`}
    >
      <div
        className={`max-h-[48vh] w-full overflow-y-auto gallery-scroll border-t border-[#1f1e1b]/10 bg-[#f7f5f1]/92 px-6 pb-5 pt-4 backdrop-blur-md lg:max-h-none lg:overflow-visible lg:border-t-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none ${
          visible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="mx-auto w-full max-w-[420px] lg:max-w-[388px]">
          {/* Title + Artist + Curatorial Note */}
          <h2 className="font-display text-[28px] uppercase leading-[0.98] tracking-[0.015em] text-[#1f1e1b] sm:text-[36px] lg:text-[48px]">
            {artwork.title}
          </h2>
          <p className="mt-1.5 gallery-label text-[#3d3a35]/80 lg:mt-2">
            {artwork.artist}
          </p>
          <p className="mt-2 max-w-[320px] text-[12.5px] leading-[1.48] text-[#45413b] lg:mt-2.5 lg:text-[13px] lg:leading-[1.52]">
            {artwork.description}
          </p>

          {/* SIZE Live Selector */}
          <div className="mt-4 flex items-center justify-between gap-4 border-t border-[#1f1e1b]/14 py-3 lg:mt-7 lg:py-4">
            <span className="gallery-label shrink-0 text-[#5d5851]">Size</span>
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
              {SIZE_OPTIONS.map((size) => {
                const isSelected = size.id === selectedSize
                return (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => onSelectSize(size.id)}
                    aria-pressed={isSelected}
                    className={`gallery-underline cursor-pointer whitespace-nowrap text-[11.5px] tracking-[0.02em] transition-colors duration-200 ${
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
          <div className="flex items-center justify-between gap-4 border-t border-[#1f1e1b]/14 py-3 lg:py-4">
            <span className="gallery-label shrink-0 text-[#5d5851]">Frame</span>
            <div className="flex items-center gap-3">
              <span className="gallery-label text-[#1f1e1b]">{frameObj.name}</span>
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
                      className={`relative flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 ${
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
          <div className="flex items-center justify-between gap-4 border-t border-[#1f1e1b]/14 py-3 lg:py-4">
            <span className="gallery-label text-[#5d5851]">Quantity</span>
            <div className="flex items-center gap-4 text-[13px] text-[#1f1e1b]">
              <button
                type="button"
                onClick={() => onChangeQuantity(Math.max(1, quantity - 1))}
                aria-label="Decrease quantity"
                className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#5d5851] transition-colors hover:text-[#1f1e1b]"
              >
                −
              </button>
              <span className="min-w-4 text-center tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => onChangeQuantity(Math.min(12, quantity + 1))}
                aria-label="Increase quantity"
                className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#5d5851] transition-colors hover:text-[#1f1e1b]"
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
            className={`mt-1 flex h-[48px] w-full cursor-pointer items-center justify-between border px-5 transition-all duration-250 lg:mt-2 lg:h-[52px] ${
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

          {/* Detail Navigation Footer */}
          <div className="mt-4 flex items-center justify-between lg:mt-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onPrev}
                disabled={activeIndex <= 0}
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
                disabled={activeIndex >= totalCount - 1}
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
