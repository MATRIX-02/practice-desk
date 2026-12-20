import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlertTriangle, CalendarRange, Check, Compass, ChevronDown, ChevronLeft, ChevronRight, FolderGit2, ListTree, Play, RotateCcw, Search, SkipForward, SlidersHorizontal } from 'lucide-react'
import { useSelection } from '../ui/motion'
import { useApp } from '../data/AppData'
import { titleLines } from '../domain/curriculum'
import { addDays, formatDate, mondayOf, WEEKDAY_SHORT } from '../domain/dates'
import { planWeek, requiredOn } from '../domain/schedule'
import { dayProgress, STATUS_LABEL } from '../domain/status'
import { MILESTONES, milestoneOf, type MilestoneId } from '../domain/topics'
import { isCodeTask } from '../domain/codeTasks'
import { TreasureMap } from '../components/map/TreasureMap'
import type { DateKey, Task, TaskStatus } from '../domain/types'
import { SavedText } from '../components/TaskParts'
import { Empty, Meter, PageHeader, StatusBadge, cx } from '../ui/ui'

type Tab = 'weeks' | 'calendar' | 'map' | 'project'

export default function RoadmapPage({ tab: initial }: { tab?: Tab }) {
  const [params, setParams] = useSearchParams()
  const view = params.get('view')
  const tab: Tab = initial ?? (view === 'calendar' || view === 'project' || view === 'map' ? view : 'weeks')
  const navigate = useNavigate()
  const setTab = (t: Tab) => (t === 'project' ? navigate('/roadmap/project') : navigate(`/roadmap${t === 'weeks' ? '' : `?view=${t}`}`))
  const tabs = useSelection<HTMLDivElement>(tab)
  return (
    <div>
      <PageHeader title="Roadmap" sub="The whole plan in its original order. History stays put; changes apply to future dates only.">
        <div className="segmented sliding-nav" ref={tabs} role="tablist" aria-label="Roadmap view">
          <button role="tab" className="tab" aria-selected={tab === 'weeks'} onClick={() => setTab('weeks')}>
            <ListTree size={14} aria-hidden /> Weeks
          </button>
          <button role="tab" className="tab" aria-selected={tab === 'calendar'} onClick={() => setTab('calendar')}>
            <CalendarRange size={14} aria-hidden /> Calendar
          </button>
          <button role="tab" className="tab" aria-selected={tab === 'map'} onClick={() => setTab('map')}>
            <Compass size={14} aria-hidden /> Map
          </button>
          <button role="tab" className="tab" aria-selected={tab === 'project'} onClick={() => setTab('project')}>
            <FolderGit2 size={14} aria-hidden /> Project
          </button>
        </div>
        <Link className="btn" to="/settings/customize">
          <SlidersHorizontal size={15} aria-hidden /> Customize plan
        </Link>
      </PageHeader>
      {tab === 'project' ? (
        <ProjectView />
      ) : (
        <Plan tab={tab} params={params} setParams={setParams} />
      )}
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

function Plan({ tab, params, setParams }: { tab: Tab; params: URLSearchParams; setParams: ReturnType<typeof useSearchParams>[1] }) {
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
  const reset = () => setParams(tab === 'weeks' ? {} : { view: tab }, { replace: true })
  const filtered = !!(q || topic || week || status || from || to || overdue)
  const activeFilters = [topic, week, status, from, to].filter(Boolean).length
  const [showFilters, setShowFilters] = useState(false)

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

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-2">
        {firstOpen && (
          <button className="btn btn-primary" onClick={() => navigate(firstOpen.date === today ? '/' : `/day/${firstOpen.date}`)}>
            <Play size={14} aria-hidden /> Resume
          </button>
        )}
        {nextUnfinished && (
          <button className="btn" onClick={() => (document.getElementById(`week-${mondayOf(nextUnfinished.date)}`) ?? document.getElementById(`map-week-${mondayOf(nextUnfinished.date)}`))?.scrollIntoView({ behavior: 'smooth', block: 'center' }) ?? navigate(`/day/${nextUnfinished.date}`)}>
            <SkipForward size={14} aria-hidden /> Next unfinished
          </button>
        )}
        <button className="btn" aria-pressed={overdue} onClick={() => set('overdue', overdue ? '' : '1')}>
          <AlertTriangle size={14} aria-hidden /> {overdue ? 'Showing missed days' : `Show missed days (${missed})`}
        </button>
        {filtered && (
          <button className="btn btn-ghost" onClick={reset}>
            <RotateCcw size={14} aria-hidden /> Reset filters
          </button>
        )}
      </div>
      <div className="inset mt-4 grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,2fr)_repeat(5,minmax(0,1fr))]">
        <button type="button" className="btn justify-between sm:hidden" aria-expanded={showFilters} aria-controls="rm-filters" onClick={() => setShowFilters((v) => !v)}>
          Filters{activeFilters ? ` (${activeFilters} on)` : ''}
          <SlidersHorizontal size={14} aria-hidden />
        </button>
        <div className="relative">
          <label htmlFor="rm-q" className="sr-only">
            Search problems, skills, instructors or project features
          </label>
          <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
          <input id="rm-q" className="field pl-8" placeholder="Problem, skill, instructor, feature…" value={q} onChange={(e) => set('q', e.target.value)} />
        </div>
        <select aria-label="Topic" className={cx('field', !showFilters && 'max-sm:hidden')} value={topic} onChange={(e) => set('topic', e.target.value)}>
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Week" className={cx('field', !showFilters && 'max-sm:hidden')} value={week} onChange={(e) => set('week', e.target.value)}>
          <option value="">All weeks</option>
          {Array.from({ length: weekCount }, (_, i) => (
            <option key={i} value={i + 1}>
              Week {i + 1}
            </option>
          ))}
        </select>
        <select aria-label="Status" className={cx('field', !showFilters && 'max-sm:hidden')} value={status} onChange={(e) => set('status', e.target.value)}>
          <option value="">Any status</option>
          {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <input aria-label="From date" type="date" className={cx('field', !showFilters && 'max-sm:hidden')} value={from} onChange={(e) => set('from', e.target.value)} />
        <input aria-label="To date" type="date" className={cx('field', !showFilters && 'max-sm:hidden')} value={to} onChange={(e) => set('to', e.target.value)} />
      </div>
      <p className="mt-2 text-sm text-ink-3" role="status">
        {visibleDays.length} of {days.length} scheduled days{filtered ? ' match' : ''}
      </p>
      {tab === 'calendar' ? (
        <CalendarView days={visibleDays} />
      ) : tab === 'map' ? (
        <TreasureMap
          days={days}
          visible={new Set(visibleDays.map((d) => d.date))}
          filtered={filtered}
          matchTask={filtered ? matchTask : null}
          renderWeek={(monday, list) => <WeekBlock key={monday} monday={monday} days={list} defaultOpen matchTask={filtered ? matchTask : null} />}
        />
      ) : weeks.length === 0 ? (
        <div className="mt-4">
          <Empty title="No days match these filters" action={<button className="btn btn-sm" onClick={reset}>Reset filters</button>}>
            Try a broader search, or clear the status and date filters.
          </Empty>
        </div>
      ) : (
        <ol className="mt-3 space-y-2">
          {weeks.map(([monday, list]) => (
            <WeekBlock key={monday} monday={monday} days={list} defaultOpen={filtered ? weeks.length <= 3 : monday === mondayOf(today)} matchTask={filtered ? matchTask : null} />
          ))}
        </ol>
      )}
    </div>
  )
}

function WeekBlock({ monday, days, defaultOpen, matchTask }: { monday: DateKey; days: DayRow[]; defaultOpen: boolean; matchTask: ((t: Task) => boolean) | null }) {
  const { plan, taskById, states, today } = useApp()
  const [open, setOpen] = useState(defaultOpen)
  const req = days.flatMap((d) => d.required)
  const done = req.filter((id) => states[id]?.status === 'done').length
  const focus = [...new Set(days.flatMap((d) => d.ids.map((id) => taskById.get(id)?.weekFocus)).filter(Boolean))]
  const n = plan ? planWeek(plan, monday) : 0
  const current = mondayOf(today) === monday
  return (
    <li id={`week-${monday}`} className={cx('scroll-mt-20 rounded-md border bg-raised', current ? 'border-edge shadow-[var(--lift-1)]' : 'border-rule-strong')}>
      <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <ChevronDown size={15} aria-hidden className={cx('text-ink-3 transition-transform', !open && '-rotate-90')} />
        <span className="w-20 font-semibold tabular-nums">Week {n}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-ink-2">{focus.join(' · ') || '—'}</span>
        {current && <span className="gold-chip">This week</span>}
        <span className="text-xs text-ink-3 tabular-nums">
          {formatDate(monday, 'weekday')} – {formatDate(addDays(monday, 6), 'weekday')}
        </span>
        <Meter num={done} den={req.length} label={`Week ${n} completion`} className="w-40" />
      </button>
      {open && (
        <ol className="divide-y divide-rule border-t border-rule">
          {days.map((d) => {
            const unfinished = d.required.filter((id) => states[id]?.status !== 'done')
            const shown = matchTask ? d.ids.filter((id) => matchTask(taskById.get(id)!)) : unfinished
            const late = d.date < today && d.status !== 'done'
            return (
              <li key={d.date} className="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[9rem_7rem_4rem_1fr]">
                <Link to={d.date === today ? '/' : `/day/${d.date}`} className="link text-sm font-medium tabular-nums">
                  {formatDate(d.date, 'weekday')}
                </Link>
                <span className="flex items-center gap-1.5">
                  <StatusBadge status={d.status} />
                </span>
                <span className="text-sm text-ink-2 tabular-nums">
                  {d.done} of {d.total}
                </span>
                <span className="min-w-0 text-sm text-ink-2">
                  {late && <span className="mr-2 font-medium text-danger">Missed</span>}
                  {shown.length ? (
                    shown.map((id, i) => (
                      <span key={id}>
                        {i > 0 && <span className="text-ink-3"> · </span>}
                        {titleLines(taskById.get(id)?.title ?? id).head}
                      </span>
                    ))
                  ) : (
                    <span className="text-ink-3">{d.status === 'done' ? 'All done' : '—'}</span>
                  )}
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
    <div className="mt-4 max-w-2xl">
      <div className="mb-2 flex items-center gap-2">
        <button className="btn btn-icon btn-sm" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft size={15} />
        </button>
        <h2 className="w-40 text-center text-sm font-semibold" aria-live="polite">
          {label}
        </h2>
        <button className="btn btn-icon btn-sm" aria-label="Next month" onClick={() => shift(1)}>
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
              <th key={d} scope="col" className="pb-1 text-xs font-medium text-ink-3">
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
                          'flex h-12 flex-col justify-between rounded-sm border px-1.5 py-1 transition-colors hover:border-rule-strong',
                          row.status === 'done' ? 'border-ink bg-ink text-on-ink' : row.status === 'revisit' ? 'border-amber-rich bg-amber text-on-amber' : late ? 'border-[color-mix(in_oklch,var(--danger)_35%,transparent)] bg-danger-wash/60' : 'border-rule bg-raised',
                          d === today && 'outline-2 outline-offset-1 outline-[var(--ink)]',
                          !inMonth && 'opacity-45',
                        )}
                      >
                        <span className="text-xs tabular-nums">{Number(d.slice(8))}</span>
                        <span className="flex items-center gap-0.5 self-end text-[0.6875rem] font-semibold tabular-nums">
                          {row.status === 'done' ? <Check size={12} strokeWidth={2.5} aria-hidden /> : row.status === 'revisit' ? <RotateCcw size={11} aria-hidden /> : null}
                          {row.status !== 'done' && `${row.done}/${row.total}`}
                        </span>
                      </Link>
                    ) : (
                      <span className={cx('flex h-12 rounded-sm px-1.5 py-1 text-xs text-ink-3 tabular-nums', !inMonth && 'opacity-45')}>{Number(d.slice(8))}</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
        <span className="inline-flex items-center gap-1"><Check size={12} aria-hidden /> Done</span>
        <span className="inline-flex items-center gap-1"><RotateCcw size={11} aria-hidden /> Revisit</span>
        <span>n/m = tasks done</span>
        <span>Red outline = missed</span>
        <span>Blank = rest day</span>
      </p>
    </div>
  )
}

function ProjectView() {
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
  const [repo, setRepo] = useState(profile?.repoUrl ?? '')
  const repoValid = repo === '' || /^https:\/\/\S+$/.test(repo)
  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-end gap-3 rounded-md border border-rule bg-raised p-4">
        <div className="min-w-[16rem] flex-1">
          <label className="label" htmlFor="repo">
            Your project repository
          </label>
          <input id="repo" className="field" type="url" inputMode="url" placeholder="https://github.com/you/purchase-approvals" value={repo} aria-invalid={!repoValid} onChange={(e) => setRepo(e.target.value)} />
          {!repoValid && <p className="mt-1 text-[0.8125rem] text-danger">Use a full https:// link.</p>}
        </div>
        <button className="btn" disabled={!repoValid || repo === (profile?.repoUrl ?? '')} onClick={() => actions.updateProfile({ repoUrl: repo || undefined })}>
          Save link
        </button>
        {profile?.repoUrl && (
          <a className="btn btn-ghost" href={profile.repoUrl} target="_blank" rel="noopener noreferrer">
            Open repository
          </a>
        )}
        <p className="w-full text-xs text-ink-3">The purchase approval app uses fictional purchase data only. Attach a commit link to any build as evidence.</p>
      </div>
      {builds.length === 0 && <Empty title="No build tasks in this plan">Custom plans include build tasks only for the topics you selected.</Empty>}
      <ol className="space-y-3">
        {MILESTONES.filter((m) => groups.has(m.id)).map((m) => {
          const list = groups.get(m.id)!
          const done = doneIn(m.id)
          const missingDeps = m.deps.filter((d) => groups.has(d as MilestoneId) && doneIn(d as MilestoneId) === 0)
          return (
            <li key={m.id}>
              <details className="rounded-md border border-rule bg-raised" open={done > 0 && done < list.length}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                  <span className="min-w-40 flex-1 font-semibold">{m.name}</span>
                  {missingDeps.length > 0 && done < list.length && <span className="text-xs font-medium text-amber-ink">Depends on {missingDeps.map((d) => MILESTONES.find((x) => x.id === d)!.name).join(', ')}</span>}
                  <Meter num={done} den={list.length} label={`${m.name} builds done`} className="w-44" />
                </summary>
                <ol className="divide-y divide-rule border-t border-rule">
                  {list.map((t) => {
                    const st = states[t.id]?.status ?? 'todo'
                    const blockedBy = st !== 'done' ? missingDeps : []
                    const prereqTask = blockedBy.length ? (groups.get(blockedBy[0] as MilestoneId) ?? []).find((x) => states[x.id]?.status !== 'done') : null
                    const date = schedule?.dateOf.get(t.id)
                    return (
                      <li key={t.id} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_16rem]">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                            <span className="tabular-nums">Workbook day {t.day}</span>
                            {date && <span className="tabular-nums">· {date < today && st !== 'done' ? 'was due' : 'scheduled'} {formatDate(date, 'weekday')}</span>}
                            <StatusBadge status={st} />
                          </div>
                          <p className="mt-1 text-sm">{t.title}</p>
                          {blockedBy.length > 0 && prereqTask && (
                            <p className="mt-1.5 rounded-sm border border-amber-rich px-2 py-1.5 text-xs text-ink-2">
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
              </details>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
