import { useMemo } from 'react'
import { ArrowRight } from 'lucide-react'
import { useApp } from '../data/AppData'
import { titleLines } from '../domain/curriculum'
import { formatDate, formatMinutes } from '../domain/dates'
import { buildSchedule, diffSchedules, minutesOn, pastDaysToFreeze, type ScheduleDiff } from '../domain/schedule'
import type { DateKey, Plan, TaskState } from '../domain/types'

/** Compute the schedule that a change would produce, without writing anything. */
export function useProposal(change: { plan?: Partial<Plan>; moves?: { taskIds: string[]; to: DateKey | null } } | null): ScheduleDiff | null {
  const { plan, planTasks, frozenDays, states, schedule, today, taskById, reviews } = useApp()
  return useMemo(() => {
    if (!change || !plan || !schedule) return null
    const frozen = [...frozenDays, ...pastDaysToFreeze(schedule, today)]
    let nextPlan = plan
    let nextStates: Record<string, TaskState | undefined> = states
    if (change.plan) {
      nextPlan = { ...plan, ...change.plan, rebaseDate: change.plan.startDate && change.plan.startDate > today ? null : plan.startDate > today ? null : today }
    }
    if (change.moves) {
      nextStates = { ...states }
      for (const id of change.moves.taskIds) nextStates[id] = { ...(states[id] ?? { status: 'todo' }), movedTo: change.moves.to }
    }
    const next = buildSchedule({ tasks: planTasks, plan: nextPlan, frozenDays: frozen, states: nextStates, today, reviews })
    const diff = diffSchedules(schedule, next, taskById, today)
    if (change.moves?.to) diff.targetMinutes = minutesOn(next, change.moves.to, taskById)
    return diff
  }, [change, plan, planTasks, frozenDays, states, schedule, today, taskById, reviews])
}

export function DiffView({ diff, limit = 12 }: { diff: ScheduleDiff; limit?: number }) {
  const { taskById } = useApp()
  const noChange = diff.moved.length === 0 && diff.removed.length === 0 && diff.added.length === 0
  if (noChange) return <p className="text-sm text-ink-2">No dates change.</p>
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Tasks moving" value={String(diff.moved.length)} />
        <Stat label="Removed" value={String(diff.removed.length)} />
        <Stat label="Finish date (now)" value={diff.oldFinish ? formatDate(diff.oldFinish) : '—'} />
        <Stat label="Finish date (after)" value={diff.newFinish ? formatDate(diff.newFinish) : '—'} />
      </dl>
      {diff.pastChanged && <p className="flex items-start gap-2 rounded-sm border border-amber-rich px-3 py-2 text-ink"><span className="gold-chip shrink-0">Note</span>This change moves overdue work. Past dates keep their record; only the task's new home changes.</p>}
      {diff.weeks.length > 0 && (
        <div className="overflow-x-auto">
          <table className="table">
            <caption className="sr-only">Planned minutes per affected week</caption>
            <thead>
              <tr>
                <th>Week of</th>
                <th className="num">Old minutes</th>
                <th className="num">New minutes</th>
              </tr>
            </thead>
            <tbody>
              {diff.weeks.slice(0, 6).map((w) => (
                <tr key={w.week}>
                  <td>{formatDate(w.week, 'weekday')}</td>
                  <td className="num">{formatMinutes(w.oldMinutes)}</td>
                  <td className="num font-medium">{formatMinutes(w.newMinutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {diff.weeks.length > 6 && <p className="hint mt-1">and {diff.weeks.length - 6} more weeks.</p>}
        </div>
      )}
      <div>
        <p className="label">First tasks to move</p>
        <ul className="divide-y divide-rule rounded-sm border border-rule">
          {diff.moved.slice(0, limit).map((m) => (
            <li key={m.taskId} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate">{titleLines(taskById.get(m.taskId)?.title ?? m.taskId).head}</span>
              <span className="text-ink-3 tabular-nums">{m.from ? formatDate(m.from, 'weekday') : 'unscheduled'}</span>
              <ArrowRight size={13} aria-hidden className="text-ink-3" />
              <span className="font-medium tabular-nums">{m.to ? formatDate(m.to, 'weekday') : 'unscheduled'}</span>
            </li>
          ))}
        </ul>
        {diff.moved.length > limit && <p className="hint mt-1">and {diff.moved.length - limit} more.</p>}
        {diff.removed.length > 0 && <p className="mt-2 text-ink-2">Removed from the plan: {diff.removed.slice(0, 5).map((id) => titleLines(taskById.get(id)?.title ?? id).head).join(', ')}{diff.removed.length > 5 ? '…' : ''}</p>}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-rule px-3 py-2">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
