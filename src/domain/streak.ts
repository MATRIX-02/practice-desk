import { addDays } from './dates'
import { requiredOn, type Schedule } from './schedule'
import type { DateKey, TaskState } from './types'

export interface StreakResult {
  current: number
  longest: number
  /** True when today's scheduled work is still open and the current streak is carried from yesterday. */
  pendingToday: boolean
  /** Scheduled study dates that have ended (< today), for the consistency denominator. */
  endedScheduled: number
  completedOnTime: number
  qualifyingDates: DateKey[]
}

/**
 * A scheduled study date qualifies when every required task for that date was completed on or
 * before that local date. Rest days (no required work, or not a study weekday) are skipped and
 * neither extend nor break the streak. Late completion never backdates a streak.
 * Today counts if it already qualifies; otherwise the streak carried from earlier dates stays
 * visible until today ends.
 */
export function computeStreak(s: Schedule, states: Record<string, TaskState | undefined>, today: DateKey): StreakResult {
  const scheduled = new Set<DateKey>()
  for (const d of s.byDate.keys()) scheduled.add(d)
  for (const d of s.frozen.keys()) scheduled.add(d)
  const dates = [...scheduled]
    .filter((d) => d <= today && s.plan.studyDays.includes(new Date(d + 'T00:00:00Z').getUTCDay()) && requiredOn(s, d).length > 0)
    .sort()

  const qualifies = (d: DateKey) =>
    requiredOn(s, d).every((id) => {
      const st = states[id]
      return st?.status === 'done' && !!st.completedLocalDate && st.completedLocalDate <= d
    })

  let longest = 0
  let run = 0
  let endedScheduled = 0
  let completedOnTime = 0
  const qualifyingDates: DateKey[] = []
  for (const d of dates) {
    const ok = qualifies(d)
    if (d < today) endedScheduled++
    if (ok) {
      qualifyingDates.push(d)
      if (d < today) completedOnTime++
      run++
      longest = Math.max(longest, run)
    } else if (d < today) {
      run = 0
    }
    // An unfinished today neither breaks nor extends: the loop simply ends.
  }
  const todayScheduled = dates[dates.length - 1] === today
  const pendingToday = todayScheduled && !qualifies(today)
  return { current: run, longest, pendingToday, endedScheduled, completedOnTime, qualifyingDates }
}

/** Seconds of logged activity per local date (heatmap source). Includes optional Sunday work. */
export function activityByDate(
  sessions: { localDate: DateKey; seconds: number }[],
  completions: { localDate: DateKey }[],
  attempts: { localDate: DateKey }[],
): Map<DateKey, { seconds: number; completions: number; attempts: number }> {
  const m = new Map<DateKey, { seconds: number; completions: number; attempts: number }>()
  const get = (d: DateKey) => {
    if (!m.has(d)) m.set(d, { seconds: 0, completions: 0, attempts: 0 })
    return m.get(d)!
  }
  for (const s of sessions) get(s.localDate).seconds += s.seconds
  for (const c of completions) get(c.localDate).completions++
  for (const a of attempts) get(a.localDate).attempts++
  return m
}

export function lastNDates(today: DateKey, n: number): DateKey[] {
  const out: DateKey[] = []
  for (let i = n - 1; i >= 0; i--) out.push(addDays(today, -i))
  return out
}
