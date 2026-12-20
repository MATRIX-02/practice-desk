import { mondayOf } from './dates'
import type { Schedule } from './schedule'
import { computeStreak } from './streak'
import { taskSubtopic } from './topics'
import type { Attempt, DateKey, Review, Session, Task, TaskState } from './types'

export interface Window {
  from: DateKey | null
  to: DateKey | null
}

export const inWindow = (d: DateKey | null | undefined, w: Window) => !!d && (!w.from || d >= w.from) && (!w.to || d <= w.to)

export interface Ratio {
  num: number
  den: number
}
export const pct = (r: Ratio) => (r.den === 0 ? null : r.num / r.den)

export interface ReportInput {
  today: DateKey
  window: Window
  workbookTasks: Task[] // the 720 original blocks
  planTasks: Task[] // tasks assigned in the active plan
  allTasks: Map<string, Task>
  states: Record<string, TaskState | undefined>
  attempts: Attempt[]
  sessions: Session[]
  reviews: Review[]
  schedule: Schedule
  templateDays: number // 240
}

export interface TopicRow {
  topic: string
  assigned: number
  completed: number
  remaining: number
  lastStudied: DateKey | null
  dueReviews: number
  seconds: number
  nextTaskId: string | null
  attempts: number
  helpAttempts: number
  rubric?: Ratio
  evidence?: number
}

export interface PatternRow {
  pattern: string
  assigned: number
  completed: number
  attempts: number
  uniqueProblems: number
  independentLatest: number
  helpAttempts: number
}

export interface Report {
  curriculum: { blocks: Ratio; days: Ratio }
  activePlan: Ratio
  independentRate: Ratio
  firstAttempt: Ratio
  studySeconds: number
  plannedMinutes: number
  reviewLoad: { total: number; byTopic: { topic: string; count: number }[]; byMistake: { type: string; count: number }[] }
  consistency: Ratio & { current: number; longest: number }
  topics: TopicRow[]
  patterns: PatternRow[]
  weekly: { week: DateKey; plannedMinutes: number; loggedSeconds: number }[]
  recentMistakes: Attempt[]
  weakAreas: { key: string; text: string; sample: number; verdict: boolean }[]
}

/**
 * Report metrics with explicit denominators (Website-Prompt.md §10).
 * Workload uses scheduled dates, hours use session dates and coding outcomes use attempt dates.
 * Curriculum and active-plan progress are lifetime figures and are labelled as such in the UI.
 */
