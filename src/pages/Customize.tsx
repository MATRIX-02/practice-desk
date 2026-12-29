import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowLeft, Shapes, X } from 'lucide-react'
import { useApp } from '../data/AppData'
import { formatDate, formatMinutes, WEEKDAY_SHORT } from '../domain/dates'
import type { DateKey, Plan } from '../domain/types'
import { AdaptiveOption, DaysPicker, MinutesPicker } from '../components/PlanBuilder'
import { PlanWizard, useWizard } from '../components/PlanWizard'
import { DiffView, useProposal } from '../components/SchedulePreview'
import { PageHead } from '../ui/PageHead'
import { Dialog } from '../ui/ui'

export default function CustomizePage() {
  const app = useApp()
  const { plan, actions, today } = app
  const [adaptive, setAdaptive] = useState(!!plan?.adaptive)
  const [minutes, setMinutes] = useState(plan?.dailyMinutes ?? 150)
  const [days, setDays] = useState<number[]>(plan?.studyDays ?? [1, 2, 3, 4, 5, 6])
  const [paused, setPaused] = useState<DateKey[]>(plan?.pausedDates ?? [])
  const [pauseFrom, setPauseFrom] = useState(today)
  const [pauseTo, setPauseTo] = useState(today)
  const [change, setChange] = useState<Partial<Plan> | null>(null)
  const [refocus, setRefocus] = useState(false)
  const diff = useProposal(change ? { plan: change } : null)
  if (!plan) return null

  const dirty = adaptive !== !!plan.adaptive || minutes !== plan.dailyMinutes || days.join() !== plan.studyDays.join() || paused.join() !== plan.pausedDates.join()
  const addPause = () => {
    if (pauseTo < pauseFrom || pauseFrom < today) return
    const out = new Set(paused)
    for (let d = pauseFrom; d <= pauseTo; d = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)) out.add(d)
    setPaused([...out].sort())
  }

  return (
    <div className="page">
      <PageHead place="settings" compact title="Customize plan" sub={`${plan.name}. Changes apply from today on. Everything already done stays as it is.`}>
        <Link to="/settings" className="btn"><ArrowLeft size={16} aria-hidden /> Settings</Link>
      </PageHead>
      <div className="page-body space-y-4">

      <section className="panel space-y-6" aria-labelledby="avail-h">
        <h2 id="avail-h" className="heading">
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
          <div className="slab">
            <h3 className="mb-3 text-[1.1rem] font-bold">{change.adaptive ? 'Adaptive schedule' : 'Fixed schedule'} · {formatMinutes(change.dailyMinutes ?? plan.dailyMinutes)} a day</h3>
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

      <section className="panel" aria-labelledby="refocus-h">
        <h2 id="refocus-h" className="heading">Study something else</h2>
        <p className="mt-1 max-w-prose text-ink-2">Answer the setup questions again. Finished tasks, attempts and notes carry over, and this plan stays in Settings.</p>
        <button className="btn mt-4" onClick={() => setRefocus(true)}>
          <Shapes size={16} aria-hidden /> Change what I study
        </button>
      </section>
      </div>
      {refocus && <Refocus onClose={() => setRefocus(false)} />}
    </div>
  )
}

/** The setup questions again, minus the character. */
function Refocus({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const w = useWizard({ steps: ['focus', 'level', 'time', 'days', 'start', 'plan'] })
  return (
    <Dialog open wide title="Study something else" onClose={onClose}>
      <PlanWizard
        w={w}
        busy={busy}
        doneLabel="Switch to this plan"
        onDone={async () => {
          setBusy(true)
          const ok = await w.save()
          setBusy(false)
          if (ok) navigate('/')
        }}
      />
    </Dialog>
  )
}
