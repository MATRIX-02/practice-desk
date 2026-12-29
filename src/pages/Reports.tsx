import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, BarChart3, ChevronRight, ScrollText, Swords, Table2, UserRound } from 'lucide-react'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { addDays, formatDate, formatMinutes, mondayOf } from '../domain/dates'
import { buildReport, type Report, type TopicRow, type Window } from '../domain/reports'
import { RESULT_LABEL } from '../domain/reviews'
import { activityByDate } from '../domain/streak'
import { Empty, Meter, Pct, cx } from '../ui/ui'
import { PageHead } from '../ui/PageHead'
import { PauseArt } from '../art/Scene'
import { usePlayer } from '../hunter/usePlayer'
import { Armoury, FireLadder, LiveHunter, Outfits, RankBadge, RankLadder, StatGrid, XpBar } from '../components/PlayerCard'

type Range = '7' | '30' | 'all' | 'custom'

export default function ReportsPage() {
  const app = useApp()
  const { today, plan, workbookTasks, planTasks, taskById, states, attempts, sessions, reviews, schedule, template } = app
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
    <div className="page">
      <PageHead
        place="status"
        title="Status"
        sub="Every number here is counted from work you finished."
      >
        <Link className="btn" to="/journal"><ScrollText size={16} aria-hidden /> Daily log</Link>
      </PageHead>
      <div className="page-body">
        <StatusWindow />
        <div className="mt-10 mb-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <h2 className="display mr-auto text-[2rem]">Records <span className="sr-only">, {windowLabel}</span></h2>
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
            <input aria-label="From" type="date" className="field w-auto" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <span className="text-ink-3">to</span>
            <input aria-label="To" type="date" className="field w-auto" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
        </div>

      <Metrics report={report} customized={customized} />

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <WeeklyChart report={report} />
        <ActivityCalendar window={window} />
      </div>

      <TopicTable report={report} />

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <WeakAreas report={report} />
        <ReviewLoad report={report} />
      </div>
      <RecentMistakes report={report} />
      </div>
    </div>
  )
}

/** The hunter's own screen: how strong they are, what they look like and what they carry. */
function StatusWindow() {
  const me = usePlayer()
  const { profile } = useApp()
  const name = profile?.displayName?.split(' ')[0]
  return (
    <>
      <div className="sheet">
        <section className="win opens sheet-stats" aria-labelledby="rank-h">
          <header className="win-head"><h2 className="heading"><span className="sign"><UserRound size={17} strokeWidth={2.4} aria-hidden /></span> Player</h2></header>
          <div className="flex items-center gap-5">
            <RankBadge rank={me.rank.id} size={84} />
            <div className="min-w-0 flex-1">
              <p id="rank-h" className="display text-[2.3rem]">Level {me.level}</p>
              <p className="font-semibold text-sys-ink">{name ? name + ', ' : ''}{me.stage.name}</p>
            </div>
          </div>
          <div className="mt-4"><XpBar me={me} /></div>
          <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm">
            <span className="font-semibold">{me.into} / {me.need} XP to level {me.level + 1}</span>
            <span className="text-ink-2">{me.xp.toLocaleString('en-GB')} XP in all</span>
          </p>
          <div className="mt-5"><StatGrid /></div>
          <p className="hint mt-4">A finished minute is 1 XP. Solving a problem on your own adds 10, and a full day on time adds 20.</p>
        </section>
        <div className="sheet-hunter"><LiveHunter /><PauseArt className="scene-pause" /></div>
        <section className="win opens sheet-gear" aria-labelledby="arms-h">
          <header className="win-head"><h2 id="arms-h" className="heading"><span className="sign"><Swords size={17} strokeWidth={2.4} aria-hidden /></span> Armoury</h2></header>
          <Armoury />
          <h3 className="heading mt-6 mb-3">Outfits</h3>
          <Outfits />
        </section>
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <section className="panel">
          <h2 className="heading">Rank</h2>
          <p className="hint">{me.nextRank ? `Rank ${me.nextRank.id} starts at level ${me.nextRank.level}.` : 'This is the highest rank.'}</p>
          <div className="mt-3"><RankLadder /></div>
        </section>
        <section className="panel">
          <h2 className="heading">Fire</h2>
          <p className="hint">{me.nextAura ? `${me.days} day streak. ${me.nextAura.name} fire burns from day ${me.nextAura.from}.` : `${me.days} day streak. This is the last fire.`}</p>
          <div className="mt-3"><FireLadder /></div>
        </section>
      </div>
    </>
  )
}

