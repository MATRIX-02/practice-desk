import { Link } from 'react-router'
import { Check, Coffee, RotateCcw } from 'lucide-react'
import { useApp } from '../data/AppData'
import { addDays, formatDate, mondayOf, weekday, WEEKDAY_SHORT } from '../domain/dates'
import { requiredOn } from '../domain/schedule'
import { dayProgress, STATUS_LABEL } from '../domain/status'
import { useReveal } from '../ui/motion'

export function WeekStrip({ date }: { date: string }) {
  const { today, schedule, states } = useApp()
  const monday = mondayOf(date)
  const ref = useReveal<HTMLElement>(monday, 'a')
  if (!schedule) return null
  return (
    <nav ref={ref} className="week-strip" aria-label="Study week">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i)
        const { done, total, status } = dayProgress(requiredOn(schedule, d), states)
        const title = [formatDate(d, 'weekday'), d === today ? 'Today' : '', total ? `${STATUS_LABEL[status]}, ${done} of ${total} done` : 'No tasks'].filter(Boolean).join(', ')
        return (
          <Link key={d} to={d === today ? '/' : `/day/${d}`} aria-current={date === d ? 'date' : undefined} title={title} aria-label={title}>
            <span className={d === today ? 'gold-chip' : undefined}>{d === today ? 'Today' : WEEKDAY_SHORT[weekday(d)]}</span>
            <strong>{Number(d.slice(8))}</strong>
            {!total ? <Coffee size={13} aria-hidden /> : status === 'done' ? <Check size={13} strokeWidth={3} aria-hidden /> : status === 'revisit' ? <RotateCcw size={13} aria-hidden /> : (
              <span className="week-meter" aria-hidden>
                {Array.from({ length: Math.min(total, 5) }, (_, n) => <i key={n} data-filled={n < Math.round(done / total * Math.min(total, 5))} />)}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
