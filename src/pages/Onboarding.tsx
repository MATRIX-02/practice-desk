import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { BookOpenCheck, Check, LogOut, Shapes } from 'lucide-react'
import { useAuth } from '../data/auth'
import { useApp, type PlanInput } from '../data/AppData'
import { CustomPlanForm, TemplatePlanForm } from '../components/PlanBuilder'
import { Wordmark } from '../layout/Wordmark'
import { SessionLoading } from './System'
import { Toasts, cx } from '../ui/ui'

export default function OnboardingPage() {
  const app = useApp()
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const [path, setPath] = useState<'template' | 'custom' | null>(null)
  const [busy, setBusy] = useState(false)
  if (!app.ready) return <SessionLoading label="Preparing your desk…" />
  if (app.profile?.onboarded && app.plan) return <Navigate to="/" replace />

  async function create(input: PlanInput, newTopics: string[] = []) {
    setBusy(true)
    for (const name of newTopics) {
      await app.actions.saveTopic({ id: 'topic-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, state: 'active', priority: 1 })
    }
    const ok = await app.actions.createPlan(input)
    setBusy(false)
    if (ok) navigate('/', { replace: true })
  }

  return (
    <main className="min-h-dvh bg-paper">
      <header className="flex items-center justify-between border-b border-rule px-4 py-3 sm:px-8">
        <Wordmark />
        <button className="btn btn-ghost btn-sm" onClick={() => logout()}>
          <LogOut size={14} aria-hidden /> Sign out
        </button>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="display text-[2.5rem] sm:text-[3rem]">Welcome{user?.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}. How do you want to study?</h1>
        <p className="mt-1 text-ink-2">You can switch later from Settings. Completed work and attempts are kept whichever plan you use.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Plan type">
          <PathCard
            selected={path === 'template'}
            onSelect={() => setPath('template')}
            icon={<BookOpenCheck size={18} aria-hidden />}
            title="Use the 40-week plan"
            body="The real curriculum in its original order: 240 study days, three blocks each, Java to Spring Boot to the AI assistant."
          />
          <PathCard selected={path === 'custom'} onSelect={() => setPath('custom')} icon={<Shapes size={18} aria-hidden />} title="Build my own plan" body="Pick topics, levels, resources and daily minutes. You will see the first week and any gaps before you confirm." />
        </div>
        {path && (
          <section className="mt-8 rounded-md border border-rule bg-raised p-5 sm:p-6" aria-label={path === 'template' ? '40-week plan settings' : 'Custom plan settings'}>
            {path === 'template' ? <TemplatePlanForm busy={busy} onSubmit={(p) => create(p)} /> : <CustomPlanForm busy={busy} onSubmit={(p, t) => create(p, t)} />}
          </section>
        )}
      </div>
      <Toasts />
    </main>
  )
}

function PathCard({ selected, onSelect, icon, title, body }: { selected: boolean; onSelect: () => void; icon: React.ReactNode; title: string; body: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx(
        'flex flex-col items-start gap-2 rounded-md border p-4 text-left transition-[border-color,box-shadow,background-color] duration-150',
        selected ? 'border-ink bg-raised shadow-[var(--lift-1)]' : 'border-rule-strong bg-raised hover:border-edge',
      )}
    >
      <span className="flex w-full items-center justify-between"><span className={cx('grid size-8 place-items-center rounded-sm', selected ? 'bg-ink text-on-ink' : 'bg-track text-ink-2')}>{icon}</span>{selected ? <Check size={16} strokeWidth={2.5} aria-hidden className="text-ink" /> : <span aria-hidden className="size-4" />}</span>
      <span className="font-semibold">{title}</span>
      <span className="text-sm text-ink-2">{body}</span>
    </button>
  )
}
