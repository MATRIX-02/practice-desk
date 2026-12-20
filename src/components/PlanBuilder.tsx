import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Info } from 'lucide-react'
import { customTasks, planPool, useApp, type PlanInput } from '../data/AppData'
import { titleLines } from '../domain/curriculum'
import { addDays, detectTimeZone, formatDate, formatMinutes, WEEKDAY_SHORT } from '../domain/dates'
import { contentGap } from '../domain/recommend'
import { buildSchedule } from '../domain/schedule'
import { CATALOG_TOPICS, prereqStatus, resolveTopic, subtopicsByTopic } from '../domain/topics'
import type { DateKey, Level, Plan } from '../domain/types'
import { Field, cx } from '../ui/ui'

export const MINUTE_OPTIONS = [30, 60, 90, 120, 150, 180]
const LEVELS: { v: Level; label: string }[] = [
  { v: 'new', label: 'New' },
  { v: 'some', label: 'Some' },
  { v: 'comfortable', label: 'Comfortable' },
  { v: 'strong', label: 'Strong' },
]

/** IANA zones for a select. Always contains the zones passed in (e.g. the saved one, or UTC). */
export function timeZones(...include: (string | undefined)[]): string[] {
  let list: string[] = []
  try {
    list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  } catch {
    /* older browsers */
  }
  return [...new Set([...include.filter((z): z is string => !!z), ...(list.length ? list : ['Asia/Kolkata', 'UTC'])])]
}

