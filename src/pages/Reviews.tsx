import { useState } from 'react'
import { Link } from 'react-router'
import { Eye, RotateCcw, Swords } from 'lucide-react'
import { useSelection } from '../ui/motion'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { formatDate, relativeDays } from '../domain/dates'
import { RESULT_LABEL, reviewBucket, STAGE_LABEL, type ReviewFilter } from '../domain/reviews'
import { Empty, cx } from '../ui/ui'
import { PageHead } from '../ui/PageHead'
import { GatePicture } from '../art/Scene'

const FILTERS: { v: ReviewFilter; label: string }[] = [
  { v: 'overdue', label: 'Overdue' },
  { v: 'today', label: 'Today' },
  { v: 'upcoming', label: 'Upcoming' },
  { v: 'resolved', label: 'Resolved' },
]

export default function ReviewsPage() {
  const { reviews, today, taskById, attempts, states } = useApp()
  const counts = Object.fromEntries(FILTERS.map((f) => [f.v, reviews.filter((r) => reviewBucket(r, today) === f.v).length])) as Record<ReviewFilter, number>
  const [filter, setFilter] = useState<ReviewFilter>(counts.overdue ? 'overdue' : counts.today ? 'today' : 'upcoming')
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const list = reviews.filter((r) => reviewBucket(r, today) === filter).sort((a, b) => (filter === 'resolved' ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate)))
  const tabs = useSelection<HTMLDivElement>(filter)
  return (
    <div className="page">
      <PageHead place="rematches" title="Rematches" sub="A problem you missed or needed a hint for comes back two days later. Beat it on your own." />
      <div className="page-body">
      <div className="segmented sliding-nav" ref={tabs} role="tablist" aria-label="Rematch filter">
        {FILTERS.map((f) => (
          <button key={f.v} role="tab" className="tab" aria-selected={filter === f.v} onClick={() => setFilter(f.v)}>
            {f.label}
            <span className={cx('tag', f.v === 'overdue' && counts.overdue > 0 && 'bg-amber text-on-amber')}>{counts[f.v]}</span>
          </button>
        ))}
      </div>
      <div className="mt-5">
        {list.length === 0 ? (
          <Empty title={filter === 'resolved' ? 'Nothing resolved yet' : `No ${filter} rematches`} icon={<RotateCcw size={16} aria-hidden />}>
            {reviews.length === 0 ? 'Record an outcome on a coding task. Anything other than an independent solve schedules a retry.' : 'Check the other filters.'}
          </Empty>
        ) : (
          <ol className="foes">
            {list.map((r) => {
              const t = taskById.get(r.taskId)
              const src = attempts.find((a) => a.id === r.sourceAttemptId)
              const sol = states[r.taskId]?.solutionUrl
              const open = r.state === 'open'
              const due = open && r.dueDate <= today
              return (
                <li key={r.id} className="foe win">
                  <div className="foe-gate">
                    <GatePicture look={open ? 'rematch' : 'clear'} />
                    <p className="quest-gain"><span className="block first-letter:uppercase">{open ? relativeDays(r.dueDate, today) : r.state}</span></p>
                  </div>
                  <div className="foe-body">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className={open ? 'gold-chip' : 'tag'}>{STAGE_LABEL[r.stage]}</span>
                      {r.optional && <span className="text-ink-3">Optional</span>}
                    </p>
                    <h2 className="quest-title !text-[1.35rem]">{t ? (t.problemSlug ? problemName(t) : titleLines(t.title).head) : r.problemId}</h2>
                    <p className="text-sm text-ink-3">{r.topic}</p>
                    <dl className="mt-1 grid gap-y-0.5 text-[0.95rem]">
                      <div>
                        <dt className="inline text-ink-3">{open ? 'Due ' : 'Resolved '}</dt>
                        <dd className={cx('inline font-semibold', open && r.dueDate < today && 'text-danger')}>
                          {open ? formatDate(r.dueDate, 'weekday') : r.resolvedLocalDate ? formatDate(r.resolvedLocalDate, 'weekday') : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-ink-3">Last time </dt>
                        <dd className="inline">{r.priorOutcome ? RESULT_LABEL[r.priorOutcome] : '—'}{src ? `, ${formatDate(src.localDate, 'weekday')}` : ''}</dd>
                      </div>
                      <div>
                        <dt className="inline text-ink-3">{r.stage === 'practice' ? 'Rated too hard ' : 'First attempt '}</dt>
                        <dd className="inline">{r.originDate ? formatDate(r.originDate, 'weekday') : '—'}</dd>
                      </div>
                    </dl>
                    {(r.mistake || r.mistakeType) && (
                      <p className="mt-1 border-l-[3px] border-amber pl-3">
                        <span className="block text-sm text-ink-3">What beat you</span>
                        {[r.mistakeType, r.mistake].filter(Boolean).join(': ')}
                      </p>
                    )}
                    {sol && (
                      <p className="mt-1 text-sm break-all">
                        {revealed.has(r.id) ? (
                          <a className="link" href={sol} target="_blank" rel="noopener noreferrer">
                            {sol}
                          </a>
                        ) : (
                          <button className="link inline-flex min-h-9 items-center gap-1" onClick={() => setRevealed((s) => new Set(s).add(r.id))}>
                            <Eye size={13} aria-hidden /> Reveal saved solution
                          </button>
                        )}
                      </p>
                    )}
                    {open && (
                      <div className="mt-auto flex flex-wrap gap-2 pt-3">
                        <Link className={cx('btn flex-1', due && 'btn-primary')} to={`/practice/${r.taskId}?review=${encodeURIComponent(r.id)}`}>
                          <Swords size={16} aria-hidden /> Fresh attempt
                        </Link>
                        {t?.url && (
                          <a className="btn" href={t.url} target="_blank" rel="noopener noreferrer">
                            Open problem
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      </div>
    </div>
  )
}
