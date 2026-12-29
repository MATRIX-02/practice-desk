import { Pause, Play } from 'lucide-react'
import { cx } from '../ui/ui'
import { gateArt, sceneArt, type GateLook, type Place } from './files'
import { LivingPicture } from './LivingPicture'
import { setStill, useStill } from './motion'

/** Which part of each painting to keep when the page is a different shape. */
const KEEP: Partial<Record<Place, readonly [number, number]>> = { training: [0.75, 0.3], log: [0.5, 0.3], tower: [0.5, 0.3], gate: [0.5, 0.25] }

/** The painting at the top of a page: a place, or the gate of the task the page is about. It runs under the menu and melts into the page. */
export function Scene({ place, gate, className }: { place: Place; gate?: GateLook; className?: string }) {
  return (
    <div className={cx('scene', className)} data-place={gate ? 'gate-of-task' : place} aria-hidden>
      <LivingPicture picture={gate ? gateArt(gate) : sceneArt(place)} at={gate ? undefined : KEEP[place]} />
    </div>
  )
}

/** The gate behind a task, painted for its kind of work. The card it sits in decides the crop. */
export function GatePicture({ look, className }: { look: GateLook; className?: string }) {
  const { full, small } = gateArt(look)
  return <img className={cx('gate-art', className)} data-look={look} src={small} srcSet={`${small} 720w, ${full} 1344w`} sizes="(width < 48rem) 100vw, 760px" alt="" draggable={false} decoding="async" loading="lazy" />
}

/** Stops everything in the pictures that moves by itself. */
export function PauseArt({ className }: { className?: string }) {
  const still = useStill()
  const label = still ? 'Play the artwork' : 'Pause the artwork'
  return (
    <button type="button" className={cx('btn btn-icon btn-scene', className)} aria-label={label} title={label} onClick={() => setStill(!still)}>
      {still ? <Play size={17} fill="currentColor" aria-hidden className="ml-0.5" /> : <Pause size={17} fill="currentColor" aria-hidden />}
    </button>
  )
}
