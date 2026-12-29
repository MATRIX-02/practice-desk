import { useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, Atom, Binary, Blocks, Bot, ChevronDown, Coffee, Container, Database, FlaskConical, Globe, Info, LayoutTemplate, Leaf, MessagesSquare, Plus, Server, Shapes,
} from 'lucide-react'
import { customTasks, planPool, useApp, type PlanInput } from '../data/AppData'
import { titleLines } from '../domain/curriculum'
import { addDays, detectTimeZone, formatDate, formatMinutes, mondayOf, WEEKDAY_SHORT } from '../domain/dates'
import { contentGap } from '../domain/recommend'
import { buildSchedule } from '../domain/schedule'
import { CATALOG_TOPICS, prereqStatus, resolveTopic, SHORT_TOPIC, subtopicsByTopic } from '../domain/topics'
import type { DateKey, Level, Plan } from '../domain/types'
import { Field, cx } from '../ui/ui'
import { AdaptiveOption, DAY_ORDER, timeZones } from './PlanBuilder'

type Icon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
const TOPIC_ICON: Record<string, Icon> = {
  Java: Coffee,
  'Data structures and algorithms': Binary,
  'Frontend system design': LayoutTemplate,
  'React and TypeScript': Atom,
  Testing: FlaskConical,
  'SQL and databases': Database,
  'Spring Boot and backend': Leaf,
  'Web fundamentals': Globe,
  'Backend system design': Server,
  'DevOps and cloud': Container,
  'Interview preparation': MessagesSquare,
  'Low-level design': Blocks,
  'Agentic AI': Bot,
}
const ALL = [...CATALOG_TOPICS] as string[]
const PATHS: { label: string; topics: string[] }[] = [
  { label: 'Backend job', topics: ['Java', 'Web fundamentals', 'SQL and databases', 'Spring Boot and backend', 'Testing', 'Backend system design', 'DevOps and cloud'] },
  { label: 'Frontend job', topics: ['Web fundamentals', 'React and TypeScript', 'Testing', 'Frontend system design'] },
  { label: 'Coding interviews', topics: ['Java', 'Data structures and algorithms', 'Low-level design', 'Interview preparation'] },
  { label: 'Everything', topics: ALL },
]
const LEVELS: { v: Level; label: string }[] = [
  { v: 'new', label: 'New' },
  { v: 'some', label: 'Some' },
  { v: 'comfortable', label: 'Comfortable' },
  { v: 'strong', label: 'Strong' },
]
const TIMES: [number, string][] = [
  [30, 'One small task'],
  [60, 'A lesson or a problem'],
  [90, 'A steady evening'],
  [120, 'Lesson and practice'],
  [150, 'Learn, practise, build'],
  [180, 'Going all in'],
]
const topicId = (name: string) => 'topic-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

export type StepId = 'focus' | 'level' | 'time' | 'days' | 'start' | 'plan'

