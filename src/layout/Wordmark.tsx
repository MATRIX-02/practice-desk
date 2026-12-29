/** A four-pointed spark with a gate cut out of it: the mark on the bar and the app icon. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="mark shrink-0">
      <defs>
        <linearGradient id="mark-fill" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse"><stop stopColor="#5fe3ff" /><stop offset=".55" stopColor="#8fb2ff" /><stop offset="1" stopColor="#c9a6ff" /></linearGradient>
      </defs>
      <path fill="url(#mark-fill)" fillRule="evenodd" d="M24 0c1.700 13.200 9.100 21.300 24 24-14.900 2.700-22.300 10.800-24 24C22.300 34.800 14.900 26.700 0 24 14.900 21.300 22.300 13.200 24 0Zm0 15.500c-3 2-4.600 4.900-4.600 8.500v7.500h9.200V24c0-3.600-1.600-6.500-4.600-8.500Z" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap ${className}`}>
      <Mark size={30} />
      <span className="display wordmark lg:sr-only">Practice Desk</span>
    </span>
  )
}
