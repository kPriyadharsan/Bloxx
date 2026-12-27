interface LoadingOverlayProps {
  ready: boolean
  progress: number
}

export function LoadingOverlay({ ready, progress }: LoadingOverlayProps) {
  return (
    <div
      aria-hidden={ready}
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#f4f2ee] transition-opacity duration-700 ${
        ready ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        <img
          src="/brand/logo.png"
          alt="Bloxx logo"
          className="mb-4 h-16 w-16 object-contain drop-shadow-[0_10px_24px_rgba(31,30,27,0.22)]"
        />
        <span className="font-display text-[40px] uppercase tracking-[0.06em] text-[#1f1e1b]">
          Bloxx
        </span>
        <div className="mt-6 h-px w-40 overflow-hidden bg-[#1f1e1b]/14">
          <div
            className="h-full bg-[#1f1e1b]/75 transition-all duration-300"
            style={{ width: `${Math.max(8, Math.round(progress * 100))}%` }}
          />
        </div>
        <span className="mt-3 gallery-label text-[#6d6861]">
          Entering gallery
        </span>
      </div>
    </div>
  )
}