/** Everything the learner has answered so far, and what plan it makes. */
export function useWizard({ steps }: { steps: StepId[] }) {
  const app = useApp()
  const { workbookTasks, today, resources, states, template, profile } = app
  const [at, setAt] = useState(0)
  const [topics, setTopics] = useState<string[]>([])
  const [subtopics, setSubtopics] = useState<string[]>([])
  const [first, setFirst] = useState<string[]>([])
  const [levels, setLevels] = useState<Record<string, Level>>(() => ({ ...(profile?.levels as Record<string, Level> | undefined) }))
  const [minutes, setMinutes] = useState(90)
  const [days, setDays] = useState([1, 2, 3, 4, 5, 6])
  const [start, setStart] = useState<DateKey>(today)
  const [adaptive, setAdaptive] = useState(true)
  const [tz, setTz] = useState(profile?.timezone ?? detectTimeZone())

  const everything = subtopics.length === 0 && ALL.every((t) => topics.includes(t)) && topics.length === ALL.length
  const plan = useMemo(() => {
    const p: Plan = { id: 'preview', mode: everything ? 'template' : 'custom', name: '', templateId: template.templateId, templateVersion: template.schemaVersion, startDate: start, studyDays: days, dailyMinutes: minutes, timezone: tz, sundayOptional: !days.includes(0), pausedDates: [], topics, subtopics }
    const pool = planPool(p, workbookTasks, customTasks(resources))
    const valid = days.length > 0 && !!start && start >= today && minutes >= 15
    const sch = valid ? buildSchedule({ tasks: pool, plan: p, states }) : null
    const firstWeek = sch ? [...sch.byDate.entries()].filter(([d]) => d >= start && d < addDays(start, 7)).sort(([a], [b]) => a.localeCompare(b)) : []
    const missing = topics.filter((t) => !pool.some((x) => x.topic === t))
    return { pool, schedule: topics.length ? sch : null, finish: sch?.finishDate ?? null, firstWeek, missing }
  }, [everything, topics, subtopics, days, minutes, start, tz, today, workbookTasks, resources, states, template])

  /** What a chosen topic builds on that is neither chosen nor known. */
  const gaps = useMemo(() => {
    const done: Record<string, number> = {}
    for (const t of workbookTasks) if (states[t.id]?.status === 'done') done[t.topic] = (done[t.topic] ?? 0) + 1
    const m = new Map<string, { prereq: string; for: string[]; why: string }>()
    for (const t of topics) {
      for (const p of prereqStatus(t, done, levels, profile?.waivers)) {
        if (p.met || topics.includes(p.prereq)) continue
        const g = m.get(p.prereq)
        if (g) g.for.push(t)
        else m.set(p.prereq, { prereq: p.prereq, for: [t], why: p.why })
      }
    }
    return [...m.values()]
  }, [topics, levels, workbookTasks, states, profile?.waivers])

  const input: PlanInput = {
    adaptive,
    mode: everything ? 'template' : 'custom',
    name: everything ? 'Full-stack plan' : topics.map((t) => SHORT_TOPIC[t] ?? t).slice(0, 3).join(' + ').slice(0, 90) + (topics.length > 3 ? ` + ${topics.length - 3} more` : ''),
    startDate: start,
    studyDays: days,
    dailyMinutes: minutes,
    timezone: tz,
    sundayOptional: !days.includes(0),
    levels,
    ...(everything ? {} : { topics, subtopics, priorities: Object.fromEntries(first.filter((t) => topics.includes(t)).map((t) => [t, 2])) }),
  }

  /** Save the answers as the active plan. */
  async function save() {
    const known = [...ALL, ...app.topics.map((t) => t.name)]
    for (const name of topics.filter((t) => !known.includes(t))) await app.actions.saveTopic({ id: topicId(name), name, state: 'active', priority: 1 })
    return app.actions.createPlan(input)
  }

  const step = steps[at]
  const blocked = {
    focus: !topics.length && 'Pick at least one thing to study.',
    level: false,
    time: (minutes < 15 || minutes > 600) && 'Choose between 15 minutes and 10 hours.',
    days: !days.length && 'Pick at least one day.',
    start: (!start || start < today) && 'Pick today or a later date.',
    plan: !plan.finish && 'Nothing to schedule yet. Go back and pick a topic that has tasks.',
  }[step] as string | false
  return {
    steps, at, step, blocked, go: setAt, save, input, plan, gaps, everything, today,
    topics, setTopics, subtopics, setSubtopics, first, setFirst, levels, setLevels, minutes, setMinutes, days, setDays, start, setStart, adaptive, setAdaptive, tz, setTz,
  }
}
export type Wizard = ReturnType<typeof useWizard>

const QUESTION: Record<StepId, string> = {
  focus: 'What do you want to get good at?',
  level: 'How much do you know already?',
  time: 'How long can you study in a day?',
  days: 'Which days do you study?',
  start: 'When do you start?',
  plan: 'Your plan is ready',
}

