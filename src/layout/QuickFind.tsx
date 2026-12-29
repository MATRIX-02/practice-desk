import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CornerDownLeft, Search, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useApp } from '../data/AppData'
import { viewTask } from '../components/taskDisplay'
import { formatDate } from '../domain/dates'
import { useReveal } from '../ui/motion'

type Destination = { label: string; to: string; also?: string }

export function QuickFind({ pages, close }: { pages: readonly Destination[]; close: () => void }) {
  const { tasks, states, schedule, today } = useApp()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const results = useReveal<HTMLUListElement>(true, 'li')
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector('input')?.focus()
  }, [])
  const items = useMemo(() => {
    const sections = [...pages as readonly Destination[], { label: 'Settings', to: '/settings' }, { label: 'Customize plan', to: '/settings/customize' }]
      .map((page) => ({ ...page, info: page.also ?? 'Page', search: `${page.label} ${page.also ?? ''}`.toLowerCase(), current: false }))
    const exercises = tasks.map((task) => {
      const date = schedule?.dateOf.get(task.id)
      const { heading, kindLabel } = viewTask(task, states[task.id])
      const info = [kindLabel, date === today ? 'Today' : date && formatDate(date, 'weekday'), task.day && `Day ${task.day}`].filter(Boolean).join(' · ')
      const search = [heading, task.title, task.topic, task.pattern, info, date, task.id].join(' ').toLowerCase()
      return { label: heading, to: `/practice/${task.id}`, info, search, current: date === today }
    })
    return [...exercises.filter((item) => item.current), ...sections, ...exercises.filter((item) => !item.current)]
  }, [tasks, states, schedule, today, pages])
  const words = query.trim().toLowerCase().split(/\s+/)
  const matches = items.filter((item) => words.every((word) => item.search.includes(word))).slice(0, 12)
  function open(i: number) {
    if (!matches[i]) return
    close()
    navigate(matches[i].to)
  }
  return (
    <dialog ref={dialog} aria-label="Quick find" onCancel={close} onClick={(e) => { if (e.target === e.currentTarget) close() }}
      className="win mx-auto mt-[12dvh] w-[min(560px,94vw)] !p-0 text-ink backdrop:bg-[var(--scrim)] open:opens">
      <div className="flex items-center gap-3 border-b border-rule py-3 pr-3 pl-5">
        <Search size={18} aria-hidden />
        <input type="text" role="combobox" aria-expanded="true" aria-controls="quick-results" aria-autocomplete="list"
          aria-label="Search tasks and pages" placeholder="Find a task, topic, day or page…" autoComplete="off"
          aria-activedescendant={matches.length ? `result-${index}` : undefined}
          className="min-w-0 flex-1 py-1 text-[16px] outline-none" value={query}
          onChange={(e) => { setQuery(e.target.value); setIndex(0); results.current?.scrollTo(0, 0) }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !matches.length) return
            if (e.key === 'Enter') open(index)
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
              setIndex(next)
              results.current?.children[next]?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        <button className="btn btn-icon btn-ghost" aria-label="Close search" onClick={close}><X size={16} /></button>
      </div>
      <ul id="quick-results" role="listbox" aria-label="Results" ref={results} className="max-h-[55dvh] overflow-y-auto p-2">
        {matches.map((item, i) => (
          <li id={`result-${i}`} key={item.to} role="option" aria-selected={index === i} onClick={() => open(i)} onPointerMove={() => setIndex(i)}
            className="flex cursor-pointer items-center gap-3 px-3 py-2.5 aria-selected:bg-sys-wash">
            <ArrowUpRight size={15} aria-hidden className="shrink-0 text-ink-3" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.label}</span>
              <span className="block text-xs text-ink-3">{item.info}</span>
            </span>
            {index === i && <CornerDownLeft size={15} aria-hidden />}
          </li>
        ))}
      </ul>
      {!matches.length && <p role="status" className="px-5 pb-5 text-ink-2">No matches. Try a topic or workbook day.</p>}
    </dialog>
  )
}
