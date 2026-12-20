import { RETRY_DAYS } from './reviews'
import { addDays, diffDays, mondayOf, weekday } from './dates'
import type { DateKey, Plan, PlanDay, Review, Task, TaskState } from './types'

export interface Schedule {
  /** Current home date → task IDs (moved tasks appear at their new date). */
  byDate: Map<DateKey, string[]>
  /** Task → current home date. */
  dateOf: Map<string, DateKey>
  /** Dates whose assignment is frozen history. */
  frozen: Map<DateKey, PlanDay>
  /** Minutes over the daily budget when a single indivisible task is longer than the budget. */
  overBudget: Map<DateKey, number>
  studyDates: DateKey[]
  finishDate: DateKey | null
  plan: Plan
}

export interface ScheduleInput {
  today?: DateKey
  reviews?: Review[]
  tasks: Task[]
  plan: Plan
  frozenDays?: PlanDay[]
  states?: Record<string, TaskState | undefined>
}

const MAX_DAYS = 365 * 6

export function isStudyDay(plan: Plan, date: DateKey): boolean {
  return plan.studyDays.includes(weekday(date)) && !plan.pausedDates.includes(date)
}

/**
 * Build the schedule. Pure and deterministic:
 * 1. Frozen (historical) dates keep exactly the tasks they had.
 * 2. Explicitly moved tasks sit on their target date.
 * 3. Everything else is packed in original plan order onto study days from the
 *    rebase date (or start date), never splitting a task and never reordering.
 * With the template, Mon–Sat and 150 minutes this reproduces the workbook dates exactly.
 */