/** One question at a time. */
export function PlanWizard({ w, busy, onDone, doneLabel, titleClass = 'heading text-[1.6rem]' }: { w: Wizard; busy: boolean; onDone: () => void; doneLabel: string; titleClass?: string }) {
  const { at, steps, step } = w
  const title = useRef<HTMLHeadingElement>(null)
  const shown = useRef(at)
  useEffect(() => {
    if (shown.current === at) return
    shown.current = at
    title.current?.focus({ preventScroll: true })
    // Setup is a page of its own; inside Settings the questions sit further down.
    if (title.current?.closest('.split')) window.scrollTo({ top: 0 })
    else title.current?.scrollIntoView({ block: 'nearest' })
  }, [at])
  const last = at === steps.length - 1
  return (
    <form
      className="wizard"
      onSubmit={(e) => {
        e.preventDefault()
        if (w.blocked || busy) return
        if (last) onDone()
        else w.go(at + 1)
      }}
    >
      <div className="wizard-head">
        <div className="gauge" role="progressbar" aria-label="Setup" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-valuetext={`Step ${at + 1} of ${steps.length}`}>
          {steps.map((s, i) => <span key={s} style={{ '--fill': i <= at ? 1 : 0 } as React.CSSProperties} />)}
        </div>
        <h1 ref={title} tabIndex={-1} className={cx('outline-none', titleClass)}>{QUESTION[step]}</h1>
      </div>
      <div className="panel wizard-panel">
        <div key={step} className="wizard-body">
          {step === 'focus' && <FocusStep w={w} />}
          {step === 'level' && <LevelStep w={w} />}
          {step === 'time' && <TimeStep w={w} />}
          {step === 'days' && <DaysStep w={w} />}
          {step === 'start' && <StartStep w={w} />}
          {step === 'plan' && <PlanStep w={w} />}
        </div>
        <div className="wizard-foot">
          {at > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => w.go(at - 1)}>
              <ArrowLeft size={16} aria-hidden /> Back
            </button>
          )}
          <p className="hint min-w-0 flex-1 text-right" role="status">{w.blocked || <Note w={w} />}</p>
          <button className="btn btn-primary btn-lg" disabled={!!w.blocked || busy}>
            {last ? doneLabel : 'Next'} <ArrowRight size={17} strokeWidth={2.4} aria-hidden />
          </button>
        </div>
      </div>
    </form>
  )
}

/** What the current answer adds up to. */
function Note({ w }: { w: Wizard }): ReactNode {
  if (w.step === 'focus') return `${w.topics.length} topic${w.topics.length === 1 ? '' : 's'} · ${formatMinutes(w.plan.pool.reduce((n, t) => n + t.minutes, 0))} of work`
  if (w.step === 'time' || w.step === 'days') return `${formatMinutes(w.minutes * w.days.length)} a week`
  if (w.step === 'start') return formatDate(w.start, 'long')
  return null
}

const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])

