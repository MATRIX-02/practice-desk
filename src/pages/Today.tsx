import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Coffee, CornerDownRight, Flame, HelpCircle, Lightbulb, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { addDays, formatDate, formatMinutes, isDateKey, relativeDays } from '../domain/dates'
import { recommend } from '../domain/recommend'
import { STAGE_LABEL, RESULT_LABEL } from '../domain/reviews'
import { minutesOn, planWeek, requiredOn, studyDayNumber, tasksOn } from '../domain/schedule'
import { dayProgress } from '../domain/status'
import { computeStreak } from '../domain/streak'
import type { DateKey } from '../domain/types'
import { WeekStrip } from '../components/WeekStrip'
import { DayTimer } from '../components/focus/FocusTimer'
import { useReveal } from '../ui/motion'
import { TaskRow } from '../components/TaskRow'
import { DiffView, useProposal } from '../components/SchedulePreview'
import { Dialog, Empty, StatusBadge, cx } from '../ui/ui'

export function TodayPage() {
  const params = useParams()
  const app = useApp()
  const { today, schedule, taskById, states, plan, sessions } = app
  const navigate = useNavigate()
  const date: DateKey = params.date && isDateKey(params.date) ? params.date : today
  const listRef = useReveal<HTMLOListElement>(date, '[data-task]')
  const [customize, setCustomize] = useState(false)

  const ids = schedule ? tasksOn(schedule, date) : []
  const required = schedule ? requiredOn(schedule, date) : []
  const tasks = ids.map((id) => taskById.get(id)).filter((t): t is NonNullable<typeof t> => !!t)
  const progress = dayProgress(required, states)
  const planned = schedule ? minutesOn(schedule, date, taskById) : 0
  const loggedSec = sessions.filter((s) => s.localDate === date).reduce((a, s) => a + s.seconds, 0)
  const available = tasks.filter((t) => plan?.adaptive ? schedule?.dateOf.get(t.id) === date : !states[t.id]?.movedTo || states[t.id]?.movedTo === date)
  const nextUnfinished = available.find((t) => states[t.id]?.status !== 'done')
  const focus = [...new Set(tasks.map((t) => t.weekFocus).filter(Boolean))]
  const dayNo = schedule ? studyDayNumber(schedule, date) : null

  // Previous / next study day with work
  const dates = useMemo(() => (schedule ? [...new Set([...schedule.byDate.keys(), ...schedule.frozen.keys()])].sort() : []), [schedule])
  const prev = [...dates].reverse().find((d) => d < date)
  const next = dates.find((d) => d > date)
  const beforeStart = plan && date < (plan.rebaseDate ?? plan.startDate) && tasks.length === 0

  // Overdue: tasks scheduled before today that are not done and not moved forward
  const overdue = useMemo(() => {
    if (!schedule || plan?.adaptive) return []
    const out: string[] = []
    for (const [d, list] of schedule.byDate) {
      if (d >= today) continue
      for (const id of list) if (states[id]?.status !== 'done') out.push(id)
    }
    return out.sort((a, b) => (taskById.get(a)?.order ?? 0) - (taskById.get(b)?.order ?? 0))
  }, [schedule, today, states, taskById, plan])

  const isToday = date === today
  const offDay = !!plan && !plan.studyDays.includes(new Date(date + 'T00:00:00Z').getUTCDay())
  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="display flex flex-wrap items-baseline gap-x-3 text-[2.2rem] text-ink sm:text-[2.7rem]">
            {formatDate(date, 'long')}
            {!isToday && <span className="tag self-center">{relativeDays(date, today)}</span>}
          </h1>
          <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
            {plan && planWeek(plan, date) > 0 && (
              <div className="flex gap-1">
                <dt className="text-ink-3">Week</dt>
                <dd className="font-medium tabular-nums">{planWeek(plan, date)}</dd>
              </div>
            )}
            {dayNo && (
              <div className="flex gap-1">
                <dt className="text-ink-3">Study day</dt>
                <dd className="font-medium tabular-nums">{dayNo}</dd>
              </div>
            )}
            {focus.length > 0 && (
              <div className="flex gap-1">
                <dt className="sr-only">Week focus</dt>
                <dd className="font-medium text-ink">{focus.join(' · ')}</dd>
              </div>
            )}
            <div className="flex gap-1">
              <dt className="text-ink-3">Planned</dt>
              <dd className="font-medium tabular-nums">{formatMinutes(planned)}</dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-ink-3">Logged</dt>
              <dd className="font-medium tabular-nums">{formatMinutes(loggedSec / 60)}</dd>
            </div>
            {required.length > 0 && (
              <div className="flex items-center gap-1.5">
                <dt className="sr-only">Completed</dt>
                <dd className="font-semibold tabular-nums" aria-live="polite" data-testid="day-count">
                  {progress.done} of {progress.total} done
                </dd>
                <StatusBadge status={progress.status} />
              </div>
            )}
          </dl>
        </div>
        <nav aria-label="Day navigation" className="flex flex-wrap items-center gap-1.5">
          <button className="btn btn-icon" onClick={() => prev && navigate(prev === today ? '/' : `/day/${prev}`)} disabled={!prev} aria-label={prev ? `Previous study day, ${formatDate(prev, 'weekday')}` : 'No earlier study day'}>
            <ChevronLeft size={16} />
          </button>
          <button className="btn btn-icon" onClick={() => next && navigate(next === today ? '/' : `/day/${next}`)} disabled={!next} aria-label={next ? `Next study day, ${formatDate(next, 'weekday')}` : 'No later study day'}>
            <ChevronRight size={16} />
          </button>
          {!isToday && (
            <Link className="btn" to="/">
              <CalendarDays size={15} aria-hidden /> Jump to today
            </Link>
          )}
          <Link className="btn" to={'/journal/' + date}><BookOpen size={15} aria-hidden /> Journal</Link>
          <button className="btn" onClick={() => setCustomize(true)}>
            <SlidersHorizontal size={15} aria-hidden /> {isToday ? 'Customize today' : 'Customize day'}
          </button>
        </nav>
      </header>

      <div className="day-layout mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_clamp(278px,25vw,324px)] lg:grid-rows-[auto_1fr] lg:gap-x-7">
        <section aria-labelledby="checklist-h" className="contents min-w-0 lg:row-span-2 lg:block">
          <WeekStrip date={date} />
          <h2 id="checklist-h" className="sr-only">
            Checklist
          </h2>
          {beforeStart && plan ? (
            <Empty title={`Your plan starts ${formatDate(plan.rebaseDate ?? plan.startDate, 'long')}`} icon={<CalendarDays size={16} aria-hidden />} action={<Link className="btn btn-primary" to={`/day/${plan.rebaseDate ?? plan.startDate}`}>Preview the first day</Link>}>
              That is {relativeDays(plan.rebaseDate ?? plan.startDate, today)}. Nothing is scheduled before then, and nothing counts against your streak.
            </Empty>
          ) : tasks.length === 0 ? (
            <Empty title="Rest day: nothing scheduled" icon={<Coffee size={16} aria-hidden />}>
              Rest days neither extend nor break your streak.{overdue.length > 0 ? ` You have ${overdue.length} unfinished task${overdue.length === 1 ? '' : 's'} from earlier days; schedule a catch-up from Customize today if you want to use this time.` : ''}
            </Empty>
          ) : (
            <ol ref={listRef} className="space-y-3" aria-label={`Tasks for ${formatDate(date, 'weekday')}`}>
              {tasks.map((t) => {
                const moved = plan?.adaptive ? schedule?.dateOf.get(t.id) : states[t.id]?.movedTo
                return <TaskRow key={t.id} task={t} isNext={nextUnfinished?.id === t.id} movedTo={moved && moved !== date ? moved : null} optional={offDay} />
              })}
            </ol>
          )}
          {tasks.length > 0 && !nextUnfinished && next && (
            <Link className="btn mt-3" to={next === today ? '/' : `/day/${next}`}>
              Next study day · {formatDate(next, 'weekday')} <ChevronRight size={15} aria-hidden />
            </Link>
          )}
          {isToday && overdue.length > 0 && (
            <details className="inset mt-5">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                {overdue.length} unfinished from earlier days <span className="font-normal text-ink-3">(left on their dates; nothing is crammed into today)</span>
              </summary>
              <ul className="divide-y divide-rule border-t border-rule text-sm">
                {overdue.slice(0, 8).map((id) => {
                  const t = taskById.get(id)!
                  return (
                    <li key={id} className="flex items-center gap-2 px-4 py-2">
                      <CornerDownRight size={13} className="text-ink-3" aria-hidden />
                      <Link className="link min-w-0 flex-1 truncate" to={`/day/${schedule!.dateOf.get(id)}`}>
                        {titleLines(t.title).head}
                      </Link>
                      <span className="text-ink-3 tabular-nums">{formatDate(schedule!.dateOf.get(id)!, 'weekday')}</span>
                    </li>
                  )
                })}
              </ul>
              <div className="border-t border-rule px-4 py-3">
                <button className="btn btn-sm" onClick={() => setCustomize(true)}>
                  Schedule catch-up
                </button>
              </div>
            </details>
          )}
        </section>
        <DayTimer tasks={available} />
        <aside aria-label="Reviews, streak and recommendation" className="min-w-0 space-y-5">
          <section className="border-b border-rule pb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{plan?.adaptive ? 'Adaptive schedule' : 'Fixed schedule'}</h2>
              <Link to="/settings/customize" className="link text-sm">{plan?.adaptive ? 'Edit' : 'Try adaptive'}</Link>
            </div>
            {schedule?.finishDate && <p className="mt-1 text-sm">Projected finish · {formatDate(schedule.finishDate)}</p>}
            {plan?.originalFinish && <p className="hint mt-1">Original finish · {formatDate(plan.originalFinish)}</p>}
            {plan?.adaptive && <p className="hint mt-2">Today stays stable. Extra work brings the next study day forward. Missed tasks roll over.</p>}
          </section>
          <NextReview />
          <StreakPanel />
          <Recommendation date={date} />
        </aside>
      </div>
      {customize && <CustomizeToday date={date} overdue={overdue} onClose={() => setCustomize(false)} />}
    </div>
  )
}

