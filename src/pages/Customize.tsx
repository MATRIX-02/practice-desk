import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft, X } from 'lucide-react'
import { useApp, type PlanInput } from '../data/AppData'
import { formatDate, formatMinutes, WEEKDAY_SHORT } from '../domain/dates'
import type { DateKey, Plan } from '../domain/types'
import { AdaptiveOption, CustomPlanForm, DaysPicker, MinutesPicker, TemplatePlanForm } from '../components/PlanBuilder'
import { DiffView, useProposal } from '../components/SchedulePreview'
import { PageHeader } from '../ui/ui'

export default function CustomizePage() {
  const app = useApp()
  const { plan, actions, today } = app
  const navigate = useNavigate()
  const [adaptive, setAdaptive] = useState(!!plan?.adaptive)
  const [minutes, setMinutes] = useState(plan?.dailyMinutes ?? 150)
  const [days, setDays] = useState<number[]>(plan?.studyDays ?? [1, 2, 3, 4, 5, 6])
  const [paused, setPaused] = useState<DateKey[]>(plan?.pausedDates ?? [])
  const [pauseFrom, setPauseFrom] = useState(today)
  const [pauseTo, setPauseTo] = useState(today)
  const [change, setChange] = useState<Partial<Plan> | null>(null)
  const [switchTo, setSwitchTo] = useState<'template' | 'custom' | null>(null)
  const [busy, setBusy] = useState(false)
  const diff = useProposal(change ? { plan: change } : null)
  if (!plan) return null

  const dirty = adaptive !== !!plan.adaptive || minutes !== plan.dailyMinutes || days.join() !== plan.studyDays.join() || paused.join() !== plan.pausedDates.join()
  const addPause = () => {
    if (pauseTo < pauseFrom || pauseFrom < today) return
    const out = new Set(paused)
    for (let d = pauseFrom; d <= pauseTo; d = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)) out.add(d)
    setPaused([...out].sort())
  }

  async function createPlan(input: PlanInput, newTopics: string[] = []) {
    setBusy(true)
    for (const name of newTopics) await actions.saveTopic({ id: 'topic-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, state: 'active', priority: 1 })
    const ok = await actions.createPlan(input)
    setBusy(false)
    if (ok) navigate('/')
  }

  return (
    <div className="max-w-4xl">
      <Link to="/settings" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={14} aria-hidden /> Settings
      </Link>
      <div className="mt-3">
        <PageHeader title="Customize plan" sub={`${plan.name} · started ${formatDate(plan.startDate)}. Changes apply from today forward; finished work, past dates, notes and attempts stay as they are.`} />
      </div>

      <section className="mt-6 space-y-5" aria-labelledby="avail-h">
        <h2 id="avail-h" className="text-base font-semibold">
          Weekly availability
        </h2>
        <AdaptiveOption value={adaptive} onChange={setAdaptive} />
        <MinutesPicker value={minutes} onChange={setMinutes} idPrefix="cz" />
        <DaysPicker value={days} onChange={setDays} idPrefix="cz" />
        <div>
          <p className="label">Pause future dates</p>
          <div className="flex flex-wrap items-end gap-2">
            <input aria-label="Pause from" type="date" className="field w-auto" min={today} value={pauseFrom} onChange={(e) => setPauseFrom(e.target.value)} />
            <span className="pb-2 text-ink-3">to</span>
            <input aria-label="Pause to" type="date" className="field w-auto" min={pauseFrom} value={pauseTo} onChange={(e) => setPauseTo(e.target.value)} />
            <button className="btn" onClick={addPause} disabled={pauseTo < pauseFrom || pauseFrom < today}>
              Add pause
            </button>
          </div>
          {paused.filter((d) => d >= today).length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {paused
                .filter((d) => d >= today)
                .map((d) => (
                  <li key={d} className="chip">
                    {formatDate(d, 'weekday')}
                    <button aria-label={`Remove pause on ${formatDate(d, 'weekday')}`} onClick={() => setPaused((p) => p.filter((x) => x !== d))}>
                      <X size={12} />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={!dirty || days.length === 0} onClick={() => setChange({ adaptive, dailyMinutes: minutes, studyDays: days, pausedDates: paused })}>
            Preview changes
          </button>
          {dirty && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                setAdaptive(!!plan.adaptive)
                setMinutes(plan.dailyMinutes)
                setDays(plan.studyDays)
                setPaused(plan.pausedDates)
                setChange(null)
              }}
            >
              Reset
            </button>
          )}
          <span className="text-sm text-ink-3 tabular-nums">
            Now: {formatMinutes(plan.dailyMinutes)} · {plan.studyDays.map((d) => WEEKDAY_SHORT[d]).join(' ')}
          </span>
        </div>
        {change && diff && (
          <div className="rounded-md border border-rule bg-raised p-4">
            <h3 className="mb-3 text-sm font-semibold">{change.adaptive ? 'Adaptive schedule' : 'Fixed schedule'} · {formatMinutes(change.dailyMinutes ?? plan.dailyMinutes)} a day</h3>
            <DiffView diff={diff} />
            <div className="mt-4 flex justify-end gap-2 border-t border-rule pt-3">
              <button className="btn" onClick={() => setChange(null)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  const ok = await actions.updatePlan(change, 'Changed availability')
                  if (ok) setChange(null)
                }}
              >
                Apply changes
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="mt-10 border-t border-rule pt-6" aria-labelledby="mode-h">
        <h2 id="mode-h" className="text-base font-semibold">
          Switch plan type
        </h2>
        <p className="mt-1 text-sm text-ink-2">Creates a new plan and makes it active. Completed tasks, attempts, notes and history carry over; the old plan stays available in Settings.</p>
        <div className="mt-3 flex gap-2">
          <button className="btn" aria-pressed={switchTo === 'template'} onClick={() => setSwitchTo('template')}>
            40-week plan
          </button>
          <button className="btn" aria-pressed={switchTo === 'custom'} onClick={() => setSwitchTo('custom')}>
            Build my own
          </button>
        </div>
        {switchTo && (
          <div className="mt-4 rounded-md border border-rule bg-raised p-5">
            {switchTo === 'template' ? <TemplatePlanForm busy={busy} onSubmit={(p) => createPlan(p)} submitLabel="Create and switch" /> : <CustomPlanForm busy={busy} onSubmit={(p, t) => createPlan(p, t)} />}
          </div>
        )}
      </section>
    </div>
  )
}
