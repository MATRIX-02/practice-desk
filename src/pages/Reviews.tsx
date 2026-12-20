import { useState } from 'react'
import { Link } from 'react-router'
import { Eye, RotateCcw } from 'lucide-react'
import { useSelection } from '../ui/motion'
import { useApp } from '../data/AppData'
import { problemName, titleLines } from '../domain/curriculum'
import { formatDate, relativeDays } from '../domain/dates'
import { RESULT_LABEL, reviewBucket, STAGE_LABEL, type ReviewFilter } from '../domain/reviews'
import { Empty, PageHeader, cx } from '../ui/ui'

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
    <div>
      <PageHeader title="Reviews" sub="Retries come two days after a hint, a viewed solution or a miss. Recall checks at 7 and 21 days are optional." />
      <div className="mt-5 segmented sliding-nav" ref={tabs} role="tablist" aria-label="Review filter">
        {FILTERS.map((f) => (
          <button key={f.v} role="tab" className="tab" aria-selected={filter === f.v} onClick={() => setFilter(f.v)}>
            {f.label}
            <span className={cx('rounded-full px-1.5 text-xs tabular-nums', f.v === 'overdue' && counts.overdue ? 'bg-danger-wash text-danger' : 'bg-sunk text-ink-3')}>{counts[f.v]}</span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        {list.length === 0 ? (
          <Empty title={filter === 'resolved' ? 'Nothing resolved yet' : `No ${filter} reviews`} icon={<RotateCcw size={16} aria-hidden />}>
            {reviews.length === 0 ? 'Record an outcome on a coding task. Anything other than an independent solve schedules a retry.' : 'Check the other filters.'}
          </Empty>
        ) : (
          <ol className="space-y-2">
            {list.map((r) => {
              const t = taskById.get(r.taskId)
              const src = attempts.find((a) => a.id === r.sourceAttemptId)
              const sol = states[r.taskId]?.solutionUrl
              const open = r.state === 'open'
              return (
                <li key={r.id} className="grid gap-3 rounded-md border border-rule bg-raised px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <p className="font-semibold">{t ? (t.problemSlug ? problemName(t) : titleLines(t.title).head) : r.problemId}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className={open ? 'gold-chip' : 'tag'}>{STAGE_LABEL[r.stage]}</span>
                      {r.optional && <span className="text-ink-3">Optional</span>}
                      <span className="text-ink-3">{r.topic}</span>
                      {!open && <span className="font-medium text-ink-2 capitalize">{r.state}</span>}
                    </div>
                    <dl className="mt-1 grid gap-x-6 gap-y-0.5 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="inline text-ink-3">Prior outcome: </dt>
                        <dd className="inline">{r.priorOutcome ? RESULT_LABEL[r.priorOutcome] : '—'}{src ? ` (${formatDate(src.localDate, 'weekday')})` : ''}</dd>
                      </div>
                      <div>
                        <dt className="inline text-ink-3">{open ? 'Due: ' : 'Resolved: '}</dt>
                        <dd className={cx('inline tabular-nums', open && r.dueDate < today && 'font-medium text-danger')}>
                          {open ? `${formatDate(r.dueDate, 'weekday')} (${relativeDays(r.dueDate, today)})` : r.resolvedLocalDate ? formatDate(r.resolvedLocalDate, 'weekday') : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-ink-3">{r.stage === 'practice' ? 'Rated too hard' : 'First attempt'} </dt>
                        <dd className="inline tabular-nums">{r.originDate ? formatDate(r.originDate, 'weekday') : '—'}</dd>
                      </div>
                    </dl>
                    {(r.mistake || r.mistakeType) && (
                      <p className="mt-1 text-sm text-ink-2">
                        <span className="text-ink-3">Original mistake: </span>
                        {[r.mistakeType, r.mistake].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {sol && (
                      <p className="mt-1 text-sm">
                        {revealed.has(r.id) ? (
                          <a className="link" href={sol} target="_blank" rel="noopener noreferrer">
                            {sol}
                          </a>
                        ) : (
                          <button className="link inline-flex items-center gap-1" onClick={() => setRevealed((s) => new Set(s).add(r.id))}>
                            <Eye size={13} aria-hidden /> Reveal saved solution
                          </button>
                        )}
                      </p>
                    )}
                  </div>
                  {open && (
                    <div className="flex items-start gap-2">
                      <Link className="btn btn-primary" to={`/practice/${r.taskId}?review=${encodeURIComponent(r.id)}`}>
                        Fresh attempt
                      </Link>
                      {t?.url && (
                        <a className="btn btn-ghost" href={t.url} target="_blank" rel="noopener noreferrer">
                          Open problem
                        </a>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </div>
  )
}