export function DaysPicker({ value, onChange, idPrefix }: { value: number[]; onChange: (v: number[]) => void; idPrefix: string }) {
  const order = [1, 2, 3, 4, 5, 6, 0]
  return (
    <fieldset>
      <legend className="label">Study days</legend>
      <div className="flex flex-wrap gap-1.5">
        {order.map((d) => {
          const on = value.includes(d)
          return (
            <button key={d} id={`${idPrefix}-d${d}`} type="button" className="chip w-12 justify-center" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort())}>
              {WEEKDAY_SHORT[d]}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function MinutesPicker({ value, onChange, idPrefix }: { value: number; onChange: (v: number) => void; idPrefix: string }) {
  const custom = !MINUTE_OPTIONS.includes(value)
  const [showCustom, setShowCustom] = useState(custom)
  return (
    <fieldset>
      <legend className="label">Minutes per study day</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {MINUTE_OPTIONS.map((m) => (
          <button key={m} type="button" className="chip tabular-nums" aria-pressed={!showCustom && value === m} onClick={() => (setShowCustom(false), onChange(m))}>
            {m}
          </button>
        ))}
        <button type="button" className="chip" aria-pressed={showCustom} onClick={() => setShowCustom(true)}>
          Custom
        </button>
        {showCustom && (
          <span className="flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-custom`} className="sr-only">
              Custom minutes
            </label>
            <input id={`${idPrefix}-custom`} type="number" min={15} max={600} step={5} className="field h-8 w-20 tabular-nums" value={value} onChange={(e) => onChange(Math.max(15, Math.min(600, Number(e.target.value) || 15)))} />
            <span className="text-sm text-ink-3">min</span>
          </span>
        )}
      </div>
    </fieldset>
  )
}

/** Template path: original sequence with a start-date choice and a finish date shown before saving. */
export function AdaptiveOption({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-rule-strong bg-raised p-4">
      <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--ink)]" checked={value} onChange={e => onChange(e.target.checked)} />
      <span>
        <strong className="block font-semibold">Adaptive schedule</strong>
        <span className="text-sm text-ink-2">Carry missed work forward, skip blocks finished early and prioritize due retries within your study hours. Keep rest days and manual moves.</span>
      </span>
    </label>
  )
}

export function TemplatePlanForm({ onSubmit, busy, submitLabel = 'Start the 40-week plan' }: { onSubmit: (p: PlanInput) => void; busy: boolean; submitLabel?: string }) {
  const { template, today, workbookTasks } = useApp()
  const original = template.startMonday
  const tomorrow = addDays(today, 1)
  const [choice, setChoice] = useState<'original' | 'today' | 'tomorrow' | 'chosen'>(original >= today ? 'original' : 'today')
  const [chosen, setChosen] = useState<DateKey>(addDays(today, 2))
  const [adaptive, setAdaptive] = useState(true)
  const [studyDays, setStudyDays] = useState([1, 2, 3, 4, 5, 6])
  const [minutes, setMinutes] = useState(150)
  const [tz, setTz] = useState(template.timezone)
  const [sunday, setSunday] = useState(true)
  const start = choice === 'original' ? original : choice === 'today' ? today : choice === 'tomorrow' ? tomorrow : chosen
  // Any day works: the first study day is the first selected weekday on or after the start date.
  const chosenInvalid = choice === 'chosen' && (!chosen || chosen < today)
  const finish = useMemo(() => {
    if (!studyDays.length || chosenInvalid) return null
    const plan: Plan = { id: 'preview', mode: 'template', name: '', templateId: template.templateId, templateVersion: template.schemaVersion, startDate: start, studyDays, dailyMinutes: minutes, timezone: tz, sundayOptional: sunday, pausedDates: [] }
    return buildSchedule({ tasks: workbookTasks, plan }).finishDate
  }, [start, studyDays, minutes, tz, sunday, workbookTasks, template, chosenInvalid])
  const tzs = useMemo(() => timeZones(template.timezone, 'UTC'), [template.timezone])
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!studyDays.length || chosenInvalid) return
        onSubmit({ adaptive, mode: 'template', name: '40-week plan', startDate: start, studyDays, dailyMinutes: minutes, timezone: tz, sundayOptional: sunday })
      }}
    >
      <fieldset>
        <legend className="label">Start date</legend>
        <div className="space-y-2">
          <Radio name="start" checked={choice === 'original'} onChange={() => setChoice('original')} label={`Original start: ${formatDate(original, 'long')}`} hint={original < today ? 'Already passed. Past days would start as missed.' : 'As written in the workbook.'} disabled={original < today} />
          {today !== original && <Radio name="start" checked={choice === 'today'} onChange={() => setChoice('today')} label={`Today: ${formatDate(today, 'long')}`} />}
          {tomorrow !== original && <Radio name="start" checked={choice === 'tomorrow'} onChange={() => setChoice('tomorrow')} label={`Tomorrow: ${formatDate(tomorrow, 'long')}`} />}
          <Radio name="start" checked={choice === 'chosen'} onChange={() => setChoice('chosen')} label="Another date" hint="Any day of the week. Work starts on the first study day from that date." />
          {choice === 'chosen' && (
            <div className="ml-7 max-w-xs">
              <input type="date" aria-label="Start date" className="field" min={today} value={chosen} aria-invalid={chosenInvalid} onChange={(e) => setChosen(e.target.value)} />
              {chosenInvalid && <p className="mt-1 text-[0.8125rem] text-danger">Pick today or a later date.</p>}
            </div>
          )}
        </div>
      </fieldset>
      <AdaptiveOption value={adaptive} onChange={setAdaptive} />
      <DaysPicker value={studyDays} onChange={setStudyDays} idPrefix="tpl" />
      <MinutesPicker value={minutes} onChange={setMinutes} idPrefix="tpl" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Time zone" htmlFor="tpl-tz" hint="Daily boundaries and streaks use this zone.">
          <select id="tpl-tz" className="field" value={tz} onChange={(e) => setTz(e.target.value)}>
            {tzs.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </Field>
        <label className="flex items-start gap-2 self-end pb-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--ink)]" checked={sunday} onChange={(e) => setSunday(e.target.checked)} />
          <span>
            Sunday optional
            <span className="block text-ink-3">Catch-up or extra practice. Never required.</span>
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rule bg-sunk px-4 py-3">
        <p className="text-sm">
          {finish ? (
            <>
              <span className="text-ink-3">Finishes</span> <strong className="font-semibold tabular-nums">{formatDate(finish, 'long')}</strong>
              <span className="text-ink-3"> · 720 blocks · {formatMinutes(minutes)} a day</span>
            </>
          ) : (
            <span className="text-danger">Choose at least one study day and a valid start date.</span>
          )}
        </p>
        <button className="btn btn-primary h-10" disabled={busy || !finish}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

function Radio({ name, checked, onChange, label, hint, disabled }: { name: string; checked: boolean; onChange: () => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cx('flex cursor-pointer items-start gap-3 rounded-sm border px-3 py-2.5', checked ? 'border-ink bg-raised' : 'border-rule-strong', disabled && 'cursor-not-allowed opacity-60')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="mt-1 size-4 accent-[var(--ink)]" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-ink-3">{hint}</span>}
      </span>
    </label>
  )
}

/** Custom path: topics, levels, resources, language, priority, availability, then a preview. */
export function CustomPlanForm({ onSubmit, busy }: { onSubmit: (p: PlanInput, newTopics: string[]) => void; busy: boolean }) {
  const app = useApp()
  const { workbookTasks, today, resources, states, topics: customTopics } = app
  const subsByTopic = useMemo(() => subtopicsByTopic(workbookTasks), [workbookTasks])
  const [topics, setTopics] = useState<string[]>(['Data structures and algorithms', 'Spring Boot and backend'])
  const [subtopics, setSubtopics] = useState<string[]>([])
  const [levels, setLevels] = useState<Record<string, Level>>({ Java: 'some', 'React and TypeScript': 'comfortable' })
  const [priorities, setPriorities] = useState<Record<string, number>>({})
  const [extra, setExtra] = useState('')
  const [goal, setGoal] = useState('Backend-focused full-stack roles and SDE interviews')
  const [language, setLanguage] = useState('Java')
  const [prefs, setPrefs] = useState<string[]>(['video', 'reading', 'exercise'])
  const [adaptive, setAdaptive] = useState(true)
  const [studyDays, setStudyDays] = useState([1, 2, 3, 4, 5, 6])
  const [minutes, setMinutes] = useState(90)
  const [tz, setTz] = useState(app.profile?.timezone ?? detectTimeZone())
  const [start, setStart] = useState<DateKey>(today)
  const [step, setStep] = useState<'edit' | 'preview'>('edit')
  const tzs = useMemo(() => timeZones(app.profile?.timezone, 'UTC'), [app.profile?.timezone])
  const allTopics = [...CATALOG_TOPICS, ...customTopics.filter((t) => t.state !== 'archived').map((t) => t.name)]
  const unknown = topics.filter((t) => !(CATALOG_TOPICS as readonly string[]).includes(t))

  const preview = useMemo(() => {
    const plan: Plan = { id: 'preview', mode: 'custom', name: '', templateId: '', templateVersion: 1, startDate: start, studyDays, dailyMinutes: minutes, timezone: tz, sundayOptional: true, pausedDates: [], topics, subtopics }
    const pool = planPool(plan, workbookTasks, customTasks(resources))
    const sch = buildSchedule({ tasks: pool, plan, states })
    const firstWeek = [...sch.byDate.entries()].filter(([d]) => d >= start && d < addDays(start, 7)).sort(([a], [b]) => a.localeCompare(b))
    const completed: Record<string, number> = {}
    for (const t of workbookTasks) if (states[t.id]?.status === 'done') completed[t.topic] = (completed[t.topic] ?? 0) + 1
    const gaps = topics.flatMap((t) => prereqStatus(t, completed, levels, app.profile?.waivers).filter((p) => !p.met && !topics.includes(p.prereq)))
    const missing = topics.filter((t) => !pool.some((x) => x.topic === t))
    return { pool, sch, firstWeek, gaps, missing }
  }, [start, studyDays, minutes, tz, topics, subtopics, workbookTasks, resources, states, levels, app.profile?.waivers])

  const toggleTopic = (t: string) => setTopics((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))
  const addExtra = () => {
    const name = extra.trim()
    if (!name) return
    const m = resolveTopic(name, customTopics)
    const target = m[0]?.topic ?? name.replace(/\s+/g, ' ')
    if (!topics.includes(target)) setTopics((s) => [...s, target])
    if (m[0]?.subtopic && !subtopics.includes(m[0].subtopic)) setSubtopics((s) => [...s, m[0].subtopic!])
    setExtra('')
  }

  if (step === 'preview') {
    const weekly = (minutes * studyDays.length) / 60
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Summary label="Expected weekly hours" value={`${weekly.toFixed(1)} h`} sub={`${studyDays.length} days × ${minutes} min`} />
          <Summary label="Tasks assigned" value={String(preview.pool.length)} sub={`${topics.length} topic${topics.length === 1 ? '' : 's'}`} />
          <Summary label="Finishes" value={preview.sch.finishDate ? formatDate(preview.sch.finishDate) : '—'} sub={`Starts ${formatDate(start, 'weekday')}`} />
        </div>
        {preview.missing.length > 0 && (
          <div className="rounded-md border border-amber-rich bg-raised px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <span className="gold-chip"><AlertTriangle size={11} aria-hidden /> Missing resources</span>
            </p>
            {preview.missing.map((t) => (
              <p key={t} className="mt-1 text-ink-2">
                {contentGap(t).message} You can add one in Settings → Resources after confirming.
              </p>
            ))}
          </div>
        )}
        {preview.gaps.length > 0 && (
          <div className="rounded-md border border-rule bg-sunk px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <Info size={15} aria-hidden /> Prerequisite gaps
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2">
              {preview.gaps.map((g) => (
                <li key={g.topic + g.prereq}>
                  <strong className="font-medium text-ink">{g.topic}</strong> needs {g.prereq} ({g.done} of {g.needed} tasks done). {g.why} Add {g.prereq} to this plan, set your level to Comfortable, or waive it in Settings.
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h3 className="mb-2 text-sm font-semibold">First week</h3>
          {preview.firstWeek.length === 0 ? (
            <p className="text-sm text-ink-2">Nothing is scheduled in the first week. Check topics and study days.</p>
          ) : (
            <ol className="divide-y divide-rule rounded-md border border-rule">
              {preview.firstWeek.map(([d, ids]) => (
                <li key={d} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[8rem_1fr]">
                  <span className="text-sm font-medium tabular-nums">{formatDate(d, 'weekday')}</span>
                  <ul className="text-sm text-ink-2">
                    {ids.map((id) => {
                      const t = app.taskById.get(id)!
                      return (
                        <li key={id}>
                          {titleLines(t.title).head} <span className="text-ink-3">· {t.topic} · {t.minutes} min</span>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>
        <AdaptiveOption value={adaptive} onChange={setAdaptive} />
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn" onClick={() => setStep('edit')}>
            Back to edit
          </button>
          <button
            className="btn btn-primary h-10"
            disabled={busy || topics.length === 0}
            onClick={() =>
              onSubmit(
                { adaptive, mode: 'custom', name: topics.length <= 2 ? `Custom: ${topics.join(' + ')}` : `Custom: ${topics.length} topics`, startDate: start, studyDays, dailyMinutes: minutes, timezone: tz, sundayOptional: !studyDays.includes(0), topics, subtopics, goal, language, resourcePrefs: prefs, priorities, levels },
                unknown,
              )
            }
          >
            <Check size={15} aria-hidden /> Confirm plan
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (topics.length) setStep('preview')
      }}
    >
      <fieldset>
        <legend className="label">Topics</legend>
        <div className="flex flex-wrap gap-1.5">
          {allTopics.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={topics.includes(t)} onClick={() => toggleTopic(t)}>
              {topics.includes(t) && <Check size={12} aria-hidden />}
              {t}
            </button>
          ))}
          {unknown
            .filter((t) => !allTopics.includes(t))
            .map((t) => (
              <button key={t} type="button" className="chip" aria-pressed onClick={() => toggleTopic(t)}>
                <Check size={12} aria-hidden /> {t} <span className="text-amber-ink">(no seeded track)</span>
              </button>
            ))}
        </div>
        <div className="mt-2 flex max-w-md gap-2">
          <label htmlFor="extra-topic" className="sr-only">
            Add a topic
          </label>
          <input id="extra-topic" className="field" placeholder="Add a topic, e.g. Springboot or Rust" value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addExtra())} />
          <button type="button" className="btn" onClick={addExtra} disabled={!extra.trim()}>
            Add
          </button>
        </div>
      </fieldset>
      {topics.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-rule">
          <table className="table">
            <caption className="sr-only">Level, priority and subtopics per topic</caption>
            <thead>
              <tr>
                <th>Topic</th>
                <th>Current ability</th>
                <th>Priority</th>
                <th>Subtopics (optional)</th>
              </tr>
            </thead>
            <tbody>
              {topics.map((t) => (
                <tr key={t}>
                  <td className="font-medium">{t}</td>
                  <td>
                    <select aria-label={`Ability in ${t}`} className="field h-8 min-h-0 w-36 py-0" value={levels[t] ?? 'new'} onChange={(e) => setLevels((l) => ({ ...l, [t]: e.target.value as Level }))}>
                      {LEVELS.map((l) => (
                        <option key={l.v} value={l.v}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Priority of ${t}`} className="field h-8 min-h-0 w-28 py-0" value={priorities[t] ?? 0} onChange={(e) => setPriorities((p) => ({ ...p, [t]: Number(e.target.value) }))}>
                      <option value={2}>High</option>
                      <option value={1}>Medium</option>
                      <option value={0}>Normal</option>
                    </select>
                  </td>
                  <td>
                    {subsByTopic[t]?.length ? (
                      <details>
                        <summary className="cursor-pointer text-sm text-ink-2">{subtopics.filter((s) => subsByTopic[t].includes(s)).length || 'All'} selected</summary>
                        <div className="mt-2 flex max-w-lg flex-wrap gap-1">
                          {subsByTopic[t].map((s) => (
                            <button key={s} type="button" className="chip" aria-pressed={subtopics.includes(s)} onClick={() => setSubtopics((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </details>
                    ) : (
                      <span className="text-sm text-ink-3">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Goal" htmlFor="goal">
          <input id="goal" className="field" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </Field>
        <Field label="Coding language" htmlFor="lang">
          <select id="lang" className="field" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {['Java', 'TypeScript', 'JavaScript', 'Python', 'C++', 'Go', 'Kotlin'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="label">Preferred resources</legend>
        <div className="flex flex-wrap gap-1.5">
          {['video', 'reading', 'exercise', 'course'].map((r) => (
            <button key={r} type="button" className="chip capitalize" aria-pressed={prefs.includes(r)} onClick={() => setPrefs((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]))}>
              {r}
            </button>
          ))}
        </div>
      </fieldset>
      <DaysPicker value={studyDays} onChange={setStudyDays} idPrefix="cus" />
      <MinutesPicker value={minutes} onChange={setMinutes} idPrefix="cus" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" htmlFor="cus-start">
          <input id="cus-start" type="date" className="field" min={today} value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Time zone" htmlFor="cus-tz">
          <select id="cus-tz" className="field" value={tz} onChange={(e) => setTz(e.target.value)}>
            {tzs.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex justify-end">
        <button className="btn btn-primary h-10" disabled={!topics.length || !studyDays.length}>
          Preview first week
        </button>
      </div>
    </form>
  )
}

function Summary({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-md border border-rule bg-raised px-4 py-3">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-ink-3">{sub}</p>
    </div>
  )
}