function Metric({ label, children, note, scope }: { label: string; children: React.ReactNode; note?: React.ReactNode; scope: 'lifetime' | 'window' }) {
  return (
    <div className="border-b border-rule py-4 lg:nth-[n+5]:border-0">
      <dt className="flex items-center justify-between gap-2 text-sm font-semibold text-ink-2">
        {label}
        <span className="tag">{scope === 'lifetime' ? 'Lifetime' : 'In range'}</span>
      </dt>
      <dd className="display mt-1.5 text-[1.9rem]">{children}</dd>
      {note && <dd className="hint mt-0.5">{note}</dd>}
    </div>
  )
}

function Metrics({ report: r, customized }: { report: Report; customized: boolean }) {
  return (
    <dl className="panel grid gap-x-8 py-2 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Curriculum progress" scope="lifetime" note={`${r.curriculum.days.num} of ${r.curriculum.days.den} original days complete`}>
        <Pct num={r.curriculum.blocks.num} den={r.curriculum.blocks.den} empty="—" />
        <span className="ml-1 font-sans text-sm font-medium tracking-normal text-ink-3">blocks</span>
      </Metric>
      <Metric label={customized ? 'Active plan progress' : 'Active plan progress'} scope="lifetime" note={customized ? 'Required tasks in your custom plan' : 'Same as curriculum while you use the original plan'}>
        <Pct num={r.activePlan.num} den={r.activePlan.den} empty="—" />
      </Metric>
      <Metric label="Independent solve rate" scope="window" note="Latest outcome per distinct coding problem">
        <Pct num={r.independentRate.num} den={r.independentRate.den} />
      </Metric>
      <Metric label="First-attempt success" scope="window" note="Solved independently on the first recorded attempt">
        <Pct num={r.firstAttempt.num} den={r.firstAttempt.den} />
      </Metric>
      <Metric label="Study time logged" scope="window" note={`Planned ${formatMinutes(r.plannedMinutes)} · only minutes you log count`}>
        {r.studySeconds ? formatMinutes(r.studySeconds / 60) : <span className="text-ink-3">No sessions logged</span>}
      </Metric>
      <Metric label="Rematches due" scope="lifetime" note={r.reviewLoad.byTopic.length ? r.reviewLoad.byTopic.slice(0, 2).map((t) => `${t.topic} ${t.count}`).join(' · ') : 'Open items due today or overdue'}>
        <span className="tabular-nums">{r.reviewLoad.total}</span> <span className="font-sans text-sm font-medium tracking-normal text-ink-3">due or overdue</span>
      </Metric>
      <Metric label="Consistency" scope="lifetime" note="Scheduled days completed on time ÷ scheduled days that have ended">
        <Pct num={r.consistency.num} den={r.consistency.den} empty="No scheduled days have ended" />
      </Metric>
      <Metric label="Streak" scope="lifetime" note="Scheduled study days; rest days do not count">
        <span className="tabular-nums">{r.consistency.current}</span> <span className="font-sans text-sm font-medium tracking-normal text-ink-3">current</span> · <span className="tabular-nums">{r.consistency.longest}</span> <span className="font-sans text-sm font-medium tracking-normal text-ink-3">longest</span>
      </Metric>
    </dl>
  )
}

function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="heading">{title}</h2>
      {children}
    </div>
  )
}

function ViewToggle({ table, setTable }: { table: boolean; setTable: (v: boolean) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Display as">
      <button className="tab tab-icon" aria-pressed={!table} onClick={() => setTable(false)} aria-label="Chart">
        <BarChart3 size={14} aria-hidden />
      </button>
      <button className="tab tab-icon" aria-pressed={table} onClick={() => setTable(true)} aria-label="Table">
        <Table2 size={14} aria-hidden />
      </button>
    </div>
  )
}

