import type { AuraId, StageId } from '../domain/power'
import { cx } from '../ui/ui'
import { Embers } from '../art/Embers'
import { faceArt, hunterArt } from '../art/files'
import { LivingPicture } from '../art/LivingPicture'

/**
 * The hunter in their outfit, alive: one eye burns, their hair and coat lift in the wind, and the
 * learner's streak burns behind them. `aura` sets the fire's colour, and without a streak there is none.
 * A higher `surge` sets both eyes alight and makes them smile, once.
 */
export function Hunter({ stage, aura, strength = 1, surge, className }: { stage: StageId; aura: AuraId; strength?: number; surge?: number; className?: string }) {
  return (
    <div className={cx('hunter', className)} data-aura={aura} data-stage={stage} aria-hidden>
      <div key={stage} className="hunter-frame">
        <LivingPicture picture={hunterArt(stage)} at={[0.5, 0]} fire={aura === 'none' ? 0 : strength} surge={surge} />
      </div>
      <Embers />
    </div>
  )
}

/** The hunter's face, for small places. */
export function Portrait({ stage, size, className }: { stage: StageId; size: number; className?: string }) {
  return (
    <span className={cx('portrait', className)} style={{ width: size, height: size }} aria-hidden>
      <img src={faceArt(stage)} alt="" draggable={false} />
    </span>
  )
}