export function buildSchedule(input: ScheduleInput): Schedule {
  const { tasks, plan, frozenDays = [], states = {} } = input
  if (plan.adaptive && input.today) return adaptiveSchedule(input, input.today)
  const byDate = new Map<DateKey, string[]>()
  const dateOf = new Map<string, DateKey>()
  const frozen = new Map<DateKey, PlanDay>()
  const overBudget = new Map<DateKey, number>()
  const minutesOf = new Map(tasks.map((t) => [t.id, t.minutes]))
  const place = (date: DateKey, id: string) => {
    if (!byDate.has(date)) byDate.set(date, [])
    byDate.get(date)!.push(id)
    dateOf.set(id, date)
  }

  for (const fd of frozenDays) if (fd.frozen) frozen.set(fd.date, fd)

  // 1. frozen history
  for (const [date, fd] of [...frozen.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (const id of fd.taskIds) {
      const moved = states[id]?.movedTo
      if (moved && moved !== date) continue // shown at its new date; still required here for history
      if (!dateOf.has(id)) place(date, id)
    }
  }
  // 2. explicit moves
  const movedMinutes = new Map<DateKey, number>()
  for (const t of tasks) {
    const moved = states[t.id]?.movedTo
    if (moved && !dateOf.has(t.id)) {
      place(moved, t.id)
      movedMinutes.set(moved, (movedMinutes.get(moved) ?? 0) + t.minutes)
    }
  }
  // 3. pack the rest
  const rebase = plan.rebaseDate || plan.startDate
  const queue = tasks.filter((t) => {
    if (dateOf.has(t.id)) return false
    const s = states[t.id]
    // Work credited before the rebase date is history; it is not re-packed into the future.
    if (plan.rebaseDate && s?.status === 'done' && s.completedLocalDate && s.completedLocalDate < plan.rebaseDate) return false
    return true
  })
  let qi = 0
  let date = rebase
  let guard = 0
  while (qi < queue.length && guard++ < MAX_DAYS) {
    if (isStudyDay(plan, date) && !frozen.has(date)) {
      let remaining = plan.dailyMinutes - (movedMinutes.get(date) ?? 0)
      let placed = 0
      while (qi < queue.length) {
        const m = minutesOf.get(queue[qi].id) ?? queue[qi].minutes
        if (m <= remaining) {
          place(date, queue[qi].id)
          remaining -= m
          qi++
          placed++
        } else if (placed === 0 && remaining === plan.dailyMinutes) {
          // A single task longer than the budget cannot be split without a real boundary.
          place(date, queue[qi].id)
          overBudget.set(date, m - remaining)
          qi++
          break
        } else break
      }
    }
    date = addDays(date, 1)
  }

  const studyDates = [...byDate.keys()].filter((d) => plan.studyDays.includes(weekday(d))).sort()
  const all = [...byDate.keys()].sort()
  return { byDate, dateOf, frozen, overBudget, studyDates, finishDate: all.length ? all[all.length - 1] : null, plan }
}

/** Tasks that were required on a date. For frozen history this includes tasks later moved away. */
export function requiredOn(s: Schedule, date: DateKey): string[] {
  const f = s.frozen.get(date)
  if (f) return f.taskIds
  return s.byDate.get(date) ?? []
}

/** Tasks to show on a date: what is required plus anything moved in. */
export function tasksOn(s: Schedule, date: DateKey): string[] {
  const req = requiredOn(s, date)
  const extra = (s.byDate.get(date) ?? []).filter((id) => !req.includes(id))
  return [...req, ...extra]
}

export function minutesOn(s: Schedule, date: DateKey, taskById: Map<string, Task>): number {
  return (s.byDate.get(date) ?? []).reduce((sum, id) => sum + (taskById.get(id)?.minutes ?? 0), 0)
}

/** 1-based plan week for a date. */
export function planWeek(plan: Plan, date: DateKey): number {
  return Math.floor(diffDays(date, mondayOf(plan.startDate)) / 7) + 1
}

/** 1-based study-day index (only dates that carry study work on a study weekday). */
export function studyDayNumber(s: Schedule, date: DateKey): number | null {
  const i = s.studyDates.indexOf(date)
  return i === -1 ? null : i + 1
}

/**
 * Freeze every past date (< today) that is not frozen yet, so that any following change to
 * the plan only affects the future. Returns the PlanDay records to write.
 */
export function pastDaysToFreeze(s: Schedule, today: DateKey): PlanDay[] {
  const out: PlanDay[] = []
  for (const [date, ids] of s.byDate) {
    if (date >= today || s.frozen.has(date) || ids.length === 0) continue
    out.push({ date, taskIds: [...ids], frozen: true })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export interface ScheduleChange {
  taskId: string
  from: DateKey | null
  to: DateKey | null
}

export interface ScheduleDiff {
  targetMinutes?: number
  moved: ScheduleChange[]
  removed: string[]
  added: string[]
  weeks: { week: DateKey; oldMinutes: number; newMinutes: number }[]
  oldFinish: DateKey | null
  newFinish: DateKey | null
  pastChanged: boolean
}

/** Compare two schedules for a preview. Weeks are keyed by their Monday. */
export function diffSchedules(a: Schedule, b: Schedule, taskById: Map<string, Task>, today: DateKey): ScheduleDiff {
  const moved: ScheduleChange[] = []
  const removed: string[] = []
  const added: string[] = []
  for (const [id, from] of a.dateOf) {
    const to = b.dateOf.get(id) ?? null
    if (to === null) removed.push(id)
    else if (to !== from) moved.push({ taskId: id, from, to })
  }
  for (const id of b.dateOf.keys()) if (!a.dateOf.has(id)) added.push(id)
  const weekMap = new Map<DateKey, { oldMinutes: number; newMinutes: number }>()
  const add = (s: Schedule, key: 'oldMinutes' | 'newMinutes') => {
    for (const [date, ids] of s.byDate) {
      const w = mondayOf(date)
      if (!weekMap.has(w)) weekMap.set(w, { oldMinutes: 0, newMinutes: 0 })
      weekMap.get(w)![key] += ids.reduce((sum, id) => sum + (taskById.get(id)?.minutes ?? 0), 0)
    }
  }
  add(a, 'oldMinutes')
  add(b, 'newMinutes')
  const weeks = [...weekMap.entries()]
    .filter(([, v]) => v.oldMinutes !== v.newMinutes)
    .map(([week, v]) => ({ week, ...v }))
    .sort((x, y) => x.week.localeCompare(y.week))
  const pastChanged = moved.some((m) => (m.from !== null && m.from < today) || (m.to !== null && m.to < today))
  moved.sort((x, y) => (x.from ?? '').localeCompare(y.from ?? ''))
  return { moved, removed, added, weeks, oldFinish: a.finishDate, newFinish: b.finishDate, pastChanged }
}

/** Finish date for a template plan starting on a Monday with given settings (for onboarding preview). */
export function previewFinish(tasks: Task[], plan: Plan): DateKey | null {
  return buildSchedule({ tasks, plan }).finishDate
}

// Replay each study day's opening queue, then project the remaining queue once.
// A check made today takes effect tomorrow, so finishing a block never turns
// today's checklist into an endless feed. Explicit moves reserve capacity first.
function adaptiveSchedule({ plan, tasks, frozenDays = [], states = {}, reviews = [] }: ScheduleInput, today: DateKey): Schedule {
  const byDate = new Map<DateKey, string[]>()
  const dateOf = new Map<string, DateKey>()
  const frozen = new Map<DateKey, PlanDay>()
  const overBudget = new Map<DateKey, number>()
  const minutes = new Map(tasks.map(t => [t.id, t.minutes]))
  for (const day of frozenDays) {
    if (!day.frozen || day.date >= today) continue
    frozen.set(day.date, day)
    byDate.set(day.date, [...day.taskIds])
    for (const id of day.taskIds) if ((dateOf.get(id) ?? '') < day.date) dateOf.set(id, day.date)
  }

  const retries = new Map(reviews.filter(r => r.state === 'open' && r.stage === 'retry' && !r.optional)
    .map(r => [r.taskId, r]))
  const pins = new Map<DateKey, string[]>()
  for (const task of tasks) {
    const date = states[task.id]?.movedTo
    if (!date || frozen.has(date)) continue
    const state = states[task.id]
    if (state?.status === 'done' && (!state.completedLocalDate || state.completedLocalDate < date)) continue
    pins.set(date, [...(pins.get(date) ?? []), task.id])
  }
  const start = plan.rebaseDate || plan.startDate
  const scheduled = new Set<string>()
  const opening = (id: string, date: DateKey) => {
    const s = states[id]
    if (scheduled.has(id)) return false
    if (s?.status === 'done' && (!s.completedLocalDate || s.completedLocalDate < date)) return false
    if (s?.movedTo && date <= s.movedTo) return false
    const retry = retries.get(id)
    return !retry || date <= addDays(retry.dueDate, -RETRY_DAYS) || date >= retry.dueDate
  }

  // Historical assignments can repeat after a miss. Only the last assignment
  // is actionable. Future work has a single home, including past-due retries.
  function assign(date: DateKey, ids: string[]) {
    if (!ids.length) return
    byDate.set(date, ids)
    for (const id of ids) {
      dateOf.set(id, date)
      if (date >= today) scheduled.add(id)
    }
    const over = ids.reduce((sum, id) => sum + (minutes.get(id) ?? 0), 0) - plan.dailyMinutes
    if (over > 0) overBudget.set(date, over)
  }

  for (const [date, ids] of pins) if (date < start || !isStudyDay(plan, date)) assign(date, ids)
  let remaining = tasks
  const end = addDays(today > start ? today : start, Math.max(MAX_DAYS, 7 * tasks.length + plan.pausedDates.length + 7))
  for (let date = start; date <= end && remaining.length; date = addDays(date, 1)) {
    if (!isStudyDay(plan, date) || frozen.has(date)) continue
    if (date >= today) remaining = remaining.filter(t => !scheduled.has(t.id) && (states[t.id]?.status !== 'done' || states[t.id]?.completedLocalDate === date))
    const ids = [...(pins.get(date) ?? [])]
    let budget = plan.dailyMinutes - ids.reduce((sum, id) => sum + (minutes.get(id) ?? 0), 0)
    const due = (t: Task) => {
      const r = retries.get(t.id)
      return r && r.dueDate <= date
    }
    const queue = retries.size ? [...remaining.filter(due), ...remaining.filter(t => !due(t))] : remaining
    for (const task of queue) {
      if (!opening(task.id, date)) continue
      if (ids.length && task.minutes > budget) break
      ids.push(task.id)
      budget -= task.minutes
      if (budget <= 0) break
    }
    assign(date, ids)
  }
  const dates = [...byDate.keys()].sort()
  const completed = tasks.flatMap(t => states[t.id]?.status === 'done' ? [states[t.id]?.completedLocalDate ?? ''] : []).sort()
  const finishDate = [dates.at(-1) || '', completed.at(-1) || ''].sort()[1] || null
  return { plan, byDate, dateOf, frozen, overBudget, studyDates: dates.filter(d => isStudyDay(plan, d)), finishDate }
}
