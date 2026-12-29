import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlertTriangle, CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, Layers, Play, RotateCcw, Search, SkipForward, Skull, SlidersHorizontal, X } from 'lucide-react'
import { motionEnabled, useSelection } from '../ui/motion'
import { useApp } from '../data/AppData'
import { titleLines } from '../domain/curriculum'
import { addDays, formatDate, mondayOf, WEEKDAY_SHORT } from '../domain/dates'
import { planWeek, requiredOn } from '../domain/schedule'
import { dayProgress, STATUS_LABEL } from '../domain/status'
import { MILESTONES, milestoneOf, type MilestoneId } from '../domain/topics'
import { isCodeTask } from '../domain/codeTasks'
import type { DateKey, Task, TaskStatus } from '../domain/types'
import { SavedText } from '../components/TaskParts'
import { Empty, StatusBadge, cx } from '../ui/ui'
import { bossArt } from '../art/files'
import { GatePicture } from '../art/Scene'
import { PageHead } from '../ui/PageHead'

type Tab = 'floors' | 'calendar' | 'bosses'

export default function RoadmapPage({ tab: initial }: { tab?: Tab }) {
  const [params, setParams] = useSearchParams()
  const view = params.get('view')
  const tab: Tab = initial ?? (view === 'calendar' ? 'calendar' : 'floors')
  const navigate = useNavigate()
  const setTab = (t: Tab) => (t === 'bosses' ? navigate('/roadmap/project') : navigate(`/roadmap${t === 'floors' ? '' : `?view=${t}`}`))
  const tabs = useSelection<HTMLDivElement>(tab)
  const head = (
    <PageHead place={tab === 'bosses' ? 'bosses' : 'tower'} title="The Tower" sub="Your whole plan. A floor is a study week, and each square on it is a study day.">
      <Link className="btn" to="/settings/customize">
        <SlidersHorizontal size={16} aria-hidden /> Customize plan
      </Link>
    </PageHead>
  )
  const views = (
    <div className="segmented sliding-nav" ref={tabs} role="tablist" aria-label="Tower view">
      {([['floors', 'Floors', Layers], ['calendar', 'Calendar', CalendarRange], ['bosses', 'Bosses', Skull]] as const).map(([id, label, Icon]) => (
        <button key={id} role="tab" className="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
          <Icon size={17} aria-hidden /> {label}
        </button>
      ))}
    </div>
  )
  if (tab !== 'bosses') return <Plan tab={tab} params={params} setParams={setParams} head={head} views={views} />
  return (
    <div className="page">
      {head}
      <div className="page-body">
        {views}
        <Bosses />
      </div>
    </div>
  )
}

interface DayRow {
  date: DateKey
  ids: string[]
  required: string[]
  status: TaskStatus
  done: number
  total: number
}

