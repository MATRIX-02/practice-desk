import { useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { PlanWizard, useWizard } from '../components/PlanWizard'
import { useApp } from '../data/AppData'
import { useAuth } from '../data/auth'
import { formatDate, formatMinutes, mondayOf } from '../domain/dates'
import { requiredOn } from '../domain/schedule'
import { Embers } from '../art/Embers'
import { PauseArt, Scene } from '../art/Scene'
import { Wordmark } from '../layout/Wordmark'
import { Toasts } from '../ui/ui'
import { SessionLoading } from './System'

export default function OnboardingPage() {
  const app = useApp()
  if (!app.ready) return <SessionLoading label="Preparing your desk…" />
  if (app.profile?.onboarded && app.plan) return <Navigate to="/" replace />
  return <Setup />
}

/** Six questions, asked before the gate. It lights up when the plan is ready. */
function Setup() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const w = useWizard({ steps: ['focus', 'level', 'time', 'days', 'start', 'plan'] })
  const { schedule } = w.plan
  const tower = useMemo(() => {
    const dates = schedule ? [...schedule.byDate.keys()].filter((d) => requiredOn(schedule, d).length > 0) : []
    return { days: dates.length, floors: new Set(dates.map(mondayOf)).size }
  }, [schedule])
  const ready = w.step === 'plan' && !w.blocked

  async function done() {
    setBusy(true)
    const ok = await w.save()
    setBusy(false)
    if (ok) navigate('/', { replace: true })
  }
  return (
    <main className="setup" data-ready={ready || undefined}>
      <Scene place="setup" />
      <Embers count={ready ? 46 : 20} />
      <div className="page-body setup-body">
        <div className="min-w-0">
          <div className="setup-bar">
            <Wordmark />
            <button className="btn btn-ghost" onClick={() => logout()}><LogOut size={16} aria-hidden /> Sign out</button>
          </div>
          <PlanWizard w={w} busy={busy} onDone={() => void done()} doneLabel="Start day one" titleClass="display wizard-title" />
        </div>
        <div className="setup-side">
          <PauseArt className="scene-pause" />
          <div className="hud">
            <div className="setup-count">
              <span className="display">{tower.floors}</span>
              <span className="leading-tight">
                <span className="heading block">floor{tower.floors === 1 ? '' : 's'} to climb</span>
                <span className="block text-sm font-medium text-ink-2">{schedule && w.plan.finish ? `${tower.days} study days of ${formatMinutes(w.minutes)}, done by ${formatDate(w.plan.finish)}` : 'Your answers build the tower'}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
      <Toasts />
    </main>
  )
}
