import { Link } from 'react-router'
import { Check, Coffee, RotateCcw } from 'lucide-react'
import { useApp } from '../data/AppData'
import { addDays, formatDate, mondayOf, weekday, WEEKDAY_SHORT } from '../domain/dates'
import { requiredOn } from '../domain/schedule'
import { dayProgress, STATUS_LABEL } from '../domain/status'

/** This floor: seven steps up, one for each day. A cleared one is lit and checked; an open one shows its count. */
export function WeekStrip({ date }: { date: string }) {
  const { today, schedule, states } = useApp()
  const monday = mondayOf(date)
  if (!schedule) return null
  return (
    <nav className="week-strip" aria-label="Study week">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i)
        const { done, total, status } = dayProgress(requiredOn(schedule, d), states)
        const title = [formatDate(d, 'weekday'), d === today ? 'Today' : '', total ? `${STATUS_LABEL[status]}, ${done} of ${total} done` : 'No tasks'].filter(Boolean).join(', ')
        return (
          <Link key={d} viewTransition to={d === today ? '/' : `/day/${d}`} style={{ '--i': i } as React.CSSProperties} data-state={!total ? 'rest' : status} aria-current={date === d ? 'date' : undefined} title={title} aria-label={title}>
            <span className="week-day">{d === today ? 'Today' : WEEKDAY_SHORT[weekday(d)] + ' ' + Number(d.slice(8))}</span>
            <span className="week-note" aria-hidden>
              {!total ? <Coffee size={14} /> : status === 'done' ? <Check size={16} strokeWidth={3.2} /> : status === 'revisit' ? <RotateCcw size={14} strokeWidth={2.6} /> : `${done}/${total}`}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
