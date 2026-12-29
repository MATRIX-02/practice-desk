import type { AuraId } from '../domain/power'
import { cx } from '../ui/ui'

/** The drawing alone, 48 × 48, for use inside another picture. Set `data-aura` on its parent. */
export const FlameShape = () => (
  <>
    <path className="flame-0" d="M25 1c1 7-2 10-6 14-1-3-1-5-3-7-1 7-10 12-10 23C6 41 14 47 24 47s18-6 18-16c0-6-3-10-6-13 0 3-1 5-3 6 1-9-2-17-8-23Z" />
    <path className="flame-1" d="M25 12c0 6-3 8-6 12-1-2-2-3-3-4-1 4-5 7-5 13 0 7 6 11 13 11s13-4 13-11c0-4-2-7-4-9-1 2-1 3-3 4 0-6-1-12-5-16Z" />
    <path className="flame-2" d="M25 24c0 4-3 5-4 8-1-1-2-2-2-3-1 2-3 4-3 7 0 4 3 7 8 7s8-3 8-7c0-2-1-4-2-6-1 1-1 2-2 2 0-3-1-6-3-8Z" />
  </>
)

/** The streak's fire at icon size. Its colours come from the tier (`data-aura`, see styles.css). */
export function Flame({ aura, size = 22, className }: { aura: AuraId; size?: number; className?: string }) {
  return (
    <svg className={cx('flame', className)} data-aura={aura} width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <FlameShape />
    </svg>
  )
}
