import { useState } from 'react'
import { computePrice, getArtworkById, getFrameOption, getSizeOption } from '../../data/artworks'
import type { Artwork, FrameId, SizeId } from '../../data/artworks'

export interface BagItem {
  key: string
  artworkId: string
  sizeId: SizeId
  frameId: FrameId
  quantity: number
}

interface BagDrawerProps {
  open: boolean
  artworks: Artwork[]
  items: BagItem[]
  onClose: () => void
  onUpdateQty: (key: string, delta: number) => void
  onClearBag: () => void
  onJumpToArtwork: (artworkId: string) => void
}

export function BagDrawer({
  open,
  artworks,
  items,
  onClose,
  onUpdateQty,
  onClearBag,
  onJumpToArtwork,
}: BagDrawerProps) {
  const [checkoutStep, setCheckoutStep] = useState<'bag' | 'details' | 'confirmed'>('bag')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [orderRef, setOrderRef] = useState('')

  const subtotal = items.reduce((sum, item) => {
    const art = getArtworkById(item.artworkId, artworks)
    if (!art) return sum
    return sum + computePrice(art, item.sizeId, item.frameId) * item.quantity
  }, 0)

  const handleClose = () => {
    onClose()
    window.setTimeout(() => {
      setCheckoutStep('bag')
    }, 320)
  }

  const handleCompleteOrder = (e: React.FormEvent) => {
    e.preventDefault()
    const num = `BLX-${Math.floor(10000 + Math.random() * 89999)}`
    setOrderRef(num)
    setCheckoutStep('confirmed')
    onClearBag()
  }

  return (
    <>
      {/* Subtle scrim */}
      <div
        onClick={handleClose}
        aria-hidden="true"
        className={`fixed inset-0 z-50 bg-[#1f1e1b]/18 transition-opacity duration-300 ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Slide-over Gallery Bag Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Your Bag"
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[430px] flex-col bg-[#fcfbf9] shadow-[-18px_0_48px_rgba(31,30,27,0.1)] transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1f1e1b]/12 px-7 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] lg:py-6">
          <div className="flex items-center gap-3">
            <img
              src="/brand/logo.png"
              alt="Bloxx logo"
              className="h-7 w-7 object-contain"
            />
            <h2 className="font-display text-[30px] uppercase leading-none tracking-[0.02em] text-[#1f1e1b]">
              {checkoutStep === 'details'
                ? 'Checkout'
                : checkoutStep === 'confirmed'
                  ? 'Reserved'
                  : 'Your Bag'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close bag"
            className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#1f1e1b]/70 transition-colors hover:text-[#1f1e1b]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto gallery-scroll px-7 py-6">
          {checkoutStep === 'confirmed' ? (
            <div className="flex h-full flex-col justify-center py-8">
              <p className="gallery-label text-[#5d5851]">Demo reservation confirmed</p>
              <p className="mt-3 font-display text-[28px] uppercase leading-tight text-[#1f1e1b]">
                Thank you{fullName ? `, ${fullName}` : ''}
              </p>
              <p className="mt-3 text-[13px] leading-[1.6] text-[#4f4b44]">
                Reference <span className="font-medium text-[#1f1e1b] tabular-nums">{orderRef}</span> has been recorded locally for this preview gallery. No payment was charged.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-8 h-[48px] w-full cursor-pointer border border-[#1f1e1b]/70 text-[#1f1e1b] transition-colors hover:bg-[#1f1e1b] hover:text-[#fcfbf9]"
              >
                <span className="gallery-label">Return to gallery</span>
              </button>
            </div>
          ) : checkoutStep === 'details' ? (
            <form id="bloxx-checkout-form" onSubmit={handleCompleteOrder} className="space-y-5">
              <p className="text-[12.5px] leading-[1.55] text-[#5d5851]">
                Complete this simulated reservation to preview the checkout experience. No card details are collected.
              </p>
              <label className="block">
                <span className="gallery-label text-[#5d5851]">Full name</span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  enterKeyHint="next"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Clara Lind"
                  className="mt-2 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2.5 text-[16px] text-[#1f1e1b] outline-none placeholder:text-[#9c968d] focus:border-[#1f1e1b] lg:py-2 lg:text-[14px]"
                />
              </label>
              <label className="block">
                <span className="gallery-label text-[#5d5851]">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  enterKeyHint="done"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="collector@example.com"
                  className="mt-2 w-full border-b border-[#1f1e1b]/30 bg-transparent py-2.5 text-[16px] text-[#1f1e1b] outline-none placeholder:text-[#9c968d] focus:border-[#1f1e1b] lg:py-2 lg:text-[14px]"
                />
              </label>
              <button
                type="button"
                onClick={() => setCheckoutStep('bag')}
                className="gallery-label gallery-underline cursor-pointer pt-2 text-[#5d5851] hover:text-[#1f1e1b]"
              >
                Back to bag
              </button>
            </form>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <p className="font-display text-[22px] uppercase tracking-[0.02em] text-[#1f1e1b]">
                Your bag is empty
              </p>
              <p className="mt-2 max-w-[240px] text-[13px] leading-[1.55] text-[#6d6861]">
                Walk through the corridor and select any work to customize its size and frame live on the wall.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-7 h-[44px] cursor-pointer border border-[#1f1e1b]/65 px-7 transition-colors hover:bg-[#1f1e1b] hover:text-[#fcfbf9]"
              >
                <span className="gallery-label">Explore gallery</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#1f1e1b]/10">
              {items.map((item) => {
                const art = getArtworkById(item.artworkId, artworks)
                if (!art) return null
                const size = getSizeOption(item.sizeId)
                const frame = getFrameOption(item.frameId)
                const itemTotal = computePrice(art, item.sizeId, item.frameId) * item.quantity
                const isFrameless = frame.id === 'none'

                return (
                  <li key={item.key} className="flex gap-4 py-5 first:pt-0">
                    {/* Framed miniature thumbnail */}
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToArtwork(art.id)
                        handleClose()
                      }}
                      className="shrink-0 cursor-pointer transition-transform hover:scale-[1.03]"
                      aria-label={`View ${art.title} in gallery`}
                    >
                      <div
                        className="h-[78px] w-[64px] overflow-hidden shadow-[0_6px_14px_rgba(31,30,27,0.14)]"
                        style={{
                          padding: isFrameless ? '0px' : '4px',
                          backgroundColor: isFrameless ? 'transparent' : frame.swatchHex,
                        }}
                      >
                        <img
                          src={art.image}
                          alt={art.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </button>

                    {/* Specs + Controls */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-[17px] uppercase leading-tight tracking-[0.02em] text-[#1f1e1b]">
                            {art.title}
                          </h3>
                        </div>
                        <p className="mt-1 text-[10px] uppercase tracking-[0.11em] text-[#6d6861]">
                          {size.label}, {isFrameless ? 'Unframed' : `${frame.name} frame`}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-[14px] text-[#1f1e1b] tabular-nums">
                          ${itemTotal}
                        </span>
                        <div className="flex items-center gap-3 text-[13px] text-[#1f1e1b]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, -1)}
                            aria-label={`Remove one ${art.title}`}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#5d5851] hover:text-[#1f1e1b]"
                          >
                            −
                          </button>
                          <span className="min-w-4 text-center text-[12px] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, 1)}
                            aria-label={`Add one more ${art.title}`}
                            className="flex h-6 w-6 cursor-pointer items-center justify-center text-[#5d5851] hover:text-[#1f1e1b]"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && checkoutStep !== 'confirmed' && (
          <div className="border-t border-[#1f1e1b]/14 px-7 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 lg:py-6">
            <div className="mb-5 flex items-baseline justify-between">
              <span className="gallery-label text-[#5d5851]">Total</span>
              <span
                data-testid="bag-total"
                className="text-[22px] font-normal tracking-[-0.01em] text-[#1f1e1b] tabular-nums"
              >
                ${subtotal}
              </span>
            </div>
            {checkoutStep === 'bag' ? (
              <button
                key="bag-checkout-btn"
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setCheckoutStep('details')
                }}
                className="h-[52px] w-full cursor-pointer border border-[#1f1e1b]/75 bg-transparent text-[#1f1e1b] transition-colors duration-200 hover:bg-[#1f1e1b] hover:text-[#fcfbf9]"
              >
                <span className="gallery-label">Checkout</span>
              </button>
            ) : (
              <button
                key="bag-submit-btn"
                type="submit"
                form="bloxx-checkout-form"
                className="h-[52px] w-full cursor-pointer border border-[#1f1e1b] bg-[#1f1e1b] text-[#fcfbf9] transition-opacity duration-200 hover:opacity-90"
              >
                <span className="gallery-label">Place demo reservation</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  )
}
