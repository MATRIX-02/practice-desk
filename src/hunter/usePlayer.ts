import { useMemo } from 'react'
import { useApp } from '../data/AppData'
import { nextRank, rankFor, statsFrom, weaponOf } from '../domain/game'
import { auraFor, levelFor, nextAura, nextStage, stageFor, totalXp } from '../domain/power'
import { computeStreak } from '../domain/streak'
import { milestoneOf } from '../domain/topics'

/** The learner as a hunter: how strong they are, what they carry and how hot their streak burns. */
export function usePlayer() {
  const { schedule, states, today, taskById, attempts } = useApp()
  const streak = useMemo(() => (schedule ? computeStreak(schedule, states, today) : null), [schedule, states, today])
  const fullDays = streak?.qualifyingDates.length ?? 0
  const xp = useMemo(() => totalXp(taskById, states, attempts, fullDays), [taskById, states, attempts, fullDays])
  const days = streak?.current ?? 0
  const level = levelFor(xp)
  const stage = stageFor(level.level)
  return {
    xp,
    ...level,
    fullDays,
    rank: rankFor(level.level),
    nextRank: nextRank(level.level),
    stage,
    weapon: weaponOf(stage.id),
    nextStage: nextStage(level.level),
    streak,
    days,
    aura: auraFor(days),
    nextAura: nextAura(days),
  }
}
export type Player = ReturnType<typeof usePlayer>

/** The bosses: one for each part of the project, beaten when all its builds are done. */
export function useBosses() {
  const { planTasks, states } = useApp()
  return useMemo(() => {
    const open = new Map<string, boolean>()
    for (const t of planTasks) {
      if (t.kind !== 'build' || t.origin !== 'workbook') continue
      const boss = milestoneOf(t)
      open.set(boss, !!open.get(boss) || states[t.id]?.status !== 'done')
    }
    return { total: open.size, beaten: [...open.values()].filter((left) => !left).length }
  }, [planTasks, states])
}

/** The six stats, each a count of something the learner really did. */
export function useStats() {
  const { planTasks, taskById, states, reviews, attempts } = useApp()
  const longestStreak = usePlayer().streak?.longest ?? 0
  return useMemo(() => statsFrom({ planTasks, taskById, states, reviews, attempts, longestStreak }), [planTasks, taskById, states, reviews, attempts, longestStreak])
}
