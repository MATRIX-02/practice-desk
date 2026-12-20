import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { BarChart3, CalendarCheck2, FlaskConical, LogOut, Map, Moon, RotateCcw, Settings, Sun, SunMoon, Target } from 'lucide-react'
import { useAuth } from '../data/auth'
import { useApp } from '../data/AppData'
import { applyTheme, getThemePref, type ThemePref } from '../theme'
import { SyncIndicator, Toasts, cx } from '../ui/ui'
import { Wordmark } from './Wordmark'
import { useReminders } from '../pwa/useReminders'

const NAV = [
  { to: '/', label: 'Today', icon: CalendarCheck2, end: true },
  { to: '/roadmap', label: 'Roadmap', icon: Map },
  { to: '/practice', label: 'Practice', icon: Target },
  { to: '/reviews', label: 'Reviews', icon: RotateCcw },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
] as const

function useDueCount() {
  const { reviews, today } = useApp()
  return reviews.filter((r) => r.state === 'open' && r.dueDate <= today).length
}

function initials(name: string | null | undefined, email: string | null | undefined) {
  const src = (name || email || '?').trim()
  const parts = src.split(/[\s@._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function DemoBanner() {
  const { demo } = useAuth()
  if (!demo) return null
  return (
    <div role="note" className="flex items-center justify-center gap-2 border-b border-rule bg-paper px-4 py-2 text-center text-xs text-ink-2">
      <span className="gold-chip">
        <FlaskConical size={11} aria-hidden /> Demo mode
      </span>
      Development only. Data stays in this browser and is not connected to Firebase.
    </div>
  )
}

function ThemeSwitch() {
  const [pref, setPref] = useState<ThemePref>(getThemePref)
  const opts: { v: ThemePref; icon: typeof Sun; label: string }[] = [
    { v: 'light', icon: Sun, label: 'Light' },
    { v: 'dark', icon: Moon, label: 'Dark' },
    { v: 'system', icon: SunMoon, label: 'System' },
  ]
  return (
    <div className="segmented" role="group" aria-label="Theme">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          className="tab tab-icon"
          aria-pressed={pref === o.v}
          aria-label={o.label}
          title={o.label}
          onClick={() => {
            setPref(o.v)
            applyTheme(o.v)
          }}
        >
          <o.icon size={14} aria-hidden />
        </button>
      ))}
    </div>
  )
}

function Sidebar() {
  const { user, logout } = useAuth()
  const { plan } = useApp()
  const due = useDueCount()
  const navigate = useNavigate()
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-rule bg-paper lg:flex">
      <div className="px-4 pt-4 pb-5">
        <Wordmark />
        {plan && <p className="mt-2 truncate pl-[34px] font-mono text-[0.6875rem] text-ink-3">{plan.name}</p>}
      </div>
      <nav aria-label="Main" className="flex flex-col gap-0.5 px-3">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={'end' in n}
            className={({ isActive }) =>
              cx('group flex h-8 items-center gap-2.5 rounded-sm px-2 text-[13.5px] transition-colors', isActive ? 'bg-raised font-semibold text-ink shadow-[var(--cap-lift)]' : 'font-normal text-ink-2 hover:bg-hover hover:text-ink')
            }
          >
            {({ isActive }) => (
              <>
                <n.icon size={16} strokeWidth={1.75} aria-hidden className={isActive ? 'text-ink' : 'text-ink-3 group-hover:text-ink-2'} />
                <span className="flex-1">{n.label}</span>
                {n.to === '/reviews' && due > 0 && (
                  <span className="gold-chip" aria-label={`${due} reviews due`}>
                    {due}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-rule px-3 pt-2 pb-3">
        <NavLink
          to="/settings"
          className={({ isActive }) => cx('group flex h-8 items-center gap-2.5 rounded-sm px-2 text-[13.5px] transition-colors', isActive ? 'bg-raised font-semibold text-ink shadow-[var(--cap-lift)]' : 'text-ink-2 hover:bg-hover hover:text-ink')}
        >
          {({ isActive }) => (
            <>
              <Settings size={16} strokeWidth={1.75} aria-hidden className={isActive ? 'text-ink' : 'text-ink-3 group-hover:text-ink-2'} />
              Settings
            </>
          )}
        </NavLink>
        <div className="mt-2 flex items-center gap-2.5 rounded-md px-2 py-1.5">
          <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink font-mono text-[11px] font-semibold text-on-ink">
            {initials(user?.displayName, user?.email)}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-ink">{user?.displayName || 'Learner'}</p>
            <p className="truncate text-[11.5px] text-ink-3">{user?.email}</p>
          </div>
          <button
            className="btn btn-ghost btn-sm btn-icon shrink-0"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-rule px-2 pt-2.5">
          <SyncIndicator short />
          <ThemeSwitch />
        </div>
      </div>
    </aside>
  )
}

function AvatarMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <button
        className="grid size-11 place-items-center rounded-full"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="grid size-8 place-items-center rounded-full bg-ink font-mono text-[0.6875rem] font-semibold text-on-ink">{initials(user?.displayName, user?.email)}</span>
      </button>
      {open && (
        <div role="menu" className="absolute top-12 right-0 z-40 w-64 origin-top-right rounded-md border border-rule-strong bg-raised p-2 shadow-[var(--lift-2)] animate-rise">
          <div className="border-b border-rule px-2 pt-1 pb-2">
            <p className="truncate text-sm font-medium">{user?.displayName || 'Learner'}</p>
            <p className="truncate text-xs text-ink-3">{user?.email}</p>
          </div>
          <button role="menuitem" className="mt-1 flex h-11 w-full items-center gap-2 rounded-sm px-2 text-sm hover:bg-hover" onClick={() => navigate('/settings')}>
            <Settings size={16} aria-hidden /> Settings
          </button>
          <button
            role="menuitem"
            className="flex h-11 w-full items-center gap-2 rounded-sm px-2 text-sm hover:bg-hover"
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={16} aria-hidden /> Sign out
          </button>
          <div className="mt-1 flex items-center justify-between border-t border-rule px-2 pt-2">
            <span className="text-xs text-ink-3">Theme</span>
            <ThemeSwitch />
          </div>
        </div>
      )}
    </div>
  )
}

function MobileBar() {
  const due = useDueCount()
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-rule bg-paper/[0.92] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={'end' in n}
          className={({ isActive }) => cx('relative flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]', isActive ? 'font-semibold text-ink' : 'text-ink-3')}
        >
          {({ isActive }) => (
            <>
              <span className={cx('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-raised shadow-[var(--cap-lift)]')}>
                <n.icon size={19} strokeWidth={isActive ? 2 : 1.75} aria-hidden />
              </span>
              {n.label}
              {n.to === '/reviews' && due > 0 && (
                <span className="gold-chip absolute top-1.5 left-[calc(50%+8px)] px-1 py-0" aria-label={`${due} due`}>
                  {due}
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell() {
  useReminders()
  const loc = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  // Move focus to the page on navigation for keyboard and screen-reader users.
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  return (
    <div className="min-h-dvh bg-paper">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-raised focus:px-3 focus:py-2 focus:shadow-[var(--lift-1)]">
        Skip to content
      </a>
      <div className="flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <DemoBanner />
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-rule bg-paper/[0.92] px-4 backdrop-blur-md lg:hidden">
            <Wordmark />
            <div className="flex items-center gap-1">
              <SyncIndicator compact />
              <AvatarMenu />
            </div>
          </header>
          <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-[1200px] px-4 pt-5 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-12">
            <Outlet />
          </main>
        </div>
      </div>
      <MobileBar />
      <Toasts />
    </div>
  )
}
