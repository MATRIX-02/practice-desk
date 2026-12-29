import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Archive, Check, FlaskConical, LogOut, Pause, Pencil, Play, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useAuth } from '../data/auth'
import { demoStore, useApp } from '../data/AppData'
import { opId } from '../data/store'
import { formatDate, formatMinutes, WEEKDAY_SHORT } from '../domain/dates'
import { CATALOG_TOPICS, TOPIC_PREREQS } from '../domain/topics'
import type { CustomResource, CustomTopic, Level } from '../domain/types'
import { timeZones } from '../components/PlanBuilder'
import { Dialog, Field, cx } from '../ui/ui'
import { PageHead } from '../ui/PageHead'
import { NotificationsSection } from '../components/NotificationsSettings'
import { GitHubSettings } from '../code/GitHubSettings'

export default function SettingsPage() {
  const { user, logout, demo } = useAuth()
  const app = useApp()
  const navigate = useNavigate()
  const { profile, plan, plans, actions } = app
  const [tz, setTz] = useState(profile?.timezone ?? 'Asia/Kolkata')
  const tzs = useMemo(() => timeZones(profile?.timezone, 'UTC'), [profile?.timezone])
  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
  }, [])
  return (
    <div className="page">
      <PageHead place="settings" compact title="Settings" sub={plan ? `${plan.name} · ${formatMinutes(plan.dailyMinutes)} a day` : undefined} />
      <div className="page-body grid items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="panel sticky top-[76px] p-2 max-lg:hidden">
        {[['account', 'Account'], ['time-zone', 'Time zone'], ['plan', 'Plan'], ['github', 'GitHub'], ['notifications', 'Reminders'], ['levels', 'Levels'], ['topics', 'Topics'], ['resources', 'Resources'], ['clear', 'Clear progress']].map(([id, label]) => (
          <a key={id} href={'#' + id} className="block rounded-md px-3 py-2 font-semibold hover:bg-hover">{label}</a>
        ))}
      </nav>
      <div className="min-w-0 space-y-4">
      <Section title="Account" id="account">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-3">Name</dt>
            <dd className="font-medium">{user?.displayName || '—'}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Email</dt>
            <dd className="font-medium break-all">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Sign-in</dt>
            <dd className="font-medium capitalize">{user?.provider === 'demo' ? 'Demo (local only)' : user?.provider}</dd>
          </div>
        </dl>
        <button
          className="btn mt-4"
          onClick={async () => {
            await logout()
            navigate('/login', { replace: true })
          }}
        >
          <LogOut size={14} aria-hidden /> Sign out
        </button>
      </Section>

      <Section title="Time zone" id="time-zone">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72">
            <label className="label" htmlFor="tz">
              Daily boundaries and streaks use
            </label>
            <select id="tz" className="field" value={tz} onChange={(e) => setTz(e.target.value)}>
              {tzs.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </div>
          <button className="btn" disabled={tz === profile?.timezone} onClick={() => actions.updateProfile({ timezone: tz })}>
            Save time zone
          </button>
        </div>
        <p className="hint mt-2">Past completions keep the local date they were recorded on. Only new activity uses the new zone.</p>
      </Section>

      <Section title="Plan" id="plan">
        {plan && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{plan.name}</p>
              <p className="text-sm text-ink-2 tabular-nums">
                Starts {formatDate(plan.startDate)} · {plan.studyDays.map((d) => WEEKDAY_SHORT[d]).join(' ')} · {formatMinutes(plan.dailyMinutes)} a day · {plan.timezone}
              </p>
            </div>
            <Link className="btn" to="/settings/customize">
              <SlidersHorizontal size={14} aria-hidden /> Customize plan
            </Link>
          </div>
        )}
        {plans.length > 1 && (
          <div className="mt-3">
            <p className="label">Other plans (progress is shared across all of them)</p>
            <ul className="rows">
              {plans
                .filter((p) => p.id !== plan?.id)
                .map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span>
                      {p.name} <span className="text-ink-3">· {formatMinutes(p.dailyMinutes)}/day</span>
                    </span>
                    <button className="btn btn-sm" onClick={() => actions.switchPlan(p.id)}>
                      Switch to this plan
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </Section>

      <GitHubSettings />
      <NotificationsSection />
      <LevelsSection />
      <TopicsSection />
      <ResourcesSection />
      <ClearProgressSection />

      {demo && (
        <Section title="Demo tools">
          <p className="flex items-start gap-2 text-sm text-ink-2">
            <FlaskConical size={15} className="mt-0.5 shrink-0" aria-hidden /> Development only. Use this to see how a failed save rolls back.
          </p>
          <button
            className="btn mt-3"
            onClick={() => {
              const s = demoStore()
              if (s) s.failNext = 1
            }}
          >
            Make the next save fail
          </button>
        </Section>
      )}
      </div>
      </div>
    </div>
  )
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  const heading = useId()
  return (
    <section id={id} className="panel scroll-mt-[76px]" aria-labelledby={heading}>
      <h2 id={heading} className="heading mb-3">
        {title}
      </h2>
      {children}
    </section>
  )
}

function LevelsSection() {
  const { profile, actions } = useApp()
  const levels = profile?.levels ?? {}
  const waivers = profile?.waivers ?? {}
  return (
    <Section title="Self-rated ability and prerequisites" id="levels">
      <p className="mb-3 text-sm text-ink-2">Your rating is kept separate from recorded outcomes. "Comfortable" or a waiver lets you test out of a prerequisite.</p>
      <details>
        <summary className="link cursor-pointer text-sm">Edit ratings and waivers ({CATALOG_TOPICS.length} topics)</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Topic</th>
              <th>Your rating</th>
              <th>Waive as a prerequisite</th>
              <th>Unlocks</th>
            </tr>
          </thead>
          <tbody>
            {CATALOG_TOPICS.map((t) => {
              const unlocks = Object.entries(TOPIC_PREREQS)
                .filter(([, list]) => list.some((p) => p.topic === t))
                .map(([k]) => k)
              return (
                <tr key={t}>
                  <td className="font-medium">{t}</td>
                  <td>
                    <select aria-label={`Your rating for ${t}`} className="field w-36" value={levels[t] ?? ''} onChange={(e) => actions.updateProfile({ levels: { ...levels, [t]: (e.target.value || undefined) as Level } })}>
                      <option value="">Not set</option>
                      <option value="new">New</option>
                      <option value="some">Some</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="strong">Strong</option>
                    </select>
                  </td>
                  <td>
                    {unlocks.length ? (
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4" checked={!!waivers[t]} onChange={(e) => actions.updateProfile({ waivers: { ...waivers, [t]: e.target.checked } })} />
                        Waive
                      </label>
                    ) : (
                      <span className="text-sm text-ink-3">—</span>
                    )}
                  </td>
                  <td className="text-sm text-ink-2">{unlocks.join(', ') || '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      </details>
    </Section>
  )
}

const emptyTopic = (): CustomTopic => ({ id: '', name: '', description: '', parent: '', prerequisites: [], language: '', weeklyMinutes: 120, priority: 1, state: 'active' })

function TopicsSection() {
  const { topics, actions } = useApp()
  const [editing, setEditing] = useState<CustomTopic | null>(null)
  const [error, setError] = useState<string | null>(null)
  const allNames = [...CATALOG_TOPICS, ...topics.map((t) => t.name)]
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    const name = editing.name.trim()
    if (!name) return setError('Give the topic a name.')
    if ((CATALOG_TOPICS as readonly string[]).includes(name)) return setError(`"${name}" is already a seeded topic.`)
    if (topics.some((t) => t.name.toLowerCase() === name.toLowerCase() && t.id !== editing.id)) return setError('You already have a topic with that name.')
    const ok = await actions.saveTopic({ ...editing, id: editing.id || 'topic-' + opId('t').slice(-10), name })
    if (ok) setEditing(null)
  }
  return (
    <Section title="Your topics" id="topics">
      <p className="mb-3 text-sm text-ink-2">Personal topics for anything the workbook does not cover. They have no content until you attach a real resource.</p>
      {topics.length > 0 && (
        <ul className="mb-3 rows">
          {topics.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p className={cx('font-medium', t.state === 'archived' && 'text-ink-3 line-through')}>{t.name}</p>
                <p className="hint">
                  {t.state ?? 'active'} · priority {['normal', 'medium', 'high'][t.priority ?? 0] ?? t.priority}
                  {t.weeklyMinutes ? ` · ${formatMinutes(t.weeklyMinutes)}/week goal` : ''}
                  {t.targetDate ? ` · target ${formatDate(t.targetDate)}` : ''}
                  {t.prerequisites?.length ? ` · needs ${t.prerequisites.join(', ')}` : ''}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(t)}>
                <Pencil size={13} aria-hidden /> Edit
              </button>
              {t.state === 'paused' ? (
                <button className="btn btn-ghost btn-sm" onClick={() => actions.saveTopic({ ...t, state: 'active' })}>
                  <Play size={13} aria-hidden /> Resume
                </button>
              ) : t.state !== 'archived' ? (
                <button className="btn btn-ghost btn-sm" onClick={() => actions.saveTopic({ ...t, state: 'paused' })}>
                  <Pause size={13} aria-hidden /> Pause
                </button>
              ) : null}
              {t.state !== 'archived' ? (
                <button className="btn btn-ghost btn-sm" onClick={() => actions.saveTopic({ ...t, state: 'archived' })}>
                  <Archive size={13} aria-hidden /> Archive
                </button>
              ) : (
                <button className="btn btn-ghost btn-sm btn-danger" onClick={() => actions.deleteTopic(t.id)}>
                  <Trash2 size={13} aria-hidden /> Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <form onSubmit={submit} className="slab grid gap-x-8 gap-y-6 sm:grid-cols-2" noValidate>
          <Field label="Name" htmlFor="tp-name" error={error}>
            <input id="tp-name" className="field" value={editing.name} onChange={(e) => (setError(null), setEditing({ ...editing, name: e.target.value }))} />
          </Field>
          <Field label="Parent topic (optional)" htmlFor="tp-parent">
            <select id="tp-parent" className="field" value={editing.parent ?? ''} onChange={(e) => setEditing({ ...editing, parent: e.target.value })}>
              <option value="">None</option>
              {allNames.filter((n) => n !== editing.name).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description" htmlFor="tp-desc">
              <textarea id="tp-desc" className="field" rows={2} value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </Field>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="label">Prerequisites</legend>
            <div className="flex flex-wrap gap-1.5">
              {allNames.filter((n) => n !== editing.name).map((n) => (
                <button key={n} type="button" className="chip" aria-pressed={editing.prerequisites?.includes(n)} onClick={() => setEditing({ ...editing, prerequisites: editing.prerequisites?.includes(n) ? editing.prerequisites.filter((x) => x !== n) : [...(editing.prerequisites ?? []), n] })}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="Preferred language" htmlFor="tp-lang">
            <input id="tp-lang" className="field" value={editing.language ?? ''} onChange={(e) => setEditing({ ...editing, language: e.target.value })} />
          </Field>
          <Field label="Target date" htmlFor="tp-target">
            <input id="tp-target" type="date" className="field" value={editing.targetDate ?? ''} onChange={(e) => setEditing({ ...editing, targetDate: e.target.value || undefined })} />
          </Field>
          <Field label="Weekly time goal (minutes)" htmlFor="tp-week">
            <input id="tp-week" type="number" min={0} max={6000} step={15} className="field tabular-nums" value={editing.weeklyMinutes ?? 0} onChange={(e) => setEditing({ ...editing, weeklyMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Priority" htmlFor="tp-prio">
            <select id="tp-prio" className="field" value={editing.priority ?? 1} onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) })}>
              <option value={2}>High</option>
              <option value={1}>Medium</option>
              <option value={0}>Normal</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn" onClick={() => (setEditing(null), setError(null))}>
              Cancel
            </button>
            <button className="btn btn-primary">{editing.id ? 'Save topic' : 'Add topic'}</button>
          </div>
        </form>
      ) : (
        <button className="btn" onClick={() => setEditing(emptyTopic())}>
          <Plus size={14} aria-hidden /> Add a topic
        </button>
      )}
    </Section>
  )
}

const FORMATS: CustomResource['format'][] = ['video', 'reading', 'exercise', 'course', 'offline']

function ResourcesSection() {
  const { resources, topics, actions } = useApp()
  const [params] = useSearchParams()
  const pre = params.get('addResource')
  const blank = (topic = ''): CustomResource => ({ id: '', title: '', topic, url: '', offline: false, format: 'reading', boundary: '', minutes: 30, outcome: '' })
  const [editing, setEditing] = useState<CustomResource | null>(pre ? blank(pre) : null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const topicNames = [...CATALOG_TOPICS, ...topics.filter((t) => t.state !== 'archived').map((t) => t.name), ...(pre && !topics.some((t) => t.name === pre) && !(CATALOG_TOPICS as readonly string[]).includes(pre) ? [pre] : [])]
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    const errs: Record<string, string> = {}
    const offline = editing.format === 'offline'
    if (!editing.title.trim()) errs.title = 'Add a title.'
    if (!editing.topic) errs.topic = 'Choose a topic.'
    if (!offline && !/^https:\/\/\S+\.\S+/.test(editing.url ?? '')) errs.url = 'Use a full https:// link, or choose "Offline exercise".'
    if (!editing.boundary.trim()) errs.boundary = 'Say exactly where to start and stop, e.g. "Chapter 3, sections 3.1–3.4" or "12:15 to 30:00".'
    if (!(editing.minutes >= 5 && editing.minutes <= 600)) errs.minutes = 'Between 5 and 600 minutes.'
    if (!editing.outcome.trim()) errs.outcome = 'Describe what you will be able to do afterwards.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    // A typed-in topic that is neither seeded nor saved becomes a personal topic.
    if (!(CATALOG_TOPICS as readonly string[]).includes(editing.topic) && !topics.some((t) => t.name === editing.topic)) {
      await actions.saveTopic({ id: 'topic-' + editing.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: editing.topic, state: 'active', priority: 1 })
    }
    const ok = await actions.saveResource({ ...editing, id: editing.id || 'r-' + opId('r').slice(-12), offline, url: offline ? undefined : editing.url, title: editing.title.trim(), boundary: editing.boundary.trim(), outcome: editing.outcome.trim() })
    if (ok) setEditing(null)
  }
  return (
    <Section title="Your resources" id="resources">
      <p className="mb-3 text-sm text-ink-2">Every resource needs a real HTTPS link and an exact boundary. Offline exercises without a link are allowed when labelled as such.</p>
      {resources.length > 0 && (
        <ul className="mb-3 rows">
          {resources.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {r.title} {r.offline && <span className="tag">Offline exercise</span>}
                </p>
                <p className="hint">
                  {r.topic} · {r.format} · {r.minutes} min · {r.boundary}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}>
                <Pencil size={13} aria-hidden /> Edit
              </button>
              <button className="btn btn-ghost btn-sm btn-danger" onClick={() => actions.deleteResource(r.id)}>
                <Trash2 size={13} aria-hidden /> Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <form onSubmit={submit} className="slab grid gap-x-8 gap-y-6 sm:grid-cols-2" noValidate aria-label="Resource">
          <Field label="Title" htmlFor="rs-title" error={errors.title}>
            <input id="rs-title" className="field" value={editing.title} aria-invalid={!!errors.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
          </Field>
          <Field label="Topic" htmlFor="rs-topic" error={errors.topic}>
            <select id="rs-topic" className="field" value={editing.topic} aria-invalid={!!errors.topic} onChange={(e) => setEditing({ ...editing, topic: e.target.value })}>
              <option value="">Choose…</option>
              {topicNames.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
          <Field label="Format" htmlFor="rs-format">
            <select id="rs-format" className="field" value={editing.format} onChange={(e) => setEditing({ ...editing, format: e.target.value as CustomResource['format'] })}>
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f === 'offline' ? 'Offline exercise (no link)' : f[0].toUpperCase() + f.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="HTTPS link" htmlFor="rs-url" error={errors.url} hint={editing.format === 'offline' ? 'Not needed for an offline exercise.' : undefined}>
            <input id="rs-url" className="field" type="url" inputMode="url" disabled={editing.format === 'offline'} aria-invalid={!!errors.url} value={editing.format === 'offline' ? '' : (editing.url ?? '')} onChange={(e) => setEditing({ ...editing, url: e.target.value })} placeholder="https://" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Exact boundary" htmlFor="rs-boundary" error={errors.boundary} hint='For video use "start to stop", e.g. "12:15 to 30:00". For reading name the chapters or headings.'>
              <input id="rs-boundary" className="field" aria-invalid={!!errors.boundary} value={editing.boundary} onChange={(e) => setEditing({ ...editing, boundary: e.target.value })} />
            </Field>
          </div>
          <Field label="Duration (minutes)" htmlFor="rs-min" error={errors.minutes}>
            <input id="rs-min" type="number" min={5} max={600} step={5} className="field tabular-nums" value={editing.minutes} onChange={(e) => setEditing({ ...editing, minutes: Number(e.target.value) })} />
          </Field>
          <Field label="Practice outcome" htmlFor="rs-out" error={errors.outcome}>
            <input id="rs-out" className="field" aria-invalid={!!errors.outcome} value={editing.outcome} onChange={(e) => setEditing({ ...editing, outcome: e.target.value })} placeholder="e.g. Write a function that sums three amounts" />
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn" onClick={() => (setEditing(null), setErrors({}))}>
              Cancel
            </button>
            <button className="btn btn-primary">{editing.id ? 'Save resource' : 'Add resource'}</button>
          </div>
        </form>
      ) : (
        <button className="btn" onClick={() => setEditing(blank())}>
          <Plus size={14} aria-hidden /> Add a resource
        </button>
      )}
    </Section>
  )
}

function ClearProgressSection() {
  const { states, journal, attempts, reviews, sessions, frozenDays, plan, actions, today } = useApp()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [restart, setRestart] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const counts = [
    [Object.values(states).filter((x) => x.status === 'done').length, 'completed tasks'],
    [Object.keys(states).length, 'task records (statuses, notes, moves)'],
    [attempts.length, 'attempts'],
    [journal.length, 'journal entries'],
    [reviews.length, 'reviews'],
    [sessions.length, 'logged study sessions'],
    [frozenDays.length, 'frozen history days'],
  ] as const
  const nothing = counts.every(([n]) => n === 0)
  return (
    <Section title="Clear progress" id="clear">
      <p className="max-w-prose text-sm text-ink-2">
        This permanently deletes completions, statuses, notes, attempts, reviews, journal entries, logged time and moved tasks. It keeps your plan, topics, resources, settings and local code drafts. GitHub commits stay in your repository.
      </p>
      <button className="btn btn-danger mt-3" onClick={() => (setOpen(true), setTyped(''), setDone(null))} disabled={nothing}>
        Clear progress…
      </button>
      {nothing && <p className="hint mt-2">Nothing to clear yet.</p>}
      {done && (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm text-ink">
          <Check size={14} aria-hidden /> {done}
        </p>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Clear all progress?"
        footer={
          <>
            <button className="btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={typed.trim().toUpperCase() !== 'CLEAR' || busy}
              onClick={async () => {
                setBusy(true)
                const ok = await actions.clearProgress(restart)
                setBusy(false)
                if (ok) {
                  setOpen(false)
                  setDone(restart ? 'Progress cleared. Your plan restarts today.' : 'Progress cleared. Your plan keeps its original dates.')
                }
              }}
            >
              {busy ? 'Clearing…' : 'Clear progress'}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-2">This will permanently delete:</p>
        <ul className="mt-2 space-y-1 text-sm">
          {counts.map(([n, label]) => (
            <li key={label} className="flex justify-between gap-4 border-b border-rule pb-1">
              <span>{label}</span>
              <span className="mono">{n}</span>
            </li>
          ))}
        </ul>
        <fieldset className="mt-4 space-y-2">
          <legend className="label">After clearing</legend>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="restart" className="mt-1 " checked={!restart} onChange={() => setRestart(false)} />
            <span>
              Keep the plan's dates
              <span className="block text-ink-3">Past days show as missed.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="radio" name="restart" className="mt-1 " checked={restart} onChange={() => setRestart(true)} disabled={!plan || plan.startDate >= today} />
            <span>
              Restart the plan from today
              <span className="block text-ink-3">Day 1 moves to today; nothing counts as missed.</span>
            </span>
          </label>
        </fieldset>
        <div className="mt-4">
          <label className="label" htmlFor="clear-confirm">
            Type CLEAR to confirm
          </label>
          <input id="clear-confirm" className="field mono" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </div>
      </Dialog>
    </Section>
  )
}