function WeeklyChart({ report }: { report: Report }) {
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const { today, states, taskById } = useApp()
  const finished = useMemo(() => {
    const m = new Map<string, number>()
    for (const [id, s] of Object.entries(states)) {
      if (s?.status !== 'done' || !s.completedLocalDate) continue
      const week = mondayOf(s.completedLocalDate)
      m.set(week, (m.get(week) ?? 0) + (taskById.get(id)?.minutes ?? 0))
    }
    return m
  }, [states, taskById])
  const weeks = report.weekly.filter((w) => w.week <= today).slice(-12).map((w) => ({ ...w, finished: finished.get(w.week) ?? 0 }))
  const max = Math.max(60, ...weeks.map((w) => Math.max(w.plannedMinutes, w.finished)))
  const H = 160
  const niceMax = Math.ceil(max / 60) * 60
  const ticks = [0, niceMax / 2, niceMax]
  // At least 12 week slots wide so a short range never stretches a single bar across the card.
  const VBW = Math.max(12, weeks.length) * 40 + 36
  return (
    <section className="panel" aria-labelledby="wk-h">
      <SectionHead title="Planned and finished work by week">
        <ViewToggle table={table} setTable={setTable} />
      </SectionHead>
      <h2 id="wk-h" className="sr-only">
        Planned and finished work by week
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
                <th className="num">Finished</th>
                <th className="num">Logged</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week}>
                  <td>{formatDate(w.week, 'weekday')}</td>
                  <td className="num">{formatMinutes(w.plannedMinutes)}</td>
                  <td className="num">{w.finished ? formatMinutes(w.finished) : '—'}</td>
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
              <span aria-hidden className="h-2.5 w-3  border-2 border-[var(--chart-planned)]" /> Planned
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-3  bg-[var(--chart-logged)]" /> Finished
            </span>
          </div>
          <div className="relative">
            <svg viewBox={`0 0 ${VBW} ${H + 22}`} preserveAspectRatio="xMinYMid meet" className="h-[200px] w-full" role="img" aria-label={`Bar chart of planned and finished minutes for ${weeks.length} weeks. Use the table view for exact values.`}>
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
                const lh = (w.finished / niceMax) * H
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
              <div className="pointer-events-none absolute top-0 rounded-md bg-raised px-3.5 py-2.5 text-sm shadow-[var(--lift-1)]" style={{ left: `min(calc(${((40 + hover * 40) / VBW) * 100}% + 8px), calc(100% - 10rem))` }}>
                <p className="font-semibold">Week of {formatDate(weeks[hover].week, 'weekday')}</p>
                <p className="tabular-nums">Planned {formatMinutes(weeks[hover].plannedMinutes)}</p>
                <p>Finished {weeks[hover].finished ? formatMinutes(weeks[hover].finished) : 'none'}</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/** A bar with one cut corner, like every window here. */
function barPath(x: number, y: number, w: number, h: number) {
  const c = Math.min(4, h)
  return `M${x},${y + h} V${y + c} L${x + c},${y} H${x + w} V${y + h} Z`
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
    <section className="panel" aria-labelledby="act-h">
      <SectionHead title="Activity">
        <ViewToggle table={table} setTable={setTable} />
      </SectionHead>
      <h2 id="act-h" className="sr-only">
        Activity calendar
      </h2>
      <p className="hint mb-3">Actual activity, including optional Sunday work: logged minutes, completions and attempts. Separate from the streak.</p>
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
            <div className="mr-1 grid grid-rows-7 gap-[3px] text-xs text-ink-3">
              {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => (
                <span key={i} className="h-[15px] leading-[15px]">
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
                    className={cx('size-[15px] ', d > end && 'opacity-0')}
                    style={{ background: `var(--heat-${level(d)})` }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-ink-3">
            <span aria-live="polite">
              {hover
                ? `${formatDate(hover, 'weekday')}: ${Math.round((act.get(hover)?.seconds ?? 0) / 60)} min, ${act.get(hover)?.completions ?? 0} completions, ${act.get(hover)?.attempts ?? 0} attempts`
                : `${activeDays.length} active days`}
            </span>
            <span className="flex items-center gap-1">
              Less
              {[0, 1, 2, 3, 4].map((l) => (
                <span key={l} className="size-[11px] " style={{ background: `var(--heat-${l})` }} />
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
      <button className="inline-flex min-h-10 items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ k, dir: s.k === k ? ((-s.dir) as 1 | -1) : -1 }))}>
        {label}
        {sort.k === k && (sort.dir === 1 ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
      </button>
    </th>
  )
  return (
    <section className="panel mt-4" aria-labelledby="topics-h">
      <h2 id="topics-h" className="heading mb-3">
        Topics
      </h2>
      <p className="hint -mt-2 mb-3">Completion counts required tasks by primary topic. It is not a proficiency score. A watched lesson does not show coding ability.</p>
      <div className="overflow-x-auto">
        <table className="table min-w-[56rem]">
          <thead>
            <tr>
              {head('topic', 'Topic')}
              <th>Progress</th>
              {head('remaining', 'Remaining', true)}
              {head('lastStudied', 'Last studied')}
              {head('dueReviews', 'Rematches', true)}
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
          <tr key={p.pattern} className="bg-sunk text-sm">
            <td className="!pl-6 text-ink-2">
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
    <section className="panel" aria-labelledby="weak-h">
      <h2 id="weak-h" className="heading mb-3">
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
                  {!w.verdict && <span className="tag ml-2">Too few attempts</span>}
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
    <section className="panel" aria-labelledby="load-h">
      <h2 id="load-h" className="heading mb-3">
        Rematches due <span className="text-sm font-normal text-ink-3">· {report.reviewLoad.total} due or overdue</span>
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
    <section className="panel mt-4" aria-labelledby="mist-h">
      <h2 id="mist-h" className="heading mb-3">
        Recent mistakes
      </h2>
      {report.recentMistakes.length === 0 ? (
        <Empty bare title="No attempts yet">Mistakes you record with a hint, viewed solution or unsolved attempt are listed here.</Empty>
      ) : (
        <div className="overflow-x-auto">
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
