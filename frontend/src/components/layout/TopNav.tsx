import { useState } from 'react'
import type { ReactNode } from 'react'

export type NavSection = 'gallery' | 'list' | 'artists' | 'framing' | 'journal' | 'visit' | 'admin'

interface TopNavProps {
  activeSection: NavSection
  bagCount: number
  isDetailOpen: boolean
  onSelectSection: (section: NavSection) => void
  onOpenBag: () => void
  onHome: () => void
}

function NavButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`gallery-label gallery-underline cursor-pointer whitespace-nowrap transition-colors duration-200 ${
        active
          ? 'text-[#1f1e1b] font-medium'
          : 'gallery-underline-inactive text-[#3d3a35]/80 hover:text-[#1f1e1b]'
      }`}
    >
      {children}
    </button>
  )
}

export function TopNav({
  activeSection,
  bagCount,
  isDetailOpen,
  onSelectSection,
  onOpenBag,
  onHome,
}: TopNavProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  const handleSelect = (section: NavSection) => {
    setMenuOpen(false)
    onSelectSection(section)
  }

    const isOverlayPage = activeSection !== 'gallery'

    return (
    <>
    <header
      className={`pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between pb-3 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[max(0.9rem,env(safe-area-inset-top))] transition-colors duration-200 sm:px-7 sm:py-5 short-landscape:py-2.5 md:px-9 ${
        isOverlayPage
          ? 'border-b border-[#1f1e1b]/10 bg-[#f4f2ee]/96 lg:backdrop-blur-md'
          : ''
      }`}
    >
      {/* Brand Logo & Wordmark */}
      <button
        type="button"
        onClick={() => {
          setMenuOpen(false)
          onHome()
        }}
        className="pointer-events-auto flex cursor-pointer items-center gap-2.5 text-[#1f1e1b] transition-opacity duration-200 hover:opacity-75"
        aria-label="Bloxx Gallery home"
      >
        <img
          src="/brand/logo.png"
          alt="Bloxx logo"
          className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(31,30,27,0.18)] sm:h-8 sm:w-8"
        />
        <span className="font-display text-[24px] leading-none tracking-[0.04em] sm:text-[28px]">
          Bloxx
        </span>
      </button>

      {/* Right Navigation Cluster */}
      <nav
        aria-label="Gallery navigation"
        className="pointer-events-auto flex items-center gap-4 sm:gap-5 md:gap-7"
      >
        <div className="hidden items-center gap-5 md:flex md:gap-7">
          <NavButton
            active={activeSection === 'artists'}
            onClick={() => handleSelect('artists')}
          >
            Artists
          </NavButton>
          <NavButton
            active={activeSection === 'framing'}
            onClick={() => handleSelect('framing')}
          >
            Framing
          </NavButton>
          <NavButton
            active={activeSection === 'journal'}
            onClick={() => handleSelect('journal')}
          >
            Journal
          </NavButton>
          <NavButton
            active={activeSection === 'visit'}
            onClick={() => handleSelect('visit')}
          >
            Visit
          </NavButton>
          <NavButton
            active={activeSection === 'admin'}
            onClick={() => handleSelect('admin')}
          >
            Admin
          </NavButton>
          <span
            aria-hidden="true"
            className="h-3.5 w-px bg-[#1f1e1b]/20"
          />
        </div>

        <div className="flex items-center gap-4 sm:gap-5">
          <NavButton
            active={activeSection === 'gallery' && !isDetailOpen}
            onClick={() => handleSelect('gallery')}
          >
            Gallery
          </NavButton>
          <NavButton
            active={activeSection === 'list'}
            onClick={() => handleSelect('list')}
          >
            List
          </NavButton>
        </div>

        {/* Minimal mobile menu toggle (< md) */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#1f1e1b] md:hidden"
        >
          {menuOpen ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25">
              <path d="M2 5.5h12M2 10.5h12" />
            </svg>
          )}
        </button>

        {/* Minimal Outline Tote Bag Icon + Live Count Badge */}
        <button
          type="button"
          onClick={onOpenBag}
          aria-label={`Open shopping bag (${bagCount} item${bagCount === 1 ? '' : 's'})`}
          className="relative -mr-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#1f1e1b] transition-opacity duration-200 hover:opacity-65"
        >
          <svg
            width="18"
            height="19"
            viewBox="0 0 18 19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 6.5h13l-1 10.5a1 1 0 0 1-1 .9H4.5a1 1 0 0 1-1-.9l-1-10.5Z" />
            <path d="M6 6.5V4.8a3 3 0 0 1 6 0v1.7" />
          </svg>
          {bagCount > 0 && (
            <span
              data-testid="bag-badge"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#1f1e1b] px-1 text-[9px] font-medium leading-none text-[#fbfaf8] tabular-nums"
            >
              {bagCount}
            </span>
          )}
        </button>
      </nav>
    </header>

    {/* Minimal Mobile Navigation Sheet */}
    {menuOpen && (
      <div className="fixed inset-x-0 top-0 z-35 max-h-[100dvh] overflow-y-auto border-b border-[#1f1e1b]/14 bg-[#f7f5f1]/98 px-6 pb-7 pt-20 md:hidden">
        <div className="flex flex-col items-start gap-5">
          {(['artists', 'framing', 'journal', 'visit', 'admin'] as NavSection[]).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => handleSelect(sec)}
              className="font-display text-[26px] uppercase leading-none text-[#1f1e1b]"
            >
              {sec}
            </button>
          ))}
        </div>
      </div>
    )}
    </>
  )
}
