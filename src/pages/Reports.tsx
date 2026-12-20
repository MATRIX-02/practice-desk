import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, BarChart3, ChevronRight, Table2 } from 'lucide-react'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { addDays, formatDate, formatMinutes, mondayOf } from '../domain/dates'
import { buildReport, type Report, type TopicRow, type Window } from '../domain/reports'
import { RESULT_LABEL } from '../domain/reviews'
import { activityByDate } from '../domain/streak'
import { Empty, Meter, PageHeader, Pct, cx } from '../ui/ui'

type Range = '7' | '30' | 'all' | 'custom'

export default function ReportsPage() {
  const app = useApp()
  const { today, plan, tz, workbookTasks, planTasks, taskById, states, attempts, sessions, reviews, schedule, template } = app
  const [range, setRange] = useState<Range>('30')
  const [from, setFrom] = useState(addDays(today, -29))
  const [to, setTo] = useState(today)
  const window: Window = range === 'all' ? { from: null, to: null } : range === 'custom' ? { from, to } : { from: addDays(today, -(Number(range) - 1)), to: today }
  const report = useMemo(
    () => (schedule ? buildReport({ today, window, workbookTasks, planTasks, allTasks: taskById, states, attempts, sessions, reviews, schedule, templateDays: template.days.length }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [today, window.from, window.to, workbookTasks, planTasks, taskById, states, attempts, sessions, reviews, schedule, template],
  )
  if (!report || !plan) return null
  const customized = plan.mode === 'custom'
  const windowLabel = range === 'all' ? 'all time' : range === 'custom' ? `${formatDate(from)} – ${formatDate(to)}` : `last ${range} days`
  return (
    <div>
      <PageHeader
        title="Reports"
        sub={
          <>
            {plan.name} · {tz} · filtered metrics cover <strong className="font-medium text-ink">{windowLabel}</strong>
          </>
        }
      >
        <Link className="btn" to="/journal">Daily journal</Link>
        <div className="segmented" role="group" aria-label="Date range">
          {(
            [
              ['7', '7 days'],
              ['30', '30 days'],
              ['all', 'All time'],
              ['custom', 'Custom'],
            ] as [Range, string][]
          ).map(([v, l]) => (
            <button key={v} className="tab" aria-pressed={range === v} onClick={() => setRange(v)}>
              {l}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input aria-label="From" type="date" className="field h-8 min-h-0 w-auto py-0" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <span className="text-ink-3">to</span>
            <input aria-label="To" type="date" className="field h-8 min-h-0 w-auto py-0" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
      </PageHeader>

      <Metrics report={report} customized={customized} />

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <WeeklyChart report={report} />
        <ActivityCalendar window={window} />
      </div>

      <TopicTable report={report} />

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <WeakAreas report={report} />
        <ReviewLoad report={report} />
      </div>
      <RecentMistakes report={report} />
    </div>
  )
}

function Metric({ label, children, note, scope }: { label: string; children: React.ReactNode; note?: React.ReactNode; scope: 'lifetime' | 'window' }) {
  return (
    <div className="border-b border-rule px-4 py-3 sm:border-r [&:nth-child(2n)]:sm:border-r-0 lg:[&:nth-child(2n)]:border-r lg:[&:nth-child(4n)]:border-r-0">
      <dt className="flex items-center justify-between gap-2 text-xs text-ink-3">
        {label}
        <span className="tag">{scope === 'lifetime' ? 'Lifetime' : 'In range'}</span>
      </dt>
      <dd className="mt-1 text-[0.95rem] font-semibold">{children}</dd>
      {note && <dd className="mt-0.5 text-xs text-ink-3">{note}</dd>}
    </div>
  )
}

function Metrics({ report: r, customized }: { report: Report; customized: boolean }) {
  return (
    <dl className="mt-5 grid overflow-hidden rounded-md border border-rule bg-raised sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Curriculum progress" scope="lifetime" note={`${r.curriculum.days.num} of ${r.curriculum.days.den} original days complete`}>
        <Pct num={r.curriculum.blocks.num} den={r.curriculum.blocks.den} empty="—" />
        <span className="ml-1 text-xs font-normal text-ink-3">blocks</span>
      </Metric>
      <Metric label={customized ? 'Active plan progress' : 'Active plan progress (40-week plan)'} scope="lifetime" note={customized ? 'Required tasks in your custom plan' : 'Same as curriculum while you use the original plan'}>
        <Pct num={r.activePlan.num} den={r.activePlan.den} empty="—" />
      </Metric>
      <Metric label="Independent solve rate" scope="window" note="Latest outcome per distinct coding problem">
        <Pct num={r.independentRate.num} den={r.independentRate.den} />
      </Metric>
      <Metric label="First-attempt success" scope="window" note="Solved independently on the first recorded attempt">
        <Pct num={r.firstAttempt.num} den={r.firstAttempt.den} />
      </Metric>
      <Metric label="Study time logged" scope="window" note={`Planned ${formatMinutes(r.plannedMinutes)} · only timed or logged sessions count`}>
        {r.studySeconds ? formatMinutes(r.studySeconds / 60) : <span className="text-ink-3">No sessions logged</span>}
      </Metric>
      <Metric label="Review load" scope="lifetime" note={r.reviewLoad.byTopic.length ? r.reviewLoad.byTopic.slice(0, 2).map((t) => `${t.topic} ${t.count}`).join(' · ') : 'Open items due today or overdue'}>
        <span className="tabular-nums">{r.reviewLoad.total}</span> <span className="text-xs font-normal text-ink-3">due or overdue</span>
      </Metric>
      <Metric label="Consistency" scope="lifetime" note="Scheduled days completed on time ÷ scheduled days that have ended">
        <Pct num={r.consistency.num} den={r.consistency.den} empty="No scheduled days have ended" />
      </Metric>
      <Metric label="Streak" scope="lifetime" note="Scheduled study days; rest days do not count">
        <span className="tabular-nums">{r.consistency.current}</span> <span className="text-xs font-normal text-ink-3">current</span> · <span className="tabular-nums">{r.consistency.longest}</span> <span className="text-xs font-normal text-ink-3">longest</span>
      </Metric>
    </dl>
  )
}

function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </div>
  )
}

function ViewToggle({ table, setTable }: { table: boolean; setTable: (v: boolean) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Display as">
      <button className="tab px-2" aria-pressed={!table} onClick={() => setTable(false)} aria-label="Chart">
        <BarChart3 size={14} aria-hidden />
      </button>
      <button className="tab px-2" aria-pressed={table} onClick={() => setTable(true)} aria-label="Table">
        <Table2 size={14} aria-hidden />
      </button>
    </div>
  )
}

function WeeklyChart({ report }: { report: Report }) {
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const { today } = useApp()
  const weeks = report.weekly.filter((w) => w.week <= today).slice(-12)
  const max = Math.max(60, ...weeks.map((w) => Math.max(w.plannedMinutes, w.loggedSeconds / 60)))
  const H = 160
  const niceMax = Math.ceil(max / 60) * 60
  const ticks = [0, niceMax / 2, niceMax]
  const anyLogged = weeks.some((w) => w.loggedSeconds > 0)
  // At least 12 week slots wide so a short range never stretches a single bar across the card.
  const VBW = Math.max(12, weeks.length) * 40 + 36
  return (
    <section className="rounded-md border border-rule bg-raised p-4" aria-labelledby="wk-h">
      <SectionHead title="Planned vs logged time by week">
        <ViewToggle table={table} setTable={setTable} />
      </SectionHead>
      <h2 id="wk-h" className="sr-only">
        Planned vs logged time by week
      </h2>
      {weeks.length === 0 ? (
        <Empty bare title="No weeks in this range yet">Planned time appears once a scheduled week falls in the selected range.</Empty>
      ) : table ? (
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Week of</th>
                <th className="num">Planned</th>
                <th className="num">Logged</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week}>
                  <td>{formatDate(w.week, 'weekday')}</td>
                  <td className="num">{formatMinutes(w.plannedMinutes)}</td>
                  <td className="num">{w.loggedSeconds ? formatMinutes(w.loggedSeconds / 60) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-4 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-3 rounded-[2px] border-[1.5px] border-[var(--chart-planned)]" /> Planned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-3 rounded-[2px] bg-[var(--chart-logged)]" /> Logged
            </span>
            {!anyLogged && <span className="text-ink-3">No sessions logged yet. Use a task's timer or "Log minutes".</span>}
          </div>
          <div className="relative">
            <svg viewBox={`0 0 ${VBW} ${H + 22}`} preserveAspectRatio="xMinYMid meet" className="h-[200px] w-full" role="img" aria-label={`Bar chart of planned and logged minutes for ${weeks.length} weeks. Use the table view for exact values.`}>
              {ticks.map((t) => {
                const y = H - (t / niceMax) * H + 2
                return (
                  <g key={t}>
                    <line x1={34} x2={VBW} y1={y} y2={y} stroke="var(--rule)" />
                    <text x={30} y={y + 3} textAnchor="end" fontSize={9} fill="var(--ink-3)" className="tabular-nums">
                      {t / 60}h
                    </text>
                  </g>
                )
              })}
              {weeks.map((w, i) => {
                const x = 40 + i * 40
                const ph = (w.plannedMinutes / niceMax) * H
                const lh = (w.loggedSeconds / 60 / niceMax) * H
                return (
                  <g key={w.week} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                    <rect x={x - 2} y={0} width={36} height={H + 22} fill={hover === i ? 'var(--paper-hover)' : 'transparent'} />
                    {ph > 0 && <path d={barPath(x + 1, H + 2 - ph, 14, ph)} fill="none" stroke="var(--chart-planned)" strokeWidth={1.5} />}
                    {lh > 0 && <path d={barPath(x + 17, H + 2 - lh, 14, lh)} fill="var(--chart-logged)" />}
                    <text x={x + 16} y={H + 16} textAnchor="middle" fontSize={9} fill="var(--ink-3)">
                      {formatDate(w.week, 'weekday').split(' ').slice(1).join(' ')}
                    </text>
                  </g>
                )
              })}
            </svg>
            {hover !== null && weeks[hover] && (
              <div className="pointer-events-none absolute top-0 rounded-sm border border-rule-strong bg-raised px-2.5 py-1.5 text-xs shadow-[var(--lift-1)]" style={{ left: `min(calc(${((40 + hover * 40) / VBW) * 100}% + 8px), calc(100% - 10rem))` }}>
                <p className="font-semibold">Week of {formatDate(weeks[hover].week, 'weekday')}</p>
                <p className="tabular-nums">Planned {formatMinutes(weeks[hover].plannedMinutes)}</p>
                <p className="tabular-nums">Logged {weeks[hover].loggedSeconds ? formatMinutes(weeks[hover].loggedSeconds / 60) : 'none'}</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/** Bar with 4px rounded top, square at the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2)
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

function ActivityCalendar({ window }: { window: Window }) {
  const { sessions, attempts, states, today } = useApp()
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const completions = Object.values(states)
    .filter((s) => s.status === 'done' && s.completedLocalDate)
    .map((s) => ({ localDate: s.completedLocalDate! }))
  const act = activityByDate(sessions, completions, attempts)
  const end = window.to ?? today
  const startCandidate = window.from ?? addDays(end, -7 * 18 + 1)
  const start = mondayOf(startCandidate < addDays(end, -7 * 26) ? addDays(end, -7 * 26) : startCandidate)
  const weeks: string[][] = []
  for (let w = start; w <= end; w = addDays(w, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)))
  const level = (d: string) => {
    const a = act.get(d)
    if (!a) return 0
    const score = a.seconds / 60 + a.completions * 20 + a.attempts * 10
    return score === 0 ? 0 : score < 30 ? 1 : score < 75 ? 2 : score < 150 ? 3 : 4
  }
  const activeDays = [...act.entries()].filter(([d]) => d >= start && d <= end)
  return (
    <section className="rounded-md border border-rule bg-raised p-4" aria-labelledby="act-h">
      <SectionHead title="Activity">
        <ViewToggle table={table} setTable={setTable} />
      </SectionHead>
      <h2 id="act-h" className="sr-only">
        Activity calendar
      </h2>
      <p className="mb-3 text-xs text-ink-3">Actual activity, including optional Sunday work: logged minutes, completions and attempts. Separate from the streak.</p>
      {activeDays.length === 0 ? (
        <Empty bare title="No activity recorded in this range">Checking a task, logging time or recording an attempt adds a day here.</Empty>
      ) : table ? (
        <div className="max-h-72 overflow-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Minutes</th>
                <th className="num">Completions</th>
                <th className="num">Attempts</th>
              </tr>
            </thead>
            <tbody>
              {activeDays
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([d, a]) => (
                  <tr key={d}>
                    <td><Link className="link" to={'/journal/' + d}>{formatDate(d, 'weekday')}</Link></td>
                    <td className="num">{Math.round(a.seconds / 60)}</td>
                    <td className="num">{a.completions}</td>
                    <td className="num">{a.attempts}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative overflow-x-auto">
          <div className="flex gap-[3px]" role="group" aria-label={`Activity calendar: ${activeDays.length} active days between ${formatDate(start)} and ${formatDate(end)}. Use the table view for details.`}>
            <div className="mr-1 grid grid-rows-7 gap-[3px] text-[0.625rem] text-ink-3">
              {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => (
                <span key={i} className="h-[13px] leading-[13px]">
                  {d}
                </span>
              ))}
            </div>
            {weeks.map((wk) => (
              <div key={wk[0]} className="grid grid-rows-7 gap-[3px]">
                {wk.map((d) => (
                  <Link to={'/journal/' + d} aria-label={'Journal for ' + formatDate(d, 'weekday')} hidden={d > end}
                    key={d}
                    onMouseEnter={() => setHover(d)}
                    onMouseLeave={() => setHover(null)}
                    className={cx('size-[13px] rounded-[3px]', d > end && 'opacity-0')}
                    style={{ background: `var(--heat-${level(d)})` }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-[0.6875rem] text-ink-3">
            <span aria-live="polite">
              {hover
                ? `${formatDate(hover, 'weekday')}: ${Math.round((act.get(hover)?.seconds ?? 0) / 60)} min, ${act.get(hover)?.completions ?? 0} completions, ${act.get(hover)?.attempts ?? 0} attempts`
                : `${activeDays.length} active days`}
            </span>
            <span className="flex items-center gap-1">
              Less
              {[0, 1, 2, 3, 4].map((l) => (
                <span key={l} className="size-[11px] rounded-[2px]" style={{ background: `var(--heat-${l})` }} />
              ))}
              More
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

type SortKey = 'topic' | 'assigned' | 'completed' | 'remaining' | 'lastStudied' | 'dueReviews' | 'seconds'

function TopicTable({ report }: { report: Report }) {
  const { taskById } = useApp()
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'assigned', dir: -1 })
  const [openDsa, setOpenDsa] = useState(false)
  const rows = [...report.topics].sort((a, b) => {
    const va = a[sort.k] ?? ''
    const vb = b[sort.k] ?? ''
    return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir
  })
  const head = (k: SortKey, label: string, num = false) => (
    <th className={num ? 'num' : ''} aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ k, dir: s.k === k ? ((-s.dir) as 1 | -1) : -1 }))}>
        {label}
        {sort.k === k && (sort.dir === 1 ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
      </button>
    </th>
  )
  return (
    <section className="mt-8" aria-labelledby="topics-h">
      <h2 id="topics-h" className="mb-3 text-base font-semibold">
        Topics
      </h2>
      <p className="-mt-2 mb-3 text-xs text-ink-3">Completion counts required tasks by primary topic. It is not a proficiency score. A watched lesson does not show coding ability.</p>
      <div className="overflow-x-auto rounded-md border border-rule bg-raised">
        <table className="table min-w-[56rem]">
          <thead>
            <tr>
              {head('topic', 'Topic')}
              <th>Progress</th>
              {head('remaining', 'Remaining', true)}
              {head('lastStudied', 'Last studied')}
              {head('dueReviews', 'Due reviews', true)}
              {head('seconds', 'Hours logged', true)}
              <th>Evidence</th>
              <th>Next action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <TopicRowView key={t.topic} t={t} report={report} openDsa={openDsa} setOpenDsa={setOpenDsa} nextTitle={t.nextTaskId ? (taskById.get(t.nextTaskId)?.title ?? '').split('\n').join(' · ') : null} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function TopicRowView({ t, report, openDsa, setOpenDsa, nextTitle }: { t: TopicRow; report: Report; openDsa: boolean; setOpenDsa: (v: boolean) => void; nextTitle: string | null }) {
  const isDsa = t.topic === 'Data structures and algorithms'
  const design = /design/i.test(t.topic)
  return (
    <>
      <tr>
        <td className="font-medium">
          {isDsa ? (
            <button className="inline-flex items-center gap-1 text-left" aria-expanded={openDsa} onClick={() => setOpenDsa(!openDsa)}>
              <ChevronRight size={14} aria-hidden className={cx('transition-transform', openDsa && 'rotate-90')} />
              {t.topic}
            </button>
          ) : (
            t.topic
          )}
        </td>
        <td className="min-w-48">
          <Meter num={t.completed} den={t.assigned} label={`${t.topic} completion`} />
        </td>
        <td className="num">{t.remaining}</td>
        <td className="tabular-nums text-ink-2">{t.lastStudied ? formatDate(t.lastStudied, 'weekday') : '—'}</td>
        <td className="num">{t.dueReviews || <span className="text-ink-3">0</span>}</td>
        <td className="num">{t.seconds ? (t.seconds / 3600).toFixed(1) : <span className="text-ink-3">0</span>}</td>
        <td className="text-ink-2">
          {design && t.rubric ? `Rubric ${t.rubric.num}/${t.rubric.den}` : null}
          {t.evidence ? `${design && t.rubric ? ' · ' : ''}${t.evidence} commit${t.evidence === 1 ? '' : 's'}` : null}
          {!t.evidence && !(design && t.rubric) && <span className="text-ink-3">—</span>}
        </td>
        <td>
          <Link className="link text-sm" to={`/practice?topic=${encodeURIComponent(t.topic)}`}>
            {nextTitle ? `Practise · ${nextTitle.slice(0, 40)}${nextTitle.length > 40 ? '…' : ''}` : 'Practise'}
          </Link>
        </td>
      </tr>
      {isDsa &&
        openDsa &&
        report.patterns.map((p) => (
          <tr key={p.pattern} className="bg-paper text-[0.8125rem]">
            <td className="pl-10 text-ink-2">
              <Link className="hover:underline" to={`/practice?topic=${encodeURIComponent('Data structures and algorithms')}&subtopic=${encodeURIComponent(p.pattern)}`}>
                {p.pattern}
              </Link>
            </td>
            <td>
              <Meter num={p.completed} den={p.assigned} label={`${p.pattern} completion`} />
            </td>
            <td className="num">{p.assigned - p.completed}</td>
            <td colSpan={2} className="text-ink-2 tabular-nums">
              {p.attempts ? `${p.attempts} attempt${p.attempts === 1 ? '' : 's'} · ${p.uniqueProblems} unique problem${p.uniqueProblems === 1 ? '' : 's'}` : 'No attempts yet'}
            </td>
            <td colSpan={3} className="text-ink-2 tabular-nums">
              {p.uniqueProblems ? `${p.independentLatest} of ${p.uniqueProblems} independent (latest)` : ''}
            </td>
          </tr>
        ))}
    </>
  )
}

function WeakAreas({ report }: { report: Report }) {
  return (
    <section className="rounded-md border border-rule bg-raised p-4" aria-labelledby="weak-h">
      <h2 id="weak-h" className="mb-3 text-base font-semibold">
        Where you needed help
      </h2>
      {report.weakAreas.length === 0 ? (
        <Empty bare title="No assisted attempts in this range">Weak areas appear after hints, viewed solutions or unsolved attempts, always with their sample size.</Empty>
      ) : (
        <ul className="space-y-2">
          {report.weakAreas.slice(0, 8).map((w) => {
            return (
              <li key={w.key} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2 last:border-0">
                <p className="text-sm">
                  <strong className="font-semibold">{w.key}</strong>
                  {!w.verdict && <span className="ml-2 rounded-xs bg-sunk px-1 text-xs text-ink-3">Too few attempts</span>}
                  <span className="block text-ink-2">{w.text}</span>
                </p>
                <Link className="btn btn-sm" to={`/practice?${new URLSearchParams(isTopicName(w.key) ? { topic: w.key } : { topic: 'Data structures and algorithms', subtopic: w.key }).toString()}`}>
                  Practise
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function isTopicName(k: string) {
  return ['Java', 'Data structures and algorithms', 'Frontend system design', 'React and TypeScript', 'Testing', 'SQL and databases', 'Spring Boot and backend', 'Web fundamentals', 'Backend system design', 'DevOps and cloud', 'Interview preparation', 'Low-level design', 'Agentic AI'].includes(k)
}

function ReviewLoad({ report }: { report: Report }) {
  return (
    <section className="rounded-md border border-rule bg-raised p-4" aria-labelledby="load-h">
      <h2 id="load-h" className="mb-3 text-base font-semibold">
        Review load <span className="text-sm font-normal text-ink-3">· {report.reviewLoad.total} due or overdue</span>
      </h2>
      {report.reviewLoad.total === 0 ? (
        <Empty bare title="Nothing due">Open retries and recall checks show up here by topic and mistake type.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="label">By topic</p>
            <ul className="space-y-1 text-sm">
              {report.reviewLoad.byTopic.map((t) => (
                <li key={t.topic} className="flex justify-between gap-2">
                  <span>{t.topic}</span>
                  <span className="tabular-nums">{t.count}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="label">By mistake type</p>
            <ul className="space-y-1 text-sm">
              {report.reviewLoad.byMistake.map((t) => (
                <li key={t.type} className="flex justify-between gap-2">
                  <span>{t.type}</span>
                  <span className="tabular-nums">{t.count}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}

function RecentMistakes({ report }: { report: Report }) {
  const { taskById } = useApp()
  return (
    <section className="mt-8" aria-labelledby="mist-h">
      <h2 id="mist-h" className="mb-3 text-base font-semibold">
        Recent mistakes
      </h2>
      {report.recentMistakes.length === 0 ? (
        <Empty title="No attempts yet">Mistakes you record with a hint, viewed solution or unsolved attempt are listed here.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-md border border-rule bg-raised">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Problem</th>
                <th>Outcome</th>
                <th>Mistake</th>
              </tr>
            </thead>
            <tbody>
              {report.recentMistakes.map((a) => {
                const t = taskById.get(a.taskId)
                return (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap tabular-nums">{formatDate(a.localDate, 'weekday')}</td>
                    <td>{t ? (t.problemSlug ? problemName(t) : titleLines(t.title).head) : a.problemId}</td>
                    <td className="text-amber-ink">{RESULT_LABEL[a.result]}</td>
                    <td className="text-ink-2">{[a.mistakeType, a.mistake].filter(Boolean).join(': ') || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
