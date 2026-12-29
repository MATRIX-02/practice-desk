import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CalendarDays, ChevronLeft, ChevronRight, Check, Coffee, CornerDownRight, Ellipsis, HelpCircle, Lightbulb, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { addDays, formatDate, formatMinutes, isDateKey, relativeDays } from '../domain/dates'
import { recommend } from '../domain/recommend'
import { STAGE_LABEL, RESULT_LABEL } from '../domain/reviews'
import { minutesOn, planWeek, requiredOn, studyDayNumber, tasksOn } from '../domain/schedule'
import { dayProgress } from '../domain/status'
import { AURAS, XP_FULL_DAY } from '../domain/power'
import type { DateKey } from '../domain/types'
import { LiveHunter, PlayerHud, StatGrid } from '../components/PlayerCard'
import { WeekStrip } from '../components/WeekStrip'
import { useReveal } from '../ui/motion'
import { QuestCard } from '../components/QuestCard'
import { DiffView, useProposal } from '../components/SchedulePreview'
import { Dialog, Empty, StatusBadge, cx } from '../ui/ui'
import { Flame } from '../hunter/Flame'
import { usePlayer } from '../hunter/usePlayer'
import { PauseArt, Scene } from '../art/Scene'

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
  const floor = plan ? planWeek(plan, date) : 0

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
  const share = progress.total ? progress.done / progress.total : 0
  return (
    <div className="lobby">
      <div className="lobby-art">
        <Scene place="quests" />
        <LiveHunter share={share} />
      </div>
      <div className="page-body lobby-body">
        <div className="lobby-work">
          <header className="lobby-head">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="display day-title">{dayNo ? `Day ${dayNo}` : tasks.length ? 'Extra day' : 'Rest day'}</h1>
                {floor > 0 && <p className="mt-3 text-[1.15rem] font-semibold">Floor {floor}{focus.length > 0 && `: ${focus.join(' · ')}`}</p>}
              </div>
              <nav aria-label="Day navigation" className="flex shrink-0 gap-1">
                <button className="btn btn-icon" onClick={() => prev && navigate(prev === today ? '/' : `/day/${prev}`, { viewTransition: true })} disabled={!prev} aria-label={prev ? `Previous study day, ${formatDate(prev, 'weekday')}` : 'No earlier study day'}>
                  <ChevronLeft size={19} />
                </button>
                <button className="btn btn-icon" onClick={() => next && navigate(next === today ? '/' : `/day/${next}`, { viewTransition: true })} disabled={!next} aria-label={next ? `Next study day, ${formatDate(next, 'weekday')}` : 'No later study day'}>
                  <ChevronRight size={19} />
                </button>
              </nav>
            </div>
            <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-ink-2">
              <div>
                <dt className="sr-only">Date</dt>
                <dd>{formatDate(date, 'long')}</dd>
              </div>
              {!isToday && (
                <div>
                  <dt className="sr-only">Relative to today</dt>
                  <dd>{relativeDays(date, today)}</dd>
                </div>
              )}
              <Fact label="Planned">{formatMinutes(planned)}</Fact>
              {loggedSec > 0 && <Fact label="Logged">{formatMinutes(loggedSec / 60)}</Fact>}
            </dl>
            <div className="mt-5"><WeekStrip date={date} /></div>
          </header>
          <section aria-labelledby="checklist-h" className="quest-log">
            <header className="win-head">
              <h2 id="checklist-h" className="heading">{isToday ? 'Daily quest' : 'Quest'}</h2>
              {required.length > 0 && (
                <div className="flex h-10 items-center gap-3">
                  <span className="pips max-sm:hidden" aria-hidden>{required.map((id, i) => <i key={id} data-on={i < progress.done || undefined} />)}</span>
                  <p className="font-bold" aria-live="polite" data-testid="day-count">
                    {progress.done} of {progress.total} done
                  </p>
                  <StatusBadge status={progress.status} />
                </div>
              )}
              {!isToday && (
                <Link className="btn" to="/">
                  <CalendarDays size={16} aria-hidden /> Jump to today
                </Link>
              )}
              <button className="btn max-sm:w-11 max-sm:p-0" onClick={() => setCustomize(true)}>
                <SlidersHorizontal size={16} aria-hidden /> <span className="max-sm:sr-only">{isToday ? 'Customize today' : 'Customize day'}</span>
              </button>
            </header>
            {beforeStart && plan ? (
              <Empty bare title={`Your plan starts ${formatDate(plan.rebaseDate ?? plan.startDate, 'long')}`} icon={<CalendarDays size={18} aria-hidden />} action={<Link className="btn btn-primary mt-2" to={`/day/${plan.rebaseDate ?? plan.startDate}`}>Preview the first day</Link>}>
                That is {relativeDays(plan.rebaseDate ?? plan.startDate, today)}. Nothing is scheduled before then, and nothing counts against your streak.
              </Empty>
            ) : tasks.length === 0 ? (
              <Empty bare title="Rest day: nothing scheduled" icon={<Coffee size={18} aria-hidden />}>
                Rest days neither extend nor break your streak.{overdue.length > 0 ? ` You have ${overdue.length} unfinished task${overdue.length === 1 ? '' : 's'} from earlier days; schedule a catch-up from Customize today if you want to use this time.` : ''}
              </Empty>
            ) : (
              <ol ref={listRef} className="quests" aria-label={`Tasks for ${formatDate(date, 'weekday')}`}>
                {tasks.map((t) => {
                  const moved = plan?.adaptive ? schedule?.dateOf.get(t.id) : states[t.id]?.movedTo
                  return <QuestCard key={`${date}-${t.id}`} task={t} isNext={nextUnfinished?.id === t.id} movedTo={moved && moved !== date ? moved : null} optional={offDay} />
                })}
              </ol>
            )}
            {isToday && required.length > 0 && progress.done < progress.total && !offDay && <p className="mt-3 text-sm text-ink-2">Clear every gate today for {XP_FULL_DAY} bonus XP and one more day of streak.</p>}
            {tasks.length > 0 && !nextUnfinished && next && (
              <Link className="btn btn-primary mt-3" to={next === today ? '/' : `/day/${next}`}>
                Next study day · {formatDate(next, 'weekday')} <ChevronRight size={15} aria-hidden />
              </Link>
            )}
            {isToday && overdue.length > 0 && (
              <details className="mt-4 border-t border-rule pt-4">
                <summary className="font-bold">
                  {overdue.length} unfinished from earlier days <span className="font-normal text-ink-3">(left on their dates; nothing is crammed into today)</span>
                </summary>
                <ul className="rows mt-4 text-sm">
                  {overdue.slice(0, 8).map((id) => {
                    const t = taskById.get(id)!
                    return (
                      <li key={id} className="flex items-center gap-2 py-2.5">
                        <CornerDownRight size={13} className="text-ink-3" aria-hidden />
                        <Link className="link min-w-0 flex-1 truncate" to={`/day/${schedule!.dateOf.get(id)}`}>
                          {titleLines(t.title).head}
                        </Link>
                        <span className="text-ink-3 tabular-nums">{formatDate(schedule!.dateOf.get(id)!, 'weekday')}</span>
                      </li>
                    )
                  })}
                </ul>
                <button className="btn btn-sm mt-4" onClick={() => setCustomize(true)}>
                  Schedule catch-up
                </button>
              </details>
            )}
          </section>
        </div>
        <div className="lobby-side">
          <PauseArt className="scene-pause" />
          <PlayerHud />
        </div>
      </div>
      <aside aria-label="Reviews, streak and recommendation" className="page-body lobby-more">
        <section className="panel">
          <div className="win-head"><h2 className="heading">Stats</h2><Link to="/reports" className="link">Full status</Link></div>
          <StatGrid />
        </section>
        <StreakPanel />
        <NextReview />
        <Recommendation date={date} />
        <section className="panel">
          <div className="flex items-center justify-between gap-2">
            <h2 className="heading">{plan?.adaptive ? 'Adaptive schedule' : 'Fixed schedule'}</h2>
            <Link to="/settings/customize" className="link">{plan?.adaptive ? 'Edit' : 'Try adaptive'}</Link>
          </div>
          {schedule?.finishDate && <p className="mt-1">Projected finish · {formatDate(schedule.finishDate)}</p>}
          {plan?.originalFinish && <p className="hint mt-1">Original finish · {formatDate(plan.originalFinish)}</p>}
          {plan?.adaptive && <p className="hint mt-2">Today stays stable. Extra work brings the next study day forward. Missed tasks roll over.</p>}
        </section>
      </aside>
      {customize && <CustomizeToday date={date} overdue={overdue} onClose={() => setCustomize(false)} />}
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt>{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

function RailCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel">
      <h2 className="heading mb-2 flex items-center gap-2">
        {icon}
        {title}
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
      <RailCard title="Next rematch" icon={<RotateCcw size={18} strokeWidth={2.4} aria-hidden />}>
        <p className="text-sm text-ink-2">None scheduled. A problem you needed help with comes back two days later.</p>
      </RailCard>
    )
  const t = taskById.get(r.taskId)
  const src = attempts.find((a) => a.id === r.sourceAttemptId)
  return (
    <RailCard title={due.length ? `Rematches due: ${due.length}` : 'Next rematch'} icon={<RotateCcw size={18} strokeWidth={2.4} aria-hidden />}>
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
          All rematches
        </Link>
      </div>
    </RailCard>
  )
}