export function buildReport(r: ReportInput): Report {
  const { states, window: w, today } = r
  const done = (id: string) => states[id]?.status === 'done'

  // Curriculum progress (lifetime)
  const blocksDone = r.workbookTasks.filter((t) => done(t.id)).length
  const byDay = new Map<number, Task[]>()
  for (const t of r.workbookTasks) if (t.day !== undefined) byDay.set(t.day, [...(byDay.get(t.day) ?? []), t])
  let daysDone = 0
  for (const ts of byDay.values()) if (ts.every((t) => done(t.id))) daysDone++

  // Active plan progress (lifetime)
  const planDone = r.planTasks.filter((t) => done(t.id)).length

  // Coding outcomes by attempt date within the window
  const coding = r.attempts.filter((a) => (a.kind ?? 'coding') === 'coding' && inWindow(a.localDate, w)).sort((a, b) => a.createdAt - b.createdAt)
  const first = new Map<string, Attempt>()
  const latest = new Map<string, Attempt>()
  for (const a of coding) {
    if (!first.has(a.problemId)) first.set(a.problemId, a)
    latest.set(a.problemId, a)
  }
  const distinct = first.size
  const independentLatest = [...latest.values()].filter((a) => a.result === 'independent').length
  const firstOk = [...first.values()].filter((a) => a.result === 'independent').length

  // Time
  const sessionsIn = r.sessions.filter((s) => inWindow(s.localDate, w))
  const studySeconds = sessionsIn.reduce((s, x) => s + x.seconds, 0)
  let plannedMinutes = 0
  for (const [date, ids] of r.schedule.byDate) {
    if (!inWindow(date, w)) continue
    plannedMinutes += ids.reduce((s, id) => s + (r.allTasks.get(id)?.minutes ?? 0), 0)
  }

  // Review load: open items due today or overdue
  const openDue = r.reviews.filter((x) => x.state === 'open' && x.dueDate <= today)
  const countBy = (keyOf: (x: Review) => string) => {
    const m = new Map<string, number>()
    for (const x of openDue) m.set(keyOf(x), (m.get(keyOf(x)) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }

  // Consistency
  const streak = computeStreak(r.schedule, states, today)

  // Topic rows (assigned = tasks in the active plan by primary topic)
  const topicMap = new Map<string, TopicRow>()
  const row = (topic: string) => {
    if (!topicMap.has(topic)) topicMap.set(topic, { topic, assigned: 0, completed: 0, remaining: 0, lastStudied: null, dueReviews: 0, seconds: 0, nextTaskId: null, attempts: 0, helpAttempts: 0 })
    return topicMap.get(topic)!
  }
  for (const t of [...r.planTasks].sort((a, b) => a.order - b.order)) {
    const x = row(t.topic)
    x.assigned++
    const s = states[t.id]
    if (s?.status === 'done') {
      x.completed++
      if (s.completedLocalDate && (!x.lastStudied || s.completedLocalDate > x.lastStudied)) x.lastStudied = s.completedLocalDate
    } else if (!x.nextTaskId) x.nextTaskId = t.id
  }
  for (const s of sessionsIn) {
    const t = r.allTasks.get(s.taskId)
    if (t) row(t.topic).seconds += s.seconds
  }
  for (const a of r.attempts.filter((a) => inWindow(a.localDate, w))) {
    const t = r.allTasks.get(a.taskId)
    if (!t) continue
    const x = row(t.topic)
    x.attempts++
    if (a.result !== 'independent') x.helpAttempts++
    if (!x.lastStudied || a.localDate > x.lastStudied) x.lastStudied = a.localDate
    if (a.rubric) {
      const vals = Object.values(a.rubric)
      x.rubric = { num: (x.rubric?.num ?? 0) + vals.filter(Boolean).length, den: (x.rubric?.den ?? 0) + vals.length }
    }
  }
  for (const rv of openDue) {
    const t = r.allTasks.get(rv.taskId)
    if (t) row(t.topic).dueReviews++
  }
  for (const t of r.planTasks) {
    if (t.kind === 'build' && states[t.id]?.evidenceUrl) row(t.topic).evidence = (row(t.topic).evidence ?? 0) + 1
  }
  for (const x of topicMap.values()) x.remaining = x.assigned - x.completed

  // DSA patterns
  const pmap = new Map<string, PatternRow & { problems: Set<string> }>()
  const prow = (p: string) => {
    if (!pmap.has(p)) pmap.set(p, { pattern: p, assigned: 0, completed: 0, attempts: 0, uniqueProblems: 0, independentLatest: 0, helpAttempts: 0, problems: new Set() })
    return pmap.get(p)!
  }
  for (const t of r.planTasks) {
    if (t.topic !== 'Data structures and algorithms' || !t.pattern) continue
    const x = prow(t.pattern)
    x.assigned++
    if (done(t.id)) x.completed++
  }
  for (const a of coding) {
    const t = r.allTasks.get(a.taskId)
    const p = t?.pattern
    if (!p) continue
    const x = prow(p)
    x.attempts++
    x.problems.add(a.problemId)
    if (a.result !== 'independent') x.helpAttempts++
  }
  for (const a of latest.values()) {
    const p = r.allTasks.get(a.taskId)?.pattern
    if (p && a.result === 'independent') prow(p).independentLatest++
  }
  const patterns = [...pmap.values()].map(({ problems, ...x }) => ({ ...x, uniqueProblems: problems.size }))

  // Weekly planned vs logged
  const weeks = new Map<DateKey, { plannedMinutes: number; loggedSeconds: number }>()
  const wk = (d: DateKey) => {
    const m = mondayOf(d)
    if (!weeks.has(m)) weeks.set(m, { plannedMinutes: 0, loggedSeconds: 0 })
    return weeks.get(m)!
  }
  for (const [date, ids] of r.schedule.byDate) if (inWindow(date, w) && date <= (w.to ?? today)) wk(date).plannedMinutes += ids.reduce((s, id) => s + (r.allTasks.get(id)?.minutes ?? 0), 0)
  for (const s of sessionsIn) wk(s.localDate).loggedSeconds += s.seconds
  const weekly = [...weeks.entries()].map(([week, v]) => ({ week, ...v })).sort((a, b) => a.week.localeCompare(b.week))

  // Weak areas with sample size; no verdict under 3 relevant attempts.
  const weakAreas: Report['weakAreas'] = []
  const groups = new Map<string, Attempt[]>()
  for (const a of r.attempts.filter((a) => inWindow(a.localDate, w))) {
    const t = r.allTasks.get(a.taskId)
    if (!t) continue
    const key = taskSubtopic(t) ?? t.topic
    groups.set(key, [...(groups.get(key) ?? []), a])
  }
  for (const [key, list] of groups) {
    const help = list.filter((a) => a.result !== 'independent').length
    if (help === 0) continue
    const verdict = list.length >= 3
    weakAreas.push({
      key,
      sample: list.length,
      verdict,
      text: verdict
        ? `Needed help on ${help} of ${list.length} ${key} attempts (n = ${list.length}).`
        : `Needed help on ${help} of ${list.length} ${key} attempt${list.length === 1 ? '' : 's'}. Too few attempts for a verdict (n = ${list.length}, need 3).`,
    })
  }
  weakAreas.sort((a, b) => Number(b.verdict) - Number(a.verdict) || b.sample - a.sample)

  const recentMistakes = r.attempts
    .filter((a) => a.result !== 'independent' && inWindow(a.localDate, w))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 12)

  return {
    curriculum: { blocks: { num: blocksDone, den: r.workbookTasks.length }, days: { num: daysDone, den: r.templateDays } },
    activePlan: { num: planDone, den: r.planTasks.length },
    independentRate: { num: independentLatest, den: distinct },
    firstAttempt: { num: firstOk, den: distinct },
    studySeconds,
    plannedMinutes,
    reviewLoad: {
      total: openDue.length,
      byTopic: countBy((x) => x.topic ?? 'Other').map(([topic, count]) => ({ topic, count })),
      byMistake: countBy((x) => x.mistakeType || 'Unlabelled').map(([type, count]) => ({ type, count })),
    },
    consistency: { num: streak.completedOnTime, den: streak.endedScheduled, current: streak.current, longest: streak.longest },
    topics: [...topicMap.values()].sort((a, b) => b.assigned - a.assigned),
    patterns: patterns.sort((a, b) => b.assigned - a.assigned),
    weekly,
    recentMistakes,
    weakAreas,
  }
}
