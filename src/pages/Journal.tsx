import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, GitCommitHorizontal, MonitorPlay, Target } from 'lucide-react'
import { useApp } from '../data/AppData'
import { addDays, diffDays, formatDate, formatSeconds, isDateKey, mondayOf, WEEKDAY_SHORT } from '../domain/dates'
import { emptyLog, journalDays } from '../domain/journal'
import { requiredOn } from '../domain/schedule'
import { RESULT_LABEL } from '../domain/reviews'
import { viewTask } from '../components/taskDisplay'
import { Empty, PageHeader, cx } from '../ui/ui'
import { useReveal } from '../ui/motion'

export default function JournalPage() {
  const params = useParams()
  const { today, states, journal, sessions, attempts, taskById, plan, schedule, reviews, tz } = useApp()
  const date = isDateKey(params.date) ? params.date : today
  const days = useMemo(() => journalDays(states, attempts, sessions, journal), [states, attempts, sessions, journal])
  const log = days.get(date) ?? emptyLog()
  const month = date.slice(0, 7)
  const first = month + '-01'
  const last = addDays(addDays(first, 32).slice(0, 7) + '-01', -1)
  const start = mondayOf(first)
  const ids = new Set([...log.completed, ...log.attempts.map(a => a.taskId), ...log.time.keys(), ...log.events.filter(e => e.kind !== 'completion').map(e => e.taskId)])
  const topics = [...new Set([...ids].map(id => log.events.find(e => e.taskId === id)?.topic ?? taskById.get(id)?.topic).filter(Boolean))]
  const nextDate = schedule && [...schedule.byDate.keys()].sort().find(d => d > today && schedule.byDate.get(d)?.some(id => states[id]?.status !== 'done'))
  const due = reviews.filter(r => r.state === 'open' && r.dueDate <= addDays(today, 1)).sort((a,b) => a.dueDate.localeCompare(b.dueDate))[0]
  const nextId = due?.taskId ?? (nextDate && schedule?.byDate.get(nextDate)?.find(id => states[id]?.status !== 'done'))
  const nextTask = nextId && taskById.get(nextId)
  const planned = schedule ? requiredOn(schedule, date) : []
  const extra = [...log.completed].filter(id => !planned.includes(id)).length
  const pace = plan?.originalFinish && schedule?.finishDate ? diffDays(schedule.finishDate, plan.originalFinish) : null
  const ref = useReveal<HTMLDivElement>(date, 'article')
  return (
    <div>
      <PageHeader title="Daily journal" sub={formatDate(date, 'long') + ' · ' + tz}>
        <Link to="/journal" className="btn">Today</Link>
        <Link to={date === today ? '/' : '/day/' + date} className="btn"><CalendarDays size={14} /> Checklist</Link>
      </PageHeader>
      <div className="mt-5 grid items-start gap-6 md:grid-cols-[minmax(265px,310px)_minmax(0,1fr)]">
        <aside className="contents md:block md:space-y-5">
          <div className="panel p-4">
            <div className="mb-4 flex items-center justify-between">
              <Link className="btn btn-icon btn-ghost" aria-label="Previous month" to={'/journal/' + addDays(first,-1)}><ChevronLeft size={16} /></Link>
              <h2 className="font-semibold">{new Date(first).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</h2>
              <Link className="btn btn-icon btn-ghost" aria-label="Next month" to={'/journal/' + addDays(last,1)}><ChevronRight size={16} /></Link>
            </div>
            <nav className="grid grid-cols-7 gap-1 text-center" aria-label="Journal calendar">
              {[1,2,3,4,5,6,0].map(i => <span key={i} className="mb-1 font-mono text-xs text-ink-3">{WEEKDAY_SHORT[i]}</span>)}
              {Array.from({length:42},(_,i) => {
                const d = addDays(start,i)
                if (d > last || d < first) return <span key={d} />
                const record = days.get(d)
                const active = record && (record.attempts.length || record.completed.size || record.seconds || record.events.some(e => e.kind !== 'completion'))
                return <Link key={d} to={'/journal/' + d} aria-current={date === d ? 'date' : undefined} aria-label={formatDate(d,'weekday') + (active ? ', activity' : '')}
                  className={cx('grid h-10 place-items-center rounded-sm border text-sm hover:border-edge', d === today ? 'border-edge' : 'border-transparent', date === d ? 'bg-ink text-on-ink' : active ? 'bg-track font-semibold' : 'text-ink-3')}>
                  {Number(d.slice(8))}
                  {!!active && <span className="-mt-1 h-[2px] w-3 bg-current" />}
                </Link>
              })}
            </nav>
            <p className="hint mt-3">Underlined dates have recorded activity.</p>
          </div>
          <section className="order-last px-1">
            <h2 className="font-semibold">Plan progress</h2>
            <p className="mt-2 text-sm">Projected finish · {schedule?.finishDate ? formatDate(schedule.finishDate) : 'No tasks'}</p>
            {plan?.originalFinish && <p className="hint mt-1">Original finish · {formatDate(plan.originalFinish)}</p>}
            {pace !== null && <p className="mt-2 text-sm font-medium">{pace === 0 ? 'On schedule' : Math.abs(pace) + (Math.abs(pace) === 1 ? ' day ' : ' days ') + (pace > 0 ? 'behind' : 'ahead')}</p>}
            {nextTask && date === today && <div className="mt-4 border-t border-rule pt-4">
              <p className="font-semibold">{due ? 'Review next' : 'Next study day'}</p>
              <Link className="link mt-1 block" to={'/practice/' + nextTask.id + (due ? '?review=' + encodeURIComponent(due.id) : '')}>{viewTask(nextTask,states[nextTask.id]).heading}</Link>
              <p className="hint">{due ? 'Review due ' + formatDate(due.dueDate,'weekday') : nextDate && formatDate(nextDate,'weekday')}</p>
            </div>}
          </section>
        </aside>
        <div ref={ref} className="min-w-0 space-y-3">
          <dl className="grid grid-cols-2 gap-4 rounded-lg bg-instrument p-5 text-instrument-text sm:grid-cols-4">
            {[[formatSeconds(log.seconds),'Logged'],[log.completed.size,'Completed'],[log.attempts.length,'Attempts'],[log.events.filter(e => e.kind === 'commit').length,'Commits']].map(([n,label]) => <div key={label}><dt className="text-xs text-instrument-muted">{label}</dt><dd className="mt-1 font-mono text-xl">{n}</dd></div>)}
          </dl>
          {(planned.length > 0 || extra > 0) && <p className="text-sm text-ink-2">
            {log.completed.size - extra} of {planned.length} scheduled tasks completed on this date{extra > 0 ? ' · ' + extra + ' extra' : ''}
          </p>}
          {topics.length > 0 && <div className="flex flex-wrap gap-2 py-1">{topics.map(t => <span key={t} className="tag whitespace-normal">{t}</span>)}</div>}
          {!ids.size && <Empty title="No activity recorded" icon={<Clock size={16} />}>Completions, logged sessions, videos, attempts and linked commits appear here on the day you record them.</Empty>}
          {[...ids].map(id => {
            const task = taskById.get(id)
            const events = log.events.filter(e => e.taskId === id)
            const v = task && viewTask(task, states[id])
            const video = events.find(e => e.kind === 'watched')
            const boundary = events.find(e => e.boundary)?.boundary ?? (task?.kind === 'lesson' ? task.stopAt : undefined)
            return (
              <article className="panel space-y-3 p-4" key={id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="min-w-0 flex-1 font-semibold">{task ? <Link className="link" to={'/practice/' + id}>{events[0]?.title ?? v?.heading}</Link> : events[0]?.title ?? id}</h2>
                  {log.time.has(id) && <span className="tag"><Clock size={13} />{formatSeconds(log.time.get(id)!)}</span>}
                </div>
                {log.completed.has(id) && <p className="flex items-center gap-2 text-sm"><Check size={15} />Completed</p>}
                {boundary && <p className="text-sm text-ink-2">Lesson range · {video?.url ? <a href={video.url} className="link" target="_blank" rel="noreferrer">{boundary}</a> : boundary}</p>}
                {log.attempts.filter(a => a.taskId === id).map(a => <div key={a.id} className="border-t border-rule pt-2 text-sm">
                  <span className="inline-flex items-center gap-2 font-medium"><Target size={14} />{RESULT_LABEL[a.result]}</span>
                  {(a.mistakeType || a.mistake) && <p className="mt-1 text-ink-2">{[a.mistakeType, a.mistake].filter(Boolean).join(' · ')}</p>}
                  {a.notes && <p>{a.notes}</p>}
                </div>)}
                {events.filter(e => e.kind !== 'completion').map(e => <div key={e.id} className="break-words border-t border-rule pt-2 text-sm">
                  {e.kind === 'watched' ? <span className="inline-flex items-center gap-2"><MonitorPlay size={15} />Video watched · self-reported</span> :
                    <a className="link" href={e.url} target="_blank" rel="noreferrer"><GitCommitHorizontal size={15} className="mr-1 inline" />{e.message || e.url}</a>}
                  {e.files?.length ? <details className="mt-1 text-ink-2"><summary>{e.files.length} files changed</summary>{e.files.map(f => <p className="break-all font-mono text-xs" key={f}>{f}</p>)}</details> : null}
                </div>)}
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}