function RailCard({ title, icon, children, tone }: { title: string; icon: React.ReactNode; children: React.ReactNode; tone?: 'amber' }) {
  return (
    <section className="border-b border-rule pb-5 last:border-0">
      <h2 className="mb-2.5 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
        {tone === 'amber' ? <span className="gold-chip">{icon}{title}</span> : (
          <>
            <span className="text-ink-3">{icon}</span>
            {title}
          </>
        )}
      </h2>
      {children}
    </section>
  )
}

function NextReview() {
  const { reviews, today, taskById, attempts } = useApp()
  const open = reviews.filter((r) => r.state === 'open').sort((a, b) => a.dueDate.localeCompare(b.dueDate) || Number(!!a.optional) - Number(!!b.optional))
  const due = open.filter((r) => r.dueDate <= today)
  const r = open[0]
  if (!r)
    return (
      <RailCard title="Next review" icon={<RotateCcw size={15} aria-hidden />}>
        <p className="text-sm text-ink-2">No reviews scheduled. A hint, a viewed solution or an unsolved attempt creates a retry two days later.</p>
      </RailCard>
    )
  const t = taskById.get(r.taskId)
  const src = attempts.find((a) => a.id === r.sourceAttemptId)
  return (
    <RailCard title={due.length ? `Reviews due · ${due.length}` : 'Next review'} icon={<RotateCcw size={15} aria-hidden />} tone="amber">
      <p className="font-semibold">{t ? problemName(t) : r.problemId}</p>
      <p className="mt-0.5 text-sm text-ink-2">
        {STAGE_LABEL[r.stage]} · {r.dueDate < today ? <span className="font-medium text-danger">overdue since {formatDate(r.dueDate, 'weekday')}</span> : r.dueDate === today ? <span className="font-medium">due today</span> : <>due {formatDate(r.dueDate, 'weekday')}</>}
      </p>
      {r.priorOutcome && (
        <p className="mt-1 text-sm text-ink-2">
          Last time: {RESULT_LABEL[r.priorOutcome]}
          {src ? `, ${relativeDays(src.localDate, today)}` : ''}
          {r.mistake ? ` · “${r.mistake}”` : ''}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Link className="btn btn-primary btn-sm" to={`/practice/${r.taskId}?review=${encodeURIComponent(r.id)}`}>
          Start fresh attempt
        </Link>
        <Link className="btn btn-ghost btn-sm" to="/reviews">
          All reviews
        </Link>
      </div>
    </RailCard>
  )
}

function StreakPanel() {
  const { schedule, states, today } = useApp()
  const s = useMemo(() => (schedule ? computeStreak(schedule, states, today) : null), [schedule, states, today])
  const [tip, setTip] = useState(false)
  if (!s) return null
  // Last 14 scheduled days, oldest first
  const recent = schedule ? [...new Set([...schedule.byDate.keys(), ...schedule.frozen.keys()])].filter((d) => d <= today && requiredOn(schedule, d).length > 0 && schedule.plan.studyDays.includes(new Date(d + 'T00:00:00Z').getUTCDay())).sort().slice(-14) : []
  const qualifying = new Set(s.qualifyingDates)
  return (
    <RailCard title="Streak" icon={<Flame size={15} aria-hidden />}>
      <div className="flex items-baseline gap-5">
        <div>
          <p className="display text-[2rem] text-ink">{s.current}</p>
          <p className="text-xs text-ink-3">current · scheduled days</p>
        </div>
        <div>
          <p className="display text-[1.5rem] text-ink-2">{s.longest}</p>
          <p className="text-xs text-ink-3">longest</p>
        </div>
        <div className="relative ml-auto">
          <button className="btn btn-ghost btn-sm btn-icon" aria-label="How the streak works" aria-expanded={tip} aria-controls="streak-rule" onClick={() => setTip((v) => !v)}>
            <HelpCircle size={15} />
          </button>
        </div>
      </div>
      <p id="streak-rule" hidden={!tip} className="mt-2 rounded-sm bg-sunk px-3 py-2 text-xs text-ink-2">
        A scheduled study day counts once all its required tasks are done by the end of that local day. Rest days neither extend nor break it. Finishing overdue work later improves progress but does not backdate the streak.
      </p>
      {s.pendingToday && <p className="mt-2 text-xs text-ink-2">Today is still open. Your streak carries until the day ends.</p>}
      {recent.length > 0 && (
        <div className="mt-3">
          <ol className="flex gap-1" aria-label="Last scheduled days">
            {recent.map((d) => {
              const ok = qualifying.has(d)
              const pending = d === today && !ok
              return (
                <li key={d} title={`${formatDate(d, 'weekday')}: ${ok ? 'complete' : pending ? 'in progress' : 'missed'}`} className={cx('h-5 flex-1 rounded-[2px] border', ok ? 'border-ink bg-ink' : pending ? 'border-dashed border-edge' : 'border-transparent bg-track shadow-[var(--track-recess)]')}>
                  <span className="sr-only">
                    {formatDate(d, 'weekday')}: {ok ? 'complete' : pending ? 'in progress' : 'missed'}
                  </span>
                </li>
              )
            })}
          </ol>
          <p className="mt-1 text-[0.6875rem] text-ink-3">Last {recent.length} scheduled days. Filled = complete on time.</p>
        </div>
      )}
    </RailCard>
  )
}

function Recommendation({ date }: { date: DateKey }) {
  const app = useApp()
  const { today, tasks, states, attempts, reviews, schedule, profile, topics, plan } = app
  const rec = useMemo(() => {
    if (!plan) return null
    return recommend({
      today,
      budget: 60,
      topics: plan.mode === 'custom' ? (plan.topics ?? []) : [],
      tasks: tasks.filter((t) => t.origin !== 'supplemental'),
      states,
      attempts,
      reviews,
      scheduledDate: schedule?.dateOf,
      levels: profile?.levels,
      waivers: profile?.waivers,
      customTopics: topics,
      excludedTopics: topics.filter((t) => t.state && t.state !== 'active').map((t) => t.name),
      excludedTaskIds: schedule ? requiredOn(schedule, date) : [],
    })
  }, [plan, today, tasks, states, attempts, reviews, schedule, profile, topics, date])
  const item = rec?.items[0]
  const t = item ? app.taskById.get(item.taskId) : null
  return (
    <RailCard title="One recommendation" icon={<Lightbulb size={15} aria-hidden />}>
      {t && item ? (
        <>
          <p className="font-semibold">{t.problemSlug ? problemName(t) : titleLines(t.title).head}</p>
          <p className="text-xs text-ink-3">
            {t.topic} · {formatMinutes(t.minutes)}
          </p>
          <p className="mt-2 text-sm text-ink-2">
            <span className="font-medium text-ink">Why: </span>
            {item.reason}
          </p>
          <div className="mt-3 flex gap-2">
            <Link className="btn btn-sm" to={`/practice/${t.id}${item.reviewId ? `?review=${encodeURIComponent(item.reviewId)}` : ''}`}>
              Open
            </Link>
            <Link className="btn btn-ghost btn-sm" to="/practice">
              Build a session
            </Link>
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-2">Nothing to add beyond today's list. Practice lets you pick topics and minutes.</p>
      )}
      <p className="mt-3 border-t border-rule pt-2 text-[0.6875rem] text-ink-3">{plan?.adaptive ? 'Finishing a future block frees up time in your plan.' : "Outside today’s checklist. Extra practice does not replace today’s work."}</p>
    </RailCard>
  )
}

function CustomizeToday({ date, overdue, onClose }: { date: DateKey; overdue: string[]; onClose: () => void }) {
  const app = useApp()
  const { schedule, taskById, actions, today, plan, resources } = app
  const ids = schedule ? (schedule.byDate.get(date) ?? []).filter(id => schedule.dateOf.get(id) === date) : []
  const [mode, setMode] = useState<'move' | 'catchup'>(overdue.length && date >= today ? 'catchup' : 'move')
  const [selected, setSelected] = useState<string[]>([])
  const [target, setTarget] = useState<DateKey>(mode === 'catchup' ? date : addDays(date, 1))
  const [swapFor, setSwapFor] = useState<string | null>(null)
  const pool = mode === 'move' ? ids : overdue
  const effectiveTarget = mode === 'catchup' ? date : target
  const proposal = useProposal(selected.length ? { moves: { taskIds: selected, to: effectiveTarget } } : null)
  const targetMinutes = proposal?.targetMinutes ?? (schedule?.byDate.get(effectiveTarget) ?? []).reduce((s, id) => s + (taskById.get(id)?.minutes ?? 0), 0) + selected.filter((id) => !(schedule?.byDate.get(effectiveTarget) ?? []).includes(id)).reduce((s, id) => s + (taskById.get(id)?.minutes ?? 0), 0)
  const budget = plan?.dailyMinutes ?? 150
  const invalidTarget = effectiveTarget < today
  return (
    <Dialog
      open
      onClose={onClose}
      wide
      title={`Customize ${formatDate(date, 'weekday')}`}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!selected.length || invalidTarget}
            onClick={async () => {
              const ok = await actions.moveTasks(selected, effectiveTarget)
              if (ok) onClose()
            }}
          >
            {mode === 'catchup' ? `Bring ${selected.length || ''} into ${formatDate(date, 'weekday')}` : `Move ${selected.length || ''} to ${formatDate(target, 'weekday')}`}
          </button>
        </>
      }
    >
      <div className="segmented mb-4" role="tablist" aria-label="Customize mode">
        <button role="tab" className="tab" aria-selected={mode === 'move'} onClick={() => (setMode('move'), setSelected([]))}>
          Move this day's work
        </button>
        <button role="tab" className="tab" aria-selected={mode === 'catchup'} onClick={() => (setMode('catchup'), setSelected([]))} disabled={date < today}>
          Catch up overdue ({overdue.length})
        </button>
      </div>
      {pool.length === 0 ? (
        <p className="text-sm text-ink-2">{mode === 'move' ? 'Nothing is scheduled on this day.' : 'Nothing is overdue.'}</p>
      ) : (
        <fieldset>
          <legend className="label">{mode === 'move' ? 'Choose incomplete tasks to move' : 'Choose overdue tasks to bring into this day'}</legend>
          <ul className="divide-y divide-rule rounded-sm border border-rule">
            {pool.map((id) => {
              const t = taskById.get(id)!
              const done = app.states[id]?.status === 'done'
              return (
                <li key={id} className="flex items-center gap-3 px-3 py-2">
                  <input
                    id={`sel-${id}`}
                    type="checkbox"
                    className="size-4 accent-[var(--ink)]"
                    disabled={done}
                    checked={selected.includes(id)}
                    onChange={(e) => setSelected((s) => (e.target.checked ? [...s, id] : s.filter((x) => x !== id)))}
                  />
                  <label htmlFor={`sel-${id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{titleLines(t.title).head}</span>
                    <span className="text-xs text-ink-3 tabular-nums">
                      {t.topic} · {t.minutes} min{mode === 'catchup' && schedule?.dateOf.get(id) ? ` · from ${formatDate(schedule.dateOf.get(id)!, 'weekday')}` : ''}
                      {done ? ' · done' : ''}
                    </span>
                  </label>
                  {mode === 'move' && !done && t.kind !== 'build' && (
                    <button className="btn btn-ghost btn-sm" onClick={() => setSwapFor(id)}>
                      Swap resource
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}
      {mode === 'move' && (
        <div className="mt-4 max-w-xs">
          <label className="label" htmlFor="move-target">
            Move to
          </label>
          <input id="move-target" type="date" className="field" min={today} value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
      )}
      {selected.length > 0 && (
        <div className="mt-5 border-t border-rule pt-4">
          <h3 className="display mb-2 text-2xl">Preview</h3>
          <p className={cx('mb-3 text-sm', targetMinutes > budget ? 'text-amber-ink' : 'text-ink-2')}>
            {formatDate(effectiveTarget, 'weekday')} would hold {formatMinutes(targetMinutes)} against a {formatMinutes(budget)} daily budget{targetMinutes > budget ? ` (over by ${formatMinutes(targetMinutes - budget)})` : ''}.
          </p>
          {invalidTarget && <p className="mb-2 text-sm text-danger">Choose today or a future date. Past dates are history.</p>}
          {proposal && <DiffView diff={proposal} limit={6} />}
          <p className="hint mt-3">Nothing is saved until you confirm. Undo is available afterwards.</p>
        </div>
      )}
      {swapFor && <SwapDialog taskId={swapFor} onClose={() => setSwapFor(null)} resources={resources} />}
    </Dialog>
  )
}

function SwapDialog({ taskId, onClose, resources }: { taskId: string; onClose: () => void; resources: { id: string; title: string; topic: string; url?: string; boundary: string; minutes: number }[] }) {
  const { taskById, actions, states } = useApp()
  const t = taskById.get(taskId)!
  const options = resources.filter((r) => r.topic === t.topic)
  const current = states[taskId]?.swap
  return (
    <Dialog
      open
      onClose={onClose}
      title="Swap resource"
      footer={
        <>
          {current && (
            <button className="btn" onClick={async () => (await actions.swapResource(taskId, null)) && onClose()}>
              Restore original
            </button>
          )}
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2">The task keeps its ID, history and place in the plan. Only the resource you open changes.</p>
      {options.length === 0 ? (
        <Empty title={`No saved resources for ${t.topic}`} action={<Link className="btn btn-sm" to="/settings#resources">Add a resource</Link>}>
          Add a real resource with an exact reading or video boundary first.
        </Empty>
      ) : (
        <ul className="mt-3 divide-y divide-rule rounded-sm border border-rule">
          {options.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.title}</p>
                <p className="text-xs text-ink-3">
                  {r.boundary} · {r.minutes} min
                </p>
              </div>
              <button className="btn btn-sm" onClick={async () => (await actions.swapResource(taskId, { resourceId: r.id, title: r.title, url: r.url, boundary: r.boundary, minutes: r.minutes })) && onClose()}>
                Use this
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
