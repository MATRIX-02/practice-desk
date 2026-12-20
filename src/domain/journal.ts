import type { Attempt, DateKey, JournalEntry, Session, TaskState } from './types'

export type DayLog = {
  completed: Set<string>
  attempts: Attempt[]
  events: JournalEntry[]
  seconds: number
  time: Map<string, number>
}

export function emptyLog(): DayLog {
  return { completed: new Set(), attempts: [], events: [], seconds: 0, time: new Map() }
}

export function journalDays(states: Record<string, TaskState>, attempts: Attempt[], sessions: Session[], events: JournalEntry[]) {
  const map = new Map<DateKey, DayLog>()
  const get = (date: string) => {
    if (!map.has(date)) map.set(date, emptyLog())
    return map.get(date)!
  }
  for (const e of events) {
    const day = get(e.localDate)
    day.events.push(e)
    if (e.kind === 'completion') day.completed.add(e.taskId)
  }
  // Older accounts have task history but no separate journal events.
  for (const [id, s] of Object.entries(states)) {
    if (s.completedLocalDate && s.status === 'done') get(s.completedLocalDate).completed.add(id)
    for (const item of s.history ?? []) {
      if (item.to === 'done') get(item.localDate).completed.add(id)
      if (item.from === 'done') get(item.localDate).completed.delete(id)
    }
  }
  for (const a of attempts) get(a.localDate).attempts.push(a)
  for (const s of sessions) {
    const day = get(s.localDate)
    day.seconds += s.seconds
    day.time.set(s.taskId, (day.time.get(s.taskId) ?? 0) + s.seconds)
  }
  return map
}
