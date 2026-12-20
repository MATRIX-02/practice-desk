import type { DateKey, DayStatus, TaskState, TaskStatus } from './types'

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  started: 'Started',
  revisit: 'Revisit',
  done: 'Done',
}

export interface DayProgress {
  status: DayStatus
  done: number
  total: number
}

/**
 * Derive a day's status from its required tasks (Website-Prompt.md §5):
 * all Done → Done; else any unresolved Revisit → Revisit; else any activity → Started; else To do.
 * Deferred tasks remain incomplete. Optional extra work is not passed in, so it cannot finish a day.
 */
export function dayProgress(requiredIds: string[], states: Record<string, TaskState | undefined>): DayProgress {
  const total = requiredIds.length
  let done = 0
  let revisit = false
  let activity = false
  for (const id of requiredIds) {
    const s = states[id]
    if (!s) continue
    if (s.status === 'done') done++
    if (s.status === 'revisit') revisit = true
    if (s.status !== 'todo' || (s.history?.length ?? 0) > 0 || !!s.notes) activity = true
  }
  let status: DayStatus = 'todo'
  if (total > 0 && done === total) status = 'done'
  else if (revisit) status = 'revisit'
  else if (activity || done > 0) status = 'started'
  return { status, done, total }
}

export interface ToggleResult {
  next: TaskState
  undo: TaskState
}

/**
 * Check or uncheck a task. Checking stamps the completion with the local date; unchecking
 * reverses completion but keeps the history entry. Idempotent: checking a done task changes nothing.
 */
export function toggleTask(prev: TaskState | undefined, checked: boolean, now: number, localDate: DateKey, opId: string): ToggleResult | null {
  const base: TaskState = prev ?? { status: 'todo' }
  if (checked && base.status === 'done') return null
  if (!checked && base.status !== 'done') return null
  const history = [...(base.history ?? []), { at: now, from: base.status, to: (checked ? 'done' : 'started') as TaskStatus, localDate }].slice(-50)
  const lastDone = [...(base.history ?? [])].reverse().find((h) => h.to === 'done')
  const restored: TaskStatus = lastDone?.from === 'revisit' ? 'revisit' : 'started'
  const next: TaskState = checked
    ? { ...base, status: 'done', completedAt: now, completedLocalDate: localDate, history, lastOpId: opId, deferred: false }
    : { ...base, status: restored, completedAt: null, completedLocalDate: null, history: history.map((h, i) => (i === history.length - 1 ? { ...h, to: restored } : h)), lastOpId: opId }
  return { next, undo: base }
}

export function setStatus(prev: TaskState | undefined, status: TaskStatus, now: number, localDate: DateKey, opId: string): TaskState {
  const base: TaskState = prev ?? { status: 'todo' }
  if (base.status === status) return base
  const history = [...(base.history ?? []), { at: now, from: base.status, to: status, localDate }].slice(-50)
  const done = status === 'done'
  return {
    ...base,
    status,
    history,
    lastOpId: opId,
    completedAt: done ? now : null,
    completedLocalDate: done ? localDate : null,
  }
}
