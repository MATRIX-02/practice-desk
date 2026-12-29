import { useEffect, useRef, useState } from 'react'
import { gateArt, hunterArt } from '../art/files'
import { usePlayer } from '../hunter/usePlayer'
import type { RankId } from '../domain/game'
import type { AuraTier } from '../domain/power'
import { RankBadge } from './PlayerCard'

interface Feat {
  key: string
  title: string
  from?: string | number
  to?: string | number
  note: string
  rank?: RankId
}

/**
 * The windows that open by themselves: a day cleared, a level, a rank, a hotter fire. They only ever
 * report a change in saved progress, never block a click, and close on their own.
 */
export function Feats() {
  const me = usePlayer()
  const last = useRef({ xp: me.xp, level: me.level, rank: me.rank, days: me.days, aura: me.aura as AuraTier, fullDays: me.fullDays })
  const [queue, setQueue] = useState<Feat[]>([])
  useEffect(() => {
    const was = last.current
    last.current = { xp: me.xp, level: me.level, rank: me.rank, days: me.days, aura: me.aura, fullDays: me.fullDays }
    if (me.xp <= was.xp) return
    const more: Feat[] = []
    const key = me.xp + '-'
    if (me.fullDays > was.fullDays && me.days > was.days)
      more.push({ key: key + 'day', title: 'Day cleared', note: me.aura.id !== was.aura.id ? `${me.days} day streak. Your fire is now ${me.aura.name}.` : `${me.days} day streak, +20 XP bonus.` })
    if (me.rank.id !== was.rank.id) more.push({ key: key + 'rank', title: 'Rank up', rank: me.rank.id, note: `Level ${me.level}. ${me.nextRank ? `Rank ${me.nextRank.id} starts at level ${me.nextRank.level}.` : 'There is no rank above this one.'}` })
    else if (me.level > was.level) more.push({ key: key + 'level', title: 'Level up', from: was.level, to: me.level, note: `${me.need} XP to the next level.` })
    if (more.length) setQueue((q) => [...q, ...more])
  }, [me])
  const feat = queue[0]
  useEffect(() => {
    if (!feat) return
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 3000)
    return () => clearTimeout(t)
  }, [feat])
  return (
    <div className="feats" role="status">
      {feat && (
        <div key={feat.key} className="feat">
          <div className="win feat-win">
            <img src={feat.title === 'Day cleared' ? gateArt('clear').small : hunterArt(me.stage.id).small} alt="" />
            {feat.rank && <RankBadge rank={feat.rank} size={84} />}
            <div>
              <p className="display feat-title">{feat.title}</p>
              {feat.to !== undefined && <p className="feat-step"><span>{feat.from}</span><span className="sr-only">to</span><i aria-hidden /><span>{feat.to}</span></p>}
              <p className="font-medium text-ink-2">{feat.note}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
