import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, GitCommitHorizontal, MonitorPlay, Target } from 'lucide-react'
import { useApp } from '../data/AppData'
import { addDays, diffDays, formatDate, formatSeconds, isDateKey, mondayOf, WEEKDAY_SHORT } from '../domain/dates'
import { emptyLog, journalDays } from '../domain/journal'
import { requiredOn } from '../domain/schedule'
import { RESULT_LABEL } from '../domain/reviews'
import { viewTask } from '../components/taskDisplay'
import { Empty, cx } from '../ui/ui'
import { PageHead } from '../ui/PageHead'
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
  const xp = [...log.completed].reduce((n, id) => n + (taskById.get(id)?.minutes ?? 0), 0)
  const ref = useReveal<HTMLDivElement>(date, 'article')
  return (
    <div className="page">
      <PageHead place="log" title="Log" sub={formatDate(date, 'long') + ' · ' + tz}>
        <Link to="/journal" className="btn">Today</Link>
        <Link to={date === today ? '/' : '/day/' + date} className="btn"><CalendarDays size={16} aria-hidden /> Quests</Link>
      </PageHead>
      <div className="page-body">
        <dl className="panel mb-4 flex flex-wrap gap-x-12 gap-y-3 py-4">
          {[['+' + xp,'XP from tasks'],[log.completed.size,'Gates cleared'],...(log.seconds ? [[formatSeconds(log.seconds),'Logged']] : []),[log.attempts.length,'Attempts'],[log.events.filter(e => e.kind === 'commit').length,'Commits']].map(([n,label]) => <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-ink-2">{label}</dt><dd className="display text-[1.5rem]">{n}</dd></div>)}
        </dl>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(290px,330px)_minmax(0,1fr)]">
        <aside className="contents md:block md:space-y-4">
          <div className="panel">
            <div className="mb-4 flex items-center justify-between">
              <Link className="btn btn-icon btn-ghost" aria-label="Previous month" to={'/journal/' + addDays(first,-1)}><ChevronLeft size={16} /></Link>
              <h2 className="heading">{new Date(first).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</h2>
              <Link className="btn btn-icon btn-ghost" aria-label="Next month" to={'/journal/' + addDays(last,1)}><ChevronRight size={16} /></Link>
            </div>
            <nav className="grid grid-cols-7 gap-1 text-center" aria-label="Log calendar">
              {[1,2,3,4,5,6,0].map(i => <span key={i} className="mb-1 text-sm text-ink-3">{WEEKDAY_SHORT[i]}</span>)}
              {Array.from({length:42},(_,i) => {
                const d = addDays(start,i)
                if (d > last || d < first) return <span key={d} />
                const record = days.get(d)
                const active = record && (record.attempts.length || record.completed.size || record.seconds || record.events.some(e => e.kind !== 'completion'))
                return <Link key={d} to={'/journal/' + d} aria-current={date === d ? 'date' : undefined} aria-label={formatDate(d,'weekday') + (active ? ', activity' : '')}
                  className={cx('grid h-11 place-items-center rounded-sm text-sm font-semibold', d === today && date !== d && 'shadow-[inset_0_0_0_2px_var(--pick)]', date === d ? 'bg-pick text-on-pick' : active ? 'bg-track text-ink hover:bg-hover' : 'text-ink-3 hover:bg-hover')}>
                  {Number(d.slice(8))}
                </Link>
              })}
            </nav>
            <p className="hint mt-3">Shaded days have recorded activity.</p>
          </div>
          <section className="panel order-last">
            <h2 className="heading">Plan progress</h2>
            <p className="mt-2 text-sm">Projected finish · {schedule?.finishDate ? formatDate(schedule.finishDate) : 'No tasks'}</p>
            {plan?.originalFinish && <p className="hint mt-1">Original finish · {formatDate(plan.originalFinish)}</p>}
            {pace !== null && <p className="mt-2 text-sm font-medium">{pace === 0 ? 'On schedule' : Math.abs(pace) + (Math.abs(pace) === 1 ? ' day ' : ' days ') + (pace > 0 ? 'behind' : 'ahead')}</p>}
            {nextTask && date === today && <div className="mt-4 border-t border-rule pt-4">
              <p className="font-semibold">{due ? 'Rematch next' : 'Next study day'}</p>
              <Link className="link mt-1 block" to={'/practice/' + nextTask.id + (due ? '?review=' + encodeURIComponent(due.id) : '')}>{viewTask(nextTask,states[nextTask.id]).heading}</Link>
              <p className="hint">{due ? 'Due ' + formatDate(due.dueDate,'weekday') : nextDate && formatDate(nextDate,'weekday')}</p>
            </div>}
          </section>
        </aside>
        <div ref={ref} className="min-w-0 space-y-5">
          {(planned.length > 0 || extra > 0) && <p className="font-semibold">
            {log.completed.size - extra} of {planned.length} scheduled tasks completed on this date{extra > 0 ? ' · ' + extra + ' extra' : ''}
          </p>}
          {topics.length > 0 && <div className="flex flex-wrap gap-2 py-1">{topics.map(t => <span key={t} className="tag bg-raised whitespace-normal">{t}</span>)}</div>}
          {!ids.size && <Empty title="No activity recorded" icon={<Clock size={16} />}>Completions, logged sessions, videos, attempts and linked commits appear here on the day you record them.</Empty>}
          {[...ids].map(id => {
            const task = taskById.get(id)
            const events = log.events.filter(e => e.taskId === id)
            const v = task && viewTask(task, states[id])
            const video = events.find(e => e.kind === 'watched')
            const boundary = events.find(e => e.boundary)?.boundary ?? (task?.kind === 'lesson' ? task.stopAt : undefined)
            return (
              <article className="panel space-y-3" key={id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="heading min-w-0 flex-1">{task ? <Link className="link" to={'/practice/' + id}>{events[0]?.title ?? v?.heading}</Link> : events[0]?.title ?? id}</h2>
                  {log.time.has(id) && <span className="tag"><Clock size={13} />{formatSeconds(log.time.get(id)!)}</span>}
                </div>
                {log.completed.has(id) && <p className="flex items-center gap-2 text-sm font-semibold"><Check size={15} strokeWidth={2.6} aria-hidden />Gate cleared{task && <span className="sys-chip">+{task.minutes} XP</span>}</p>}
                {boundary && <p className="text-sm text-ink-2">Lesson range · {video?.url ? <a href={video.url} className="link" target="_blank" rel="noreferrer">{boundary}</a> : boundary}</p>}
                {log.attempts.filter(a => a.taskId === id).map(a => <div key={a.id} className="text-sm">
                  <span className="inline-flex items-center gap-2 font-medium"><Target size={14} />{RESULT_LABEL[a.result]}</span>
                  {(a.mistakeType || a.mistake) && <p className="mt-1 text-ink-2">{[a.mistakeType, a.mistake].filter(Boolean).join(' · ')}</p>}
                  {a.notes && <p>{a.notes}</p>}
                </div>)}
                {events.filter(e => e.kind !== 'completion').map(e => <div key={e.id} className="break-words text-sm">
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
    </div>
  )
}