function Plan({ tab, params, setParams, head, views }: { tab: Tab; params: URLSearchParams; setParams: ReturnType<typeof useSearchParams>[1]; head: ReactNode; views: ReactNode }) {
  const { schedule, taskById, states, today, plan, planTasks } = useApp()
  const navigate = useNavigate()
  const q = params.get('q') ?? ''
  const topic = params.get('topic') ?? ''
  const week = params.get('week') ?? ''
  const status = (params.get('status') ?? '') as TaskStatus | ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const overdue = params.get('overdue') === '1'
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    setParams(p, { replace: true })
  }
  const reset = () => setParams(tab === 'floors' ? {} : { view: tab }, { replace: true })
  const filtered = !!(q || topic || week || status || from || to || overdue)
  const activeFilters = [topic, week, status, from, to].filter(Boolean).length
  const [showFilters, setShowFilters] = useState(activeFilters > 0 || !!q || overdue)

  const days: DayRow[] = useMemo(() => {
    if (!schedule) return []
    const all = [...new Set([...schedule.byDate.keys(), ...schedule.frozen.keys()])].sort()
    return all.map((date) => {
      const required = requiredOn(schedule, date)
      const ids = [...new Set([...required, ...(schedule.byDate.get(date) ?? [])])]
      const p = dayProgress(required, states)
      return { date, ids, required, ...p }
    })
  }, [schedule, states])

  const ql = q.trim().toLowerCase()
  const matchTask = (t: Task) => {
    if (topic && t.topic !== topic) return false
    if (status && (states[t.id]?.status ?? 'todo') !== status) return false
    if (ql) {
      const hay = [t.title, t.topic, t.pattern, t.weekFocus, t.stopAt, t.problemSlug, t.id].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(ql)) return false
    }
    return true
  }
  const visibleDays = days.filter((d) => {
    if (from && d.date < from) return false
    if (to && d.date > to) return false
    if (week && plan && String(planWeek(plan, d.date)) !== week) return false
    if (overdue && !(d.date < today && d.status !== 'done')) return false
    if (q || topic || status) return d.ids.some((id) => {
      const t = taskById.get(id)
      return t ? matchTask(t) : false
    })
    return true
  })

  const nextUnfinished = days.find((d) => d.date >= today && d.status !== 'done')
  const firstOpen = plan?.adaptive ? nextUnfinished : days.find(d => d.status !== 'done')
  const missed = days.filter((d) => d.date < today && d.status !== 'done').length
  const weeks = useMemo(() => {
    const m = new Map<DateKey, DayRow[]>()
    for (const d of visibleDays) {
      const k = mondayOf(d.date)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(d)
    }
    return [...m.entries()]
  }, [visibleDays])
  const topics = [...new Set(planTasks.map((t) => t.topic))].sort()
  const weekCount = plan && schedule?.finishDate ? planWeek(plan, schedule.finishDate) : 40

  const filters = (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 [&_.btn:not(.btn-primary)]:[--bg:var(--paper-raised)]">
        {firstOpen && (
          <button className="btn btn-primary" onClick={() => navigate(firstOpen.date === today ? '/' : `/day/${firstOpen.date}`)}>
            <Play size={14} aria-hidden /> Resume
          </button>
        )}
        {nextUnfinished && (
          <button className="btn" onClick={() => {
              const monday = mondayOf(nextUnfinished.date), row = document.getElementById(`week-${monday}`)
              if (row) row.scrollIntoView({ behavior: motionEnabled() ? 'smooth' : 'auto', block: 'center' })
              else navigate(`/day/${nextUnfinished.date}`)
            }}>
            <SkipForward size={14} aria-hidden /> Next unfinished
          </button>
        )}
        <button type="button" className="btn" aria-expanded={showFilters} aria-controls="rm-filters" onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal size={14} aria-hidden /> Filters{activeFilters ? ` (${activeFilters} on)` : ''}
        </button>
        {filtered && (
          <button className="btn" onClick={reset}>
            <RotateCcw size={14} aria-hidden /> Reset filters
          </button>
        )}
      </div>
      {showFilters && (
        <div id="rm-filters" className="panel mt-3">
          <div className="filters !mt-0" data-row>
            <div className="relative">
              <label htmlFor="rm-q" className="sr-only">
                Search problems, skills, instructors or project features
              </label>
              <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
              <input id="rm-q" className="field !pl-9" placeholder="Problem, skill, instructor, feature…" value={q} onChange={(e) => set('q', e.target.value)} />
            </div>
            <select aria-label="Topic" className="field" value={topic} onChange={(e) => set('topic', e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select aria-label="Floor" className="field" value={week} onChange={(e) => set('week', e.target.value)}>
              <option value="">All floors</option>
              {Array.from({ length: weekCount }, (_, i) => (
                <option key={i} value={i + 1}>
                  Floor {i + 1}
                </option>
              ))}
            </select>
            <select aria-label="Status" className="field" value={status} onChange={(e) => set('status', e.target.value)}>
              <option value="">Any status</option>
              {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <input aria-label="From date" type="date" className="field" value={from} onChange={(e) => set('from', e.target.value)} />
            <input aria-label="To date" type="date" className="field" value={to} onChange={(e) => set('to', e.target.value)} />
          </div>
          <button className="btn mt-3" aria-pressed={overdue} onClick={() => set('overdue', overdue ? '' : '1')}>
            <AlertTriangle size={14} aria-hidden /> {overdue ? 'Showing missed days' : `Show missed days (${missed})`}
          </button>
        </div>
      )}
      <p className={cx('mt-3 text-sm text-ink-2', !filtered && 'sr-only')} role="status">
        {visibleDays.length} of {days.length} scheduled days{filtered ? ' match' : ''}
      </p>
    </div>
  )
  const match = filtered ? matchTask : null
  return (
    <div className="page">
      {head}
      <div className="page-body">
        {views}
        {filters}
        {tab === 'calendar' ? (
          <CalendarView days={visibleDays} />
        ) : weeks.length === 0 ? (
          <div className="mt-4">
            <Empty title="No days match these filters" action={<button className="btn btn-sm" onClick={reset}>Reset filters</button>}>
              Try a broader search, or clear the status and date filters.
            </Empty>
          </div>
        ) : (
          <Floors weeks={weeks} filtered={filtered} matchTask={match} />
        )}
      </div>
    </div>
  )
}

/** The climb: the floor being worked on, then every one above it. Floors already behind the learner fold away. */
function Floors({ weeks, filtered, matchTask }: { weeks: [DateKey, DayRow[]][]; filtered: boolean; matchTask: ((t: Task) => boolean) | null }) {
  const { today } = useApp()
  const now = mondayOf(today)
  const row = ([monday, list]: [DateKey, DayRow[]]) => <Floor key={monday} monday={monday} days={list} defaultOpen={filtered ? weeks.length <= 3 : monday === now} matchTask={matchTask} />
  const past = filtered ? [] : weeks.filter(([monday]) => monday < now)
  const ahead = filtered ? weeks : weeks.filter(([monday]) => monday >= now)
  return (
    <>
      <ol className="floors">{ahead.map(row)}</ol>
      {past.length > 0 && (
        <details className="floors-past" open={ahead.length === 0}>
          <summary>{past.length} floor{past.length === 1 ? '' : 's'} below you</summary>
          <ol className="floors">{past.toReversed().map(row)}</ol>
        </details>
      )}
    </>
  )
}

function Floor({ monday, days, defaultOpen, matchTask }: { monday: DateKey; days: DayRow[]; defaultOpen: boolean; matchTask: ((t: Task) => boolean) | null }) {
  const { plan, taskById, states, today } = useApp()
  const [open, setOpen] = useState(defaultOpen)
  const req = days.flatMap((d) => d.required)
  const done = req.filter((id) => states[id]?.status === 'done').length
  const focus = [...new Set(days.flatMap((d) => d.ids.map((id) => taskById.get(id)?.weekFocus)).filter(Boolean))]
  const n = plan ? planWeek(plan, monday) : 0
  const current = mondayOf(today) === monday
  const steps = days.filter((d) => d.total > 0)
  const cleared = req.length > 0 && done === req.length
  return (
    <li id={`week-${monday}`} className="floor scroll-mt-24" data-here={current || undefined} data-cleared={cleared || undefined}>
      <button className="floor-slab" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {current && <GatePicture look={cleared ? 'clear' : 'lesson'} />}
        <span className="floor-no"><span className="sr-only">Floor </span>{n}</span>
        <span className="min-w-0">
          <span className="floor-name">{focus.join(' · ') || 'Study days'}</span>
          <span className="block text-sm text-ink-2">
            {current ? 'You are here · ' : ''}{formatDate(monday, 'weekday')} – {formatDate(addDays(monday, 6), 'weekday')} · {cleared ? 'Cleared' : `${done} of ${req.length} gates cleared`}
          </span>
        </span>
        <span className="floor-cells" aria-hidden>
          {steps.map((d) => {
            const s = d.status === 'done' ? 'done' : d.status === 'revisit' ? 'revisit' : d.date < today ? 'missed' : 'todo'
            return <i key={d.date} data-s={s}>{s === 'done' ? <Check size={14} strokeWidth={3.4} /> : s === 'revisit' ? <RotateCcw size={12} strokeWidth={2.8} /> : s === 'missed' ? <X size={13} strokeWidth={3} /> : null}</i>
          })}
        </span>
      </button>
      {open && (
        <ol className="floor-days divide-y divide-rule">
          {days.map((d) => {
            const unfinished = d.required.filter((id) => states[id]?.status !== 'done')
            const shown = matchTask ? d.ids.filter((id) => matchTask(taskById.get(id)!)) : unfinished
            const late = d.date < today && d.status !== 'done'
            return (
              <li key={d.date} className="floor-day">
                <Link to={d.date === today ? '/' : `/day/${d.date}`} className="link font-semibold">
                  {formatDate(d.date, 'weekday')}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 text-sm">
                  <StatusBadge status={d.status} />
                  <span className="text-ink-2">{d.done} of {d.total}</span>
                  {late && <span className="font-semibold text-danger">Missed</span>}
                </span>
                <span className="min-w-0 text-sm text-ink-2">
                  {shown.length ? shown.map((id) => titleLines(taskById.get(id)?.title ?? id).head).join(' · ') : d.status === 'done' ? 'Every gate cleared' : '—'}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </li>
  )
}

function CalendarView({ days }: { days: DayRow[] }) {
  const { today } = useApp()
  const byDate = new Map(days.map((d) => [d.date, d]))
  const [month, setMonth] = useState(today.slice(0, 7))
  const first = `${month}-01`
  const start = mondayOf(first)
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const [y, m] = month.split('-').map(Number)
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1))
    setMonth(d.toISOString().slice(0, 7))
  }
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return (
    <div className="panel mt-4">
      <div className="mb-2 flex items-center gap-2">
        <button className="btn btn-icon btn-sm shrink-0" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft size={15} />
        </button>
        <h2 className="heading min-w-0 flex-1 text-center sm:w-52 sm:flex-none" aria-live="polite">
          {label}
        </h2>
        <button className="btn btn-icon btn-sm shrink-0" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight size={15} />
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setMonth(today.slice(0, 7))}>
          This month
        </button>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
        <caption className="sr-only">Calendar for {label}. Each day shows its status.</caption>
        <thead>
          <tr>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <th key={d} scope="col" className="pb-1 text-sm font-semibold text-ink-3">
                {WEEKDAY_SHORT[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, r) => (
            <tr key={r}>
              {cells.slice(r * 7, r * 7 + 7).map((d) => {
                const row = byDate.get(d)
                const inMonth = d.startsWith(month)
                const late = row && d < today && row.status !== 'done'
                return (
                  <td key={d} className="p-0">
                    {row ? (
                      <Link
                        to={d === today ? '/' : `/day/${d}`}
                        aria-label={`${formatDate(d, 'long')}: ${STATUS_LABEL[row.status]}, ${row.done} of ${row.total}${late ? ', missed' : ''}`}
                        className={cx(
                          'flex h-16 flex-col justify-between rounded-md px-2 py-1 transition-shadow hover:shadow-[inset_0_0_0_2px_var(--edge)]',
                          row.status === 'done' ? 'bg-track' : row.status === 'revisit' ? 'bg-amber-wash text-amber-ink' : late ? 'bg-danger-wash text-danger shadow-[inset_0_0_0_1.5px_var(--danger)]' : 'bg-sunk',
                          d === today && 'outline-2 outline-offset-2 outline-[var(--ink)]',
                          !inMonth && 'opacity-45',
                        )}
                      >
                        <span className="text-sm font-semibold">{Number(d.slice(8))}</span>
                        <span className="flex items-center gap-0.5 self-end text-sm font-semibold">
                          {row.status === 'done' ? <Check size={16} strokeWidth={3} className="text-primary" aria-hidden /> : row.status === 'revisit' ? <RotateCcw size={11} aria-hidden /> : null}
                          {row.status !== 'done' && `${row.done}/${row.total}`}
                        </span>
                      </Link>
                    ) : (
                      <span className={cx('flex h-16 px-2 py-1 text-sm text-ink-3', !inMonth && 'opacity-45')}>{Number(d.slice(8))}</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
        <span className="inline-flex items-center gap-1"><Check size={12} aria-hidden /> Done</span>
        <span className="inline-flex items-center gap-1"><RotateCcw size={11} aria-hidden /> Revisit</span>
        <span>n/m = tasks done</span>
        <span>Red outline = missed</span>
        <span>Blank = rest day</span>
      </p>
    </div>
  )
}

/** The parts of the project. Each one is a boss whose HP is the builds still to do. */
function Bosses() {
  const { planTasks, states, profile, actions, schedule, today } = useApp()
  const builds = planTasks.filter((t) => t.kind === 'build' && t.origin === 'workbook')
  const groups = useMemo(() => {
    const m = new Map<MilestoneId, Task[]>()
    for (const t of builds) {
      const k = milestoneOf(t)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(t)
    }
    return m
  }, [builds])
  const doneIn = (id: MilestoneId) => (groups.get(id) ?? []).filter((t) => states[t.id]?.status === 'done').length
  const [openId, setOpenId] = useState<MilestoneId | null>(null)
  const list = MILESTONES.filter((m) => groups.has(m.id))
  const missing = (m: (typeof MILESTONES)[number]) => m.deps.filter((d) => groups.has(d as MilestoneId) && doneIn(d as MilestoneId) === 0)
  const facing = list.find((m) => doneIn(m.id) < groups.get(m.id)!.length && !missing(m).length)?.id
  const [repo, setRepo] = useState(profile?.repoUrl ?? '')
  const repoValid = repo === '' || /^https:\/\/\S+$/.test(repo)
  return (
    <div className="mt-3 space-y-4">
      {builds.length === 0 && <Empty title="No build tasks in this plan">Custom plans include build tasks only for the topics you selected.</Empty>}
      <ol className="bosses">
        {list.map((m) => {
          const parts = groups.get(m.id)!
          const done = doneIn(m.id), left = parts.length - done
          const missingDeps = missing(m)
          const beaten = left === 0
          const open = openId === m.id
          return (
            <li key={m.id} className="boss win" data-open={open || undefined}>
              <div className="boss-gate">
                <img src={bossArt(m.id)} alt="" loading="lazy" data-beaten={beaten || undefined} />
                <p className="quest-gain"><span>{beaten ? 'Beaten' : m.id === facing ? 'Facing now' : done ? 'Wounded' : 'Waiting'}</span></p>
              </div>
              <div className="boss-body">
                <h2 className="heading text-[1.3rem]">{m.name}</h2>
                <div className="hp mt-2.5" role="meter" aria-label={`${m.name} HP`} aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={left} aria-valuetext={`${left} of ${parts.length} builds left`}>
                  <span style={{ '--fill': left / parts.length } as React.CSSProperties} />
                </div>
                <p className="mt-1.5 flex justify-between gap-3 text-sm"><span className="font-bold">HP {left} / {parts.length}</span><span className="text-ink-2">{beaten ? 'All builds done' : `${done} build${done === 1 ? '' : 's'} done`}</span></p>
                {missingDeps.length > 0 && !beaten && <p className="mt-2 text-sm font-medium text-amber-ink">Depends on {missingDeps.map((d) => MILESTONES.find((x) => x.id === d)!.name).join(', ')}</p>}
                <button type="button" className="btn mt-4 w-full" aria-expanded={open} onClick={() => setOpenId(open ? null : m.id)}>
                  {open ? 'Hide builds' : `Show ${parts.length} build${parts.length === 1 ? '' : 's'}`}
                  <ChevronDown size={15} aria-hidden className={cx('transition-transform duration-200', open && 'rotate-180')} />
                </button>
                {open && (
                  <ol className="mt-3 divide-y divide-rule border-t border-rule">
                    {parts.map((t) => {
                      const st = states[t.id]?.status ?? 'todo'
                      const blockedBy = st !== 'done' ? missingDeps : []
                      const prereqTask = blockedBy.length ? (groups.get(blockedBy[0] as MilestoneId) ?? []).find((x) => states[x.id]?.status !== 'done') : null
                      const date = schedule?.dateOf.get(t.id)
                      return (
                        <li key={t.id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_16rem]">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
                              <span>Workbook day {t.day}</span>
                              {date && <span>· {date < today && st !== 'done' ? 'was due' : 'scheduled'} {formatDate(date, 'weekday')}</span>}
                              <StatusBadge status={st} />
                            </div>
                            <p className="mt-1">{t.title}</p>
                            {blockedBy.length > 0 && prereqTask && (
                              <p className="mt-1.5 bg-amber-wash px-3 py-2 text-sm text-ink">
                                Builds on {MILESTONES.find((x) => x.id === blockedBy[0])!.name}, which has no finished builds yet. Do the prerequisite first (<Link className="underline" to={`/day/${schedule?.dateOf.get(prereqTask.id) ?? ''}`}>{titleLines(prereqTask.title).head.slice(0, 60)}</Link>) or treat this as a standalone exercise with in-memory fictional data.
                              </p>
                            )}
                          </div>
                          <div className="space-y-2">
                            {isCodeTask(t) && <Link className="link text-sm" to={`/practice/${t.id}/code`}>Code</Link>}
                            <SavedText task={t} field="evidenceUrl" label="Evidence" type="url" multiline={false} placeholder="https://github.com/…/commit/…" />
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="panel flex flex-wrap items-end gap-x-3 gap-y-3">
        <div className="min-w-[16rem] flex-1">
          <label className="label" htmlFor="repo">
            Your project repository
          </label>
          <input id="repo" className="field" type="url" inputMode="url" placeholder="https://github.com/you/purchase-approvals" value={repo} aria-invalid={!repoValid} onChange={(e) => setRepo(e.target.value)} />
          {!repoValid && <p className="mt-1 text-sm text-danger">Use a full https:// link.</p>}
        </div>
        <button className="btn" disabled={!repoValid || repo === (profile?.repoUrl ?? '')} onClick={() => actions.updateProfile({ repoUrl: repo || undefined })}>
          Save link
        </button>
        {profile?.repoUrl && (
          <a className="btn btn-ghost" href={profile.repoUrl} target="_blank" rel="noopener noreferrer">
            Open repository
          </a>
        )}
        <p className="hint w-full">The purchase approval app uses fictional purchase data only. Attach a commit link to any build as evidence.</p>
      </div>
    </div>
  )
}
