import { useEffect, useRef, useState } from 'react'
import { BookOpenCheck, Crosshair, Flame as FlameIcon, Hammer, Lock, RotateCcw, Swords } from 'lucide-react'
import { Flame } from '../hunter/Flame'
import { faceArt, weaponArt } from '../art/files'
import { Hunter } from '../hunter/Hunter'
import { useBosses, usePlayer, useStats, type Player } from '../hunter/usePlayer'
import { ownsWeapon, RANKS, WEAPONS, type RankId, type StatId } from '../domain/game'
import { AURAS, STAGES } from '../domain/power'
import { cx } from '../ui/ui'
import { useCount } from '../ui/motion'

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`

export function RankBadge({ rank, size = 56 }: { rank: RankId; size?: number }) {
  return (
    <span className="rank" style={{ '--size': size + 'px' } as React.CSSProperties} aria-label={`Rank ${rank}`} role="img">
      <span>{rank}</span>
    </span>
  )
}

export function XpBar({ me }: { me: Player }) {
  return (
    <div className="xp-bar" role="meter" aria-label="XP in this level" aria-valuemin={0} aria-valuemax={me.need} aria-valuenow={me.into}>
      <span style={{ '--fill': me.into / me.need } as React.CSSProperties} />
    </div>
  )
}

/** The learner's hunter, live. When something is finished their eyes catch fire and they smile. */
export function LiveHunter({ share = 1 }: { share?: number }) {
  const me = usePlayer()
  const before = useRef(me.xp)
  const [cleared, setCleared] = useState(0)
  useEffect(() => {
    const was = before.current
    before.current = me.xp
    // XP only grows when something was finished.
    if (me.xp > was) setCleared((n) => n + 1)
  }, [me.xp])
  return <Hunter stage={me.stage.id} aura={me.aura.id} strength={me.streak?.pendingToday ? 0.62 + 0.38 * share : 1} surge={cleared} />
}

/** Rank, level and streak at a glance, at the hunter's feet. */
export function PlayerHud() {
  const me = usePlayer()
  const xp = useCount(me.into)
  const { streak, aura } = me
  return (
    <section className="hud" aria-label="Streak and level">
      <RankBadge rank={me.rank.id} size={64} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3"><span className="display text-[1.6rem]">Level {me.level}</span> <span className="font-semibold whitespace-nowrap text-ink-2">{xp} / {me.need} XP</span></p>
        <XpBar me={me} />
        <p className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <span className="flex items-center gap-1.5 font-bold"><Flame aura={aura.id} size={18} /> {me.days} day streak</span>
          <span className="text-ink-2">{streak?.current ? (me.nextAura ? `${me.nextAura.name} fire in ${days(me.nextAura.from - me.days)}` : `${aura.name} fire, the last tier`) : 'Clear today to light your fire'}</span>
        </p>
      </div>
    </section>
  )
}

const STAT_ICON: Record<StatId, typeof Swords> = { power: Swords, insight: BookOpenCheck, craft: Hammer, mastery: Crosshair, recall: RotateCcw, grit: FlameIcon }

/** The six stats. Each point stands for one real thing, and the line under it says which. */
export function StatGrid() {
  const stats = useStats()
  return (
    <dl className="stats">
      {stats.map((s) => {
        const Icon = STAT_ICON[s.id]
        return (
          <div key={s.id}>
            <dt><Icon size={17} strokeWidth={2.2} aria-hidden /> {s.name}</dt>
            <dd className="stat-value">{s.value}</dd>
            <dd className="stat-note">{s.of ? `of ${s.of} ${s.counts.replace(' finished', '')}` : s.counts}</dd>
          </div>
        )
      })}
    </dl>
  )
}

/** Every weapon there is to earn. The one in hand comes with the outfit. */
export function Armoury() {
  const me = usePlayer()
  const bosses = useBosses()
  return (
    <ul className="armoury">
      {WEAPONS.map((w) => {
        const own = ownsWeapon(w, me.level, bosses), held = w.id === me.weapon.id
        return (
          <li key={w.id} className="item" data-own={own || undefined} data-held={held || undefined}>
            <span className="item-art"><img src={weaponArt(w.id)} alt="" loading="lazy" />{!own && <Lock size={17} strokeWidth={2.4} aria-label="Locked" />}</span>
            <span className="item-name">{w.name}</span>
            <span className="item-note">{held ? 'In hand' : own ? 'Earned' : w.level ? `Level ${w.level}` : bosses.total ? `Bosses ${bosses.beaten} / ${bosses.total}` : 'Beat every boss'}</span>
          </li>
        )
      })}
    </ul>
  )
}

export function Outfits() {
  const me = usePlayer()
  return (
    <ol className="outfits">
      {STAGES.map((s) => {
        const on = s.id === me.stage.id, own = me.level >= s.level
        return (
          <li key={s.id} className="item" data-own={own || undefined} data-held={on || undefined}>
            <span className="item-art"><img src={faceArt(s.id)} alt="" loading="lazy" />{!own && <Lock size={17} strokeWidth={2.4} aria-label="Locked" />}</span>
            <span className="item-name">{s.name}</span>
            <span className="item-note">{on ? 'Wearing' : own ? 'Earned' : `Level ${s.level}`}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function RankLadder() {
  const me = usePlayer()
  return (
    <ol className="ladder">
      {RANKS.map((r) => (
        <li key={r.id} data-on={me.level >= r.level || undefined} aria-current={r.id === me.rank.id || undefined}>
          <RankBadge rank={r.id} size={46} />
          <span>Level {r.level}</span>
        </li>
      ))}
    </ol>
  )
}

export function FireLadder() {
  const me = usePlayer()
  return (
    <ol className="ladder ladder-fire">
      {AURAS.slice(1).map((a) => (
        <li key={a.id} data-on={me.days >= a.from || undefined} aria-current={a.id === me.aura.id || undefined}>
          <Flame aura={a.id} size={34} className={cx(me.days < a.from && 'opacity-35 grayscale')} />
          <span className="font-semibold">{a.name}</span>
          <span>{days(a.from)}</span>
        </li>
      ))}
    </ol>
  )
}