function StreakPanel() {
  const { schedule, today } = useApp()
  const { streak: s, aura, days } = usePlayer()
  const [tip, setTip] = useState(false)
  if (!s) return null
  // Last 14 scheduled days, oldest first
  const recent = schedule ? [...new Set([...schedule.byDate.keys(), ...schedule.frozen.keys()])].filter((d) => d <= today && requiredOn(schedule, d).length > 0 && schedule.plan.studyDays.includes(new Date(d + 'T00:00:00Z').getUTCDay())).sort().slice(-14) : []
  const qualifying = new Set(s.qualifyingDates)
  return (
    <RailCard title="Streak" icon={<Flame aura={aura.id} size={24} />}>
      <div className="flex items-start justify-between gap-4">
        <p>
          <span className="font-bold">{days}</span> scheduled day{days === 1 ? '' : 's'} in a row now. Longest: <span className="font-bold">{s.longest}</span>.
          {s.pendingToday && ' Today is still open. Your streak carries until the day ends.'}
        </p>
        <button className="btn btn-ghost btn-sm btn-icon -mt-1 shrink-0" aria-label="How the streak works" aria-expanded={tip} aria-controls="streak-rule" onClick={() => setTip((v) => !v)}>
          <HelpCircle size={18} />
        </button>
      </div>
      <p id="streak-rule" hidden={!tip} className="inset mt-3 px-4 py-3 text-sm text-ink-2">
        A scheduled study day counts once all its required tasks are done by the end of that local day. Rest days neither extend nor break it. Finishing overdue work later improves progress but does not backdate the streak.
      </p>
      <ol className="mt-4 grid grid-cols-5 gap-2" aria-label="Aura tiers">
        {AURAS.slice(1).map((a) => (
          <li key={a.id} className={cx('grid justify-items-center gap-0.5 rounded-md py-2 text-center text-sm', a.id === aura.id && 'bg-primary-wash')} aria-current={a.id === aura.id || undefined}>
            <Flame aura={a.id} size={30} className={cx(s.longest < a.from && 'opacity-35 grayscale')} />
            <span className="font-bold">{a.name}</span>
            <span className="text-ink-3">{a.from} day{a.from === 1 ? '' : 's'}</span>
          </li>
        ))}
      </ol>
      {recent.length > 0 && (
        <div className="mt-4">
          <ol className="flex gap-1" aria-label="Last scheduled days">
            {recent.map((d) => {
              const ok = qualifying.has(d)
              const pending = d === today && !ok
              return (
                <li key={d} title={`${formatDate(d, 'weekday')}: ${ok ? 'complete' : pending ? 'in progress' : 'missed'}`} className={cx('grid h-7 min-w-0 flex-1 place-items-center rounded-sm', ok ? 'bg-primary text-on-primary' : 'bg-track text-ink-2')}>
                  {ok ? <Check size={14} strokeWidth={3} aria-hidden /> : pending ? <Ellipsis size={14} aria-hidden /> : <X size={14} strokeWidth={2.4} aria-hidden />}
                  <span className="sr-only">
                    {formatDate(d, 'weekday')}: {ok ? 'complete' : pending ? 'in progress' : 'missed'}
                  </span>
                </li>
              )
            })}
          </ol>
          <p className="hint mt-2">Last {recent.length} scheduled day{recent.length === 1 ? '' : 's'}. A check means it was finished on time.</p>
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
    <RailCard title="Side quest" icon={<Lightbulb size={18} strokeWidth={2.4} aria-hidden />}>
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
      <p className="hint mt-4">{plan?.adaptive ? 'Finishing a future block frees up time in your plan.' : "Outside today’s checklist. Extra practice does not replace today’s work."}</p>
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
          <ul className="rows">
            {pool.map((id) => {
              const t = taskById.get(id)!
              const done = app.states[id]?.status === 'done'
              return (
                <li key={id} className="flex items-center gap-3 py-2.5">
                  <input
                    id={`sel-${id}`}
                    type="checkbox"
                    className="size-4"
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
          <h3 className="heading mb-2">Preview</h3>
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
        <ul className="mt-3 rows">
          {options.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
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
