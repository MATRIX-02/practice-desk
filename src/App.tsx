import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './data/auth'
import { AppDataProvider, TemplateProvider, useApp, useTemplateState } from './data/AppData'
import { firebaseReady, demoMode } from './data/env'
import { GitProvider } from './code/Connection'
import { AppShell } from './layout/AppShell'
import { LoginPage, RegisterPage, ResetPage } from './pages/Auth'
import { TodayPage } from './pages/Today'
import { ImportErrorPage, SetupErrorPage, SessionLoading, NotFoundPage } from './pages/System'
import { Skeleton } from './ui/ui'

const WorkspacePage = lazy(() => import('./code/Workspace'))
const JournalPage = lazy(() => import('./pages/Journal'))
const RoadmapPage = lazy(() => import('./pages/Roadmap'))
const PracticePage = lazy(() => import('./pages/Practice'))
const PracticeSessionPage = lazy(() => import('./pages/PracticeSession'))
const ReviewsPage = lazy(() => import('./pages/Reviews'))
const ReportsPage = lazy(() => import('./pages/Reports'))
const SettingsPage = lazy(() => import('./pages/Settings'))
const CustomizePage = lazy(() => import('./pages/Customize'))
const OnboardingPage = lazy(() => import('./pages/Onboarding'))

function RequireAuth() {
  const { user, loading } = useAuth()
  const tpl = useTemplateState()
  const loc = useLocation()
  if (loading || tpl.status === 'loading') return <SessionLoading label={loading ? 'Checking your session…' : 'Loading the curriculum…'} />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  if (tpl.status === 'error') return <ImportErrorPage message={tpl.message} issues={tpl.issues} />
  return (
    <AppDataProvider template={tpl.template} key={user.uid}>
      <Outlet />
    </AppDataProvider>
  )
}

function RequirePlan({ children }: { children: ReactNode }) {
  const { ready, profile, plan, error } = useApp()
  if (error) return <SessionLoading label="Could not load your data." error={error} />
  if (!ready) return <SessionLoading label="Loading your progress…" />
  if (!profile?.onboarded || !plan) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <SessionLoading label="Checking your session…" />
  if (user) return <Navigate to={(loc.state as { from?: string } | null)?.from ?? '/'} replace />
  return <>{children}</>
}

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-2" aria-busy="true" aria-label="Loading page">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80" />
          <Skeleton className="mt-6 h-40 w-full" />
        </div>
      }
    >
      {children}
    </Suspense>
  )
}

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

const router = createBrowserRouter([
  { path: '/login', element: <PublicOnly><LoginPage /></PublicOnly> },
  { path: '/register', element: <PublicOnly><RegisterPage /></PublicOnly> },
  { path: '/reset', element: <ResetPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/onboarding', element: <Lazy><OnboardingPage /></Lazy> },
      {
        element: (
          <RequirePlan>
            <GitProvider><AppShell /></GitProvider>
          </RequirePlan>
        ),
        children: [
          { index: true, element: <TodayPage /> },
          { path: 'day/:date', element: <TodayPage /> },
          { path: 'roadmap', element: <Lazy><RoadmapPage /></Lazy> },
          { path: 'roadmap/project', element: <Lazy><RoadmapPage tab="project" /></Lazy> },
          { path: 'practice', element: <Lazy><PracticePage /></Lazy> },
          { path: 'practice/:taskId', element: <Lazy><PracticeSessionPage /></Lazy> },
          { path: 'practice/:taskId/code', element: <Lazy><WorkspacePage /></Lazy> },
          { path: 'journal/:date?', element: <Lazy><JournalPage /></Lazy> },
          { path: 'reviews', element: <Lazy><ReviewsPage /></Lazy> },
          { path: 'reports', element: <Lazy><ReportsPage /></Lazy> },
          { path: 'settings', element: <Lazy><SettingsPage /></Lazy> },
          { path: 'settings/customize', element: <Lazy><CustomizePage /></Lazy> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
], { basename })

export function App() {
  if (!firebaseReady && !demoMode) return <SetupErrorPage />
  return (
    <AuthProvider>
      <TemplateProvider>
        <RouterProvider router={router} />
      </TemplateProvider>
    </AuthProvider>
  )
}
