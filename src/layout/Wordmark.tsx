/** Mark: an ink keycap with a lit check. Wordmark: tracked uppercase Alumni Sans, as on impeccable.style. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="5" fill="var(--ink)" />
        <path d="M8.5 17l5 5L24 10.5" fill="none" stroke="var(--paper-raised)" strokeWidth="3.4" strokeLinecap="square" strokeLinejoin="miter" />
      </svg>
      <span className="font-display text-[1.05rem] font-medium tracking-[0.16em] text-ink uppercase">Practice Desk</span>
    </span>
  )
}