function FocusStep({ w }: { w: Wizard }) {
  const { workbookTasks, topics: mine } = useApp()
  const [extra, setExtra] = useState('')
  const hours = useMemo(() => {
    const m: Record<string, number> = {}
    for (const t of workbookTasks) m[t.topic] = (m[t.topic] ?? 0) + t.minutes
    return m
  }, [workbookTasks])
  const own = mine.filter((t) => t.state !== 'archived').map((t) => t.name)
  const list = [...new Set([...ALL, ...own, ...w.topics])]
  function add() {
    const name = extra.trim().replace(/\s+/g, ' ').slice(0, 60)
    if (!name) return
    const [m] = resolveTopic(name, mine)
    const target = m?.topic ?? name
    if (!w.topics.includes(target)) w.setTopics([...w.topics, target])
    if (m?.subtopic && !w.subtopics.includes(m.subtopic)) w.setSubtopics([...w.subtopics, m.subtopic])
    setExtra('')
  }
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center gap-2" role="group" aria-label="Start from a goal">
        {PATHS.map((p) => {
          const on = same(p.topics, w.topics)
          return (
            <button key={p.label} type="button" className="chip" aria-pressed={on} onClick={() => { w.setTopics(on ? [] : p.topics); w.setSubtopics([]) }}>
              {p.label}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Topics">
        {list.map((t) => {
          const Icon = TOPIC_ICON[t] ?? Shapes
          return (
            <button key={t} type="button" className="choice" aria-pressed={w.topics.includes(t)} onClick={() => w.setTopics(flip(w.topics, t))}>
              <Icon size={22} strokeWidth={2.1} className="shrink-0" />
              <span className="min-w-0">
                <span className="block font-bold text-balance">{t}</span>
                <span className="choice-note">{hours[t] ? `${Math.round(hours[t] / 60)} h` : 'Your own'}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <label htmlFor="extra-topic" className="sr-only">Add a topic</label>
        <input id="extra-topic" className="field max-w-xs" placeholder="Something else, like Rust" maxLength={60} value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button type="button" className="btn" onClick={add} disabled={!extra.trim()}><Plus size={16} strokeWidth={2.4} aria-hidden /> Add</button>
      </div>
    </>
  )
}

function LevelStep({ w }: { w: Wizard }) {
  const { workbookTasks } = useApp()
  const parts = useMemo(() => subtopicsByTopic(workbookTasks), [workbookTasks])
  return (
    <>
      {w.gaps.length > 0 && (
        <div className="mb-4 rounded-md bg-amber-wash px-4 py-3.5" role="group" aria-label="Missing basics">
          <p className="font-bold">Some of this builds on things you did not pick.</p>
          <ul className="mt-2 space-y-2.5">
            {w.gaps.map((g) => (
              <li key={g.prereq} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-[13rem] flex-1 text-sm">
                  <strong>{g.prereq}</strong> comes before {g.for.map((t) => SHORT_TOPIC[t] ?? t).join(' and ')}.
                </p>
                <button type="button" className="btn btn-sm btn-primary" aria-label={`Add ${g.prereq}`} onClick={() => w.setTopics([...w.topics, g.prereq])}><Plus size={15} strokeWidth={2.4} aria-hidden /> Add it</button>
                <button type="button" className="btn btn-sm" aria-label={`I know ${g.prereq}`} onClick={() => w.setLevels({ ...w.levels, [g.prereq]: 'comfortable' })}>I know it</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="rows">
        {w.topics.map((t) => <LevelRow key={t} t={t} parts={parts[t] ?? []} w={w} />)}
      </ul>
    </>
  )
}

function LevelRow({ t, parts, w }: { t: string; parts: string[]; w: Wizard }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const picked = w.subtopics.filter((s) => parts.includes(s)).length
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5">
      <div>
        <p className="font-bold">{t}</p>
        <button type="button" className="inline-flex min-h-7 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink" aria-expanded={open} aria-controls={id} aria-label={`Parts of ${t}`} onClick={() => setOpen(!open)}>
          {[picked ? `${picked} part${picked === 1 ? '' : 's'}` : 'All of it', w.first.includes(t) && 'comes first'].filter(Boolean).join(', ')}
          <ChevronDown size={14} strokeWidth={2.4} aria-hidden className={cx('transition-transform duration-200', open && 'rotate-180')} />
        </button>
      </div>
      <div className="segmented" role="group" aria-label={`Level in ${t}`}>
        {LEVELS.map((l) => (
          <button key={l.v} type="button" className="tab" aria-pressed={(w.levels[t] ?? 'new') === l.v} onClick={() => w.setLevels({ ...w.levels, [t]: l.v })}>{l.label}</button>
        ))}
      </div>
      <div id={id} hidden={!open} className="flex w-full flex-wrap gap-1.5 pb-1">
        <button type="button" className="chip" aria-pressed={w.first.includes(t)} onClick={() => w.setFirst(flip(w.first, t))}>Suggest this first</button>
        {parts.map((s) => (
          <button key={s} type="button" className="chip" aria-pressed={w.subtopics.includes(s)} onClick={() => w.setSubtopics(flip(w.subtopics, s))}>{s}</button>
        ))}
      </div>
    </li>
  )
}

function TimeStep({ w }: { w: Wizard }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Minutes per study day">
        {TIMES.map(([m, note]) => (
          <button key={m} type="button" className="choice choice-tall" aria-pressed={w.minutes === m} onClick={() => w.setMinutes(m)}>
            <span className="display text-[1.35rem] whitespace-nowrap sm:text-[1.8rem]">{formatMinutes(m)}</span>
            <span className="choice-note">{note}</span>
          </button>
        ))}
      </div>
      <label className="mt-4 flex flex-wrap items-center gap-2.5 font-semibold">
        Or exactly
        <input type="number" inputMode="numeric" min={15} max={600} step={5} className="field w-24 text-center" aria-label="Minutes per day" value={w.minutes || ''} onChange={(e) => w.setMinutes(Number(e.target.value) || 0)} />
        minutes
      </label>
    </>
  )
}

function DaysStep({ w }: { w: Wizard }) {
  return (
    <>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Study days">
        {DAY_ORDER.map((d) => (
          <button key={d} type="button" className="choice choice-day" aria-pressed={w.days.includes(d)} onClick={() => w.setDays(w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d].sort())}>
            {WEEKDAY_SHORT[d]}
          </button>
        ))}
      </div>
      <p className="mt-4 max-w-[56ch] text-ink-2">The days you leave out are rest days. They never break your streak.</p>
    </>
  )
}

function StartStep({ w }: { w: Wizard }) {
  const monday = addDays(mondayOf(w.today), 7)
  const quick: [string, DateKey][] = [['Today', w.today], ['Tomorrow', addDays(w.today, 1)]]
  if (monday !== quick[1][1]) quick.push(['Next Monday', monday])
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Start date">
        {quick.map(([label, d]) => (
          <button key={label} type="button" className="choice choice-tall" aria-pressed={w.start === d} onClick={() => w.setStart(d)}>
            <span className="display text-[1.6rem]">{label}</span>
            <span className="choice-note">{formatDate(d, 'weekday')}</span>
          </button>
        ))}
      </div>
      <label className="mt-4 flex flex-wrap items-center gap-2.5 font-semibold">
        Or on
        <input type="date" className="field w-auto" aria-label="Start on" min={w.today} value={w.start} onChange={(e) => w.setStart(e.target.value)} />
      </label>
    </>
  )
}

function PlanStep({ w }: { w: Wizard }) {
  const { taskById } = useApp()
  const zones = useMemo(() => timeZones(w.tz, 'UTC'), [w.tz])
  const { plan } = w
  const facts: [string, string][] = [
    ['You finish', plan.finish ? formatDate(plan.finish, 'long') : 'Not yet'],
    ['Every week', `${formatMinutes(w.minutes * w.days.length)} over ${w.days.length} day${w.days.length === 1 ? '' : 's'}`],
    ['In total', `${plan.pool.length} tasks`],
  ]
  return (
    <div className="space-y-5">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_auto_auto] sm:justify-between">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-ink-3">{k}</dt>
            <dd className="text-[1.12rem] font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      {plan.missing.length > 0 && (
        <div className="rounded-md bg-amber-wash px-4 py-3.5 text-sm">
          <p className="flex items-center gap-2 font-bold"><AlertTriangle size={16} aria-hidden /> No tasks yet</p>
          {plan.missing.map((t) => <p key={t} className="mt-1">{contentGap(t).message} You can add one in Settings under Resources.</p>)}
        </div>
      )}
      {w.gaps.length > 0 && (
        <p className="flex items-start gap-2 text-sm text-ink-2">
          <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
          <span>You skipped {w.gaps.map((g) => g.prereq).join(', ')}. Go back to “{QUESTION.level}” if you want to add it.</span>
        </p>
      )}
      <section aria-labelledby="first-week">
        <h2 id="first-week" className="mb-2 font-bold">First week</h2>
        {plan.firstWeek.length === 0 ? (
          <p className="text-ink-2">Nothing lands in the first seven days.</p>
        ) : (
          <ol className="rows">
            {plan.firstWeek.map(([d, ids]) => (
              <li key={d} className="grid grid-cols-[minmax(0,1fr)] gap-x-4 py-2.5 sm:grid-cols-[7rem_minmax(0,1fr)]">
                <span className="font-semibold">{formatDate(d, 'weekday')}</span>
                <ul className="text-ink-2">
                  {ids.map((id) => {
                    const t = taskById.get(id)
                    return t && <li key={id} className="flex justify-between gap-3"><span className="min-w-0 truncate">{titleLines(t.title).head}</span><span className="shrink-0 text-ink-3">{t.minutes} min</span></li>
                  })}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </section>
      <AdaptiveOption value={w.adaptive} onChange={w.setAdaptive} />
      <details>
        <summary className="link inline-block text-sm">Time zone: {w.tz.replaceAll('_', ' ')}</summary>
        <div className="mt-3 max-w-xs">
          <Field label="Time zone" htmlFor="wizard-tz" hint="Your day ends at midnight here.">
            <select id="wizard-tz" className="field" value={w.tz} onChange={(e) => w.setTz(e.target.value)}>
              {zones.map((z) => <option key={z}>{z}</option>)}
            </select>
          </Field>
        </div>
      </details>
    </div>
  )
}

