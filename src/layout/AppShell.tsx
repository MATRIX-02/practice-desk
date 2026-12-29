import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Castle, FlaskConical, LogOut, Moon, RotateCcw, ScrollText, Search, Settings, Sun, SunMoon, Swords, Target, UserRound } from 'lucide-react'
import { useAuth } from '../data/auth'
import { useApp } from '../data/AppData'
import { applyTheme, getThemePref, type ThemePref } from '../theme'
import { SyncIndicator, Toasts, cx } from '../ui/ui'
import { useSelection } from '../ui/motion'
import { Portrait } from '../hunter/Hunter'
import { Flame } from '../hunter/Flame'
import { usePlayer } from '../hunter/usePlayer'
import { Feats } from '../components/Feats'
import { QuickFind } from './QuickFind'
import { Wordmark } from './Wordmark'
import { useReminders } from '../pwa/useReminders'

const NAV = [
  { to: '/', label: 'Quests', also: 'Today’s tasks', icon: Swords, end: true },
  { to: '/roadmap', label: 'Tower', also: 'Roadmap, weeks, calendar and project', icon: Castle },
  { to: '/practice', label: 'Training', also: 'Practice and the exercise library', icon: Target },
  { to: '/reviews', label: 'Rematches', also: 'Reviews and retries', icon: RotateCcw },
  { to: '/reports', label: 'Status', also: 'Reports, stats and rank', icon: UserRound },
  { to: '/journal', label: 'Log', also: 'Daily journal', icon: ScrollText },
] as const

function useDueCount() {
  const { reviews, today } = useApp()
  return reviews.filter((r) => r.state === 'open' && r.dueDate <= today).length
}

function DemoBanner() {
  const { demo } = useAuth()
  if (!demo) return null
  return (
    <p role="note" className="demo-note">
      <FlaskConical size={13} aria-hidden /> Demo mode. Data stays in this browser.
    </p>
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
          <o.icon size={16} aria-hidden />
        </button>
      ))}
    </div>
  )
}

function MainNav() {
  const { pathname } = useLocation()
  const nav = useSelection<HTMLElement>(pathname)
  const due = useDueCount()
  return (
    <nav ref={nav} aria-label="Main" className="bar-nav sliding-nav">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={'end' in n} viewTransition>
          <n.icon size={22} strokeWidth={2} aria-hidden />
          {n.label}
          {n.to === '/reviews' && due > 0 && (
            <span className="gold-chip" aria-label={`${due} reviews due`}>
              {due}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** Days on fire, always in sight. */
function StreakChip() {
  const { days, aura, streak } = usePlayer()
  return (
    <Link to="/" title={`${days}-day streak · ${aura.name}`} aria-label={`${days}-day streak${streak?.pendingToday ? ', today still open' : ''}`} className="streak-chip">
      <Flame aura={aura.id} size={25} />
      <span>{days}</span>
    </Link>
  )
}

function PlayerMenu() {
  const { user, logout } = useAuth()
  const { plan } = useApp()
  const me = usePlayer()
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
  const item = 'flex h-11 w-full items-center gap-3 rounded-sm px-3 font-semibold hover:bg-hover'
  return (
    <div className="relative" ref={ref}>
      <button className="relative grid size-12 place-items-center" aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" onClick={() => setOpen((o) => !o)}>
        <span className="relative">
          <Portrait stage={me.stage.id} size={40} />
        </span>
      </button>
      {open && (
        <div role="menu" className="menu">
          <div className="border-b border-rule px-2 pt-1 pb-3">
            <p className="truncate font-bold">{user?.displayName || 'Learner'}</p>
            <p className="truncate text-sm text-ink-3">{user?.email}</p>
            <p className="mt-1 truncate text-sm text-ink-2">Rank {me.rank.id} · Level {me.level}{plan ? ` · ${plan.name}` : ''}</p>
          </div>
          <Link to="/journal" role="menuitem" className={cx(item, 'mt-1 lg:hidden')}><ScrollText size={18} aria-hidden /> Log</Link>
          <button role="menuitem" className={item} onClick={() => navigate('/settings')}>
            <Settings size={18} aria-hidden /> Settings
          </button>
          <button
            role="menuitem"
            className={item}
            onClick={async () => {
              await logout()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={18} aria-hidden /> Sign out
          </button>
          <div className="mt-1 flex items-center justify-between border-t border-rule px-3 pt-2">
            <span className="text-sm text-ink-2">Theme</span>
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
    <nav aria-label="Main" className="dock">
      {NAV.filter(n => n.to !== '/journal').map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={'end' in n}
          viewTransition
        >
          <>
              <n.icon size={22} strokeWidth={2.2} aria-hidden />
              {n.label}
              {n.to === '/reviews' && due > 0 && (
                <span className="gold-chip absolute top-1 left-[calc(50%+7px)] px-1 py-0" aria-label={`${due} due`}>
                  {due}
                </span>
              )}
          </>
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell() {
  useReminders()
  const { demo } = useAuth()
  const [finding, setFinding] = useState(false)
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        setFinding(true)
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])
  // Over a page's painting the bar is clear; once the page has moved under it, it is solid.
  const top = useRef<HTMLSpanElement>(null)
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setMoved(!e.isIntersecting))
    if (top.current) watch.observe(top.current)
    return () => watch.disconnect()
  }, [])
  const solid = moved
  const loc = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  // Move focus to the page on navigation for keyboard and screen-reader users.
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  return (
    <div className="ground" data-demo={demo || undefined}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-raised focus:px-3 focus:py-2 focus:shadow-[var(--lift-1)]">
        Skip to content
      </a>
      <DemoBanner />
      <span ref={top} aria-hidden className="h-px -mb-px" />
      <div className="bar" data-solid={solid || undefined}>
        <div className="bar-in">
          <Link to="/" aria-label="Practice Desk, home" className="rounded-sm" viewTransition><Wordmark /></Link>
          <MainNav />
          <div className="bar-end">
            <SyncIndicator compact />
            <button className="btn btn-icon btn-ghost" aria-label="Quick find" aria-keyshortcuts="Control+k Meta+k" title={`Quick find (${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K)`} onClick={() => setFinding(true)}><Search size={19} aria-hidden /></button>
            <StreakChip />
            <PlayerMenu />
          </div>
        </div>
      </div>
      <main id="main" ref={mainRef} tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <MobileBar />
      <Toasts />
      <Feats />
      {finding && <QuickFind pages={NAV} close={() => setFinding(false)} />}
    </div>
  )
}
