import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './auth'
import { demoMode } from './env'
import { getFirebase } from './firebase'
import { FirestoreStore } from './firestoreStore'
import { LocalStore } from './localStore'
import { applyOpsToSnapshot, DELETE, emptySnapshot, opId, SERVER_TIME, type DataStore, type RawSnapshot, type WriteOp } from './store'
import { viewTask } from '../components/taskDisplay'
import { templateTasks, validateTemplate, type ValidationIssue } from '../domain/curriculum'
import { supplementalTasks } from '../domain/content'
import { addDays, detectTimeZone, localDateKey } from '../domain/dates'
import { applyAttempt, problemKey, type AttemptInput } from '../domain/reviews'
import { buildSchedule, pastDaysToFreeze, type Schedule } from '../domain/schedule'
import { toggleTask, setStatus } from '../domain/status'
import { taskSubtopic } from '../domain/topics'
import type { Attempt, CustomResource, CustomTopic, DateKey, JournalEntry, Plan, PlanDay, Profile, Review, Session, Task, TaskState, TaskStatus, Template } from '../domain/types'

// ---------- Template (read-only, versioned static asset) ----------

/** Served from public/ under the deploy base ("/" locally, "/practice-desk/" on GitHub Pages). */
export const TEMPLATE_URL = `${import.meta.env.BASE_URL}curriculum/engineering-40w-v1.json`

type TemplateState = { status: 'loading' } | { status: 'error'; issues: ValidationIssue[]; message: string } | { status: 'ready'; template: Template }

const TemplateCtx = createContext<TemplateState>({ status: 'loading' })
export const useTemplateState = () => useContext(TemplateCtx)

export function TemplateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TemplateState>({ status: 'loading' })
  useEffect(() => {
    let cancelled = false
    fetch(TEMPLATE_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load the curriculum file (${r.status} ${r.statusText}).`)
        return r.json()
      })
      .then((json) => {
        if (cancelled) return
        const v = validateTemplate(json, { expectCounts: true })
        if (!v.ok) setState({ status: 'error', issues: v.issues, message: 'The curriculum file failed validation. Nothing was imported.' })
        else setState({ status: 'ready', template: v.template! })
      })
      .catch((e: Error) => !cancelled && setState({ status: 'error', issues: [], message: e.message }))
    return () => {
      cancelled = true
    }
  }, [])
  return <TemplateCtx.Provider value={state}>{children}</TemplateCtx.Provider>
}

// ---------- User data ----------

export type SyncState = { state: 'saved' | 'saving' | 'offline' | 'error'; pending: number; message?: string; retry?: () => void }

export interface UndoEntry {
  id: string
  label: string
  run: () => void
}

export interface PlanInput {
  adaptive?: boolean
  mode: Plan['mode']
  name: string
  startDate: DateKey
  studyDays: number[]
  dailyMinutes: number
  timezone: string
  sundayOptional: boolean
  topics?: string[]
  subtopics?: string[]
  goal?: string
  language?: string
  resourcePrefs?: string[]
  priorities?: Record<string, number>
  levels?: Profile['levels']
  /** Saved with the plan, so setup is one write. */
}

export interface AppData {
  ready: boolean
  error: string | null
  template: Template
  today: DateKey
  now: number
  tz: string
  profile: Profile | null
  plans: Plan[]
  plan: Plan | null
  tasks: Task[]
  taskById: Map<string, Task>
  workbookTasks: Task[]
  planTasks: Task[]
  states: Record<string, TaskState>
  journal: JournalEntry[]
  attempts: Attempt[]
  sessions: Session[]
  reviews: Review[]
  topics: CustomTopic[]
  resources: CustomResource[]
  frozenDays: PlanDay[]
  schedule: Schedule | null
  sync: SyncState
  undo: UndoEntry | null
  dismissUndo(): void
  storeKind: DataStore['kind']
  actions: ReturnType<typeof makeActions>
}

const AppCtx = createContext<AppData | null>(null)
export function useApp(): AppData {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp outside AppDataProvider')
  return v
}

let sharedLocal: LocalStore | null = null
export function getStore(): DataStore {
  if (demoMode) return (sharedLocal ??= new LocalStore())
  return new FirestoreStore(getFirebase().db)
}
/** Exposed for tests and the demo "simulate failure" control. */
export const demoStore = () => (demoMode ? (getStore() as LocalStore) : null)

function asRecord<T>(m: Record<string, Record<string, unknown>>): (T & { id: string })[] {
  return Object.entries(m).map(([id, d]) => ({ ...(d as T), id }))
}

/** Tasks assigned by a plan: every workbook block for the template, or the selected topics/subtopics. */
export function planPool(plan: Pick<Plan, 'mode' | 'topics' | 'subtopics'>, workbook: Task[], custom: Task[]): Task[] {
  if (plan.mode === 'template') return workbook
  const sel = new Set(plan.topics ?? [])
  const subs = new Set(plan.subtopics ?? [])
  const restricted = new Set<string>()
  for (const t of workbook) if (subs.has(taskSubtopic(t) ?? '')) restricted.add(t.topic)
  const keep = (t: Task) => sel.has(t.topic) && (!restricted.has(t.topic) || subs.has(taskSubtopic(t) ?? ''))
  return [...workbook.filter(keep), ...custom.filter((t) => sel.has(t.topic))]
}

export function customTasks(resources: CustomResource[]): Task[] {
  return resources.map((r, i) => ({
    id: r.id,
    origin: 'custom' as const,
    kind: r.format === 'video' || r.format === 'reading' || r.format === 'course' ? ('lesson' as const) : r.format === 'offline' ? ('build' as const) : ('practice' as const),
    title: r.title,
    topic: r.topic,
    catalogTopic: r.topic,
    minutes: r.minutes,
    url: r.url,
    stopAt: r.boundary,
    order: 2_000_000 + i,
    tags: [r.format, r.offline ? 'offline' : 'custom'],
  }))
}

function useClock(tz: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    const onVis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  // Allow tests and demos to pin "today" with ?today=YYYY-MM-DD (development builds only).
  const pinned = import.meta.env.DEV ? sessionStorage.getItem('pd:pinned-today') : null
  if (pinned && /^\d{4}-\d{2}-\d{2}$/.test(pinned)) {
    // Keep the wall-clock time of day so timestamps stay plausible, on the pinned date.
    const pinnedNow = Date.parse(`${pinned}T${new Date(now).toISOString().slice(11)}`)
    return { now: pinnedNow, today: pinned }
  }
  return { now, today: localDateKey(now, tz) }
}

export function AppDataProvider({ template, children }: { template: Template; children: ReactNode }) {
  const { user } = useAuth()
  const uid = user!.uid
  const store = useMemo(() => getStore(), [])
  const [raw, setRaw] = useState<RawSnapshot>(emptySnapshot)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingOps, setPendingOps] = useState<{ id: string; ops: WriteOp[] }[]>([])
  const [sync, setSync] = useState<SyncState>({ state: 'saved', pending: 0 })
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [undo, setUndo] = useState<UndoEntry | null>(null)
  const pendingCount = useRef(0)

  const activePlanId = (raw.profile?.activePlanId as string | undefined) ?? null

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  // Subscribe; re-subscribe when the active plan changes. Unsubscribe on unmount (logout).
  useEffect(() => {
    setError(null)
    const unsub = store.subscribe(
      uid,
      activePlanId,
      (s) => {
        setRaw(s)
        setLoaded(true)
      },
      (e) => setError(e.message),
    )
    return unsub
  }, [store, uid, activePlanId])

  // Clear user-specific UI state on unmount (logout).
  useEffect(() => () => {
    setRaw(emptySnapshot())
    setPendingOps([])
    setUndo(null)
  }, [uid])

  const view = useMemo(() => pendingOps.reduce((s, p) => applyOpsToSnapshot(s, p.ops, activePlanId), raw), [raw, pendingOps, activePlanId])

  const profile = (view.profile as Profile | null) ?? null
  const tz = profile?.timezone || detectTimeZone()
  const { now, today } = useClock(tz)

  const states = view.tasks as unknown as Record<string, TaskState>
  const plans = useMemo(() => asRecord<Plan>(view.plans).map((p) => ({ ...p, pausedDates: p.pausedDates ?? [], studyDays: p.studyDays ?? [1, 2, 3, 4, 5, 6] })), [view.plans])
  const plan = plans.find((p) => p.id === activePlanId) ?? null
  const topics = useMemo(() => asRecord<CustomTopic>(view.topics), [view.topics])
  const resources = useMemo(() => asRecord<CustomResource>(view.resources), [view.resources])
  const journal = useMemo(() => asRecord<JournalEntry>(view.journal), [view.journal])
  const attempts = useMemo(() => asRecord<Attempt>(view.attempts).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)), [view.attempts])
  const sessions = useMemo(() => asRecord<Session>(view.sessions), [view.sessions])
  const reviews = useMemo(() => asRecord<Review>(view.reviews), [view.reviews])
  const frozenDays = useMemo(() => Object.entries(view.days).map(([date, d]) => ({ ...(d as unknown as PlanDay), date })), [view.days])

  const topicOverrides = useMemo(() => {
    const m: Record<string, string> = {}
    for (const [id, s] of Object.entries(states)) if (s.topicOverride) m[id] = s.topicOverride
    return m
  }, [states])
  const workbookTasks = useMemo(() => templateTasks(template, topicOverrides), [template, topicOverrides])
  const tasks = useMemo(() => [...workbookTasks, ...customTasks(resources), ...supplementalTasks()], [workbookTasks, resources])
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  const planTasks = useMemo(() => {
    if (!plan) return []
    if (plan.mode === 'template') return workbookTasks
    return planPool(plan, workbookTasks, customTasks(resources))
  }, [plan, workbookTasks, resources])
  const schedule = useMemo(() => (plan ? buildSchedule({ tasks: planTasks, plan, frozenDays, states, today, reviews }) : null), [plan, planTasks, frozenDays, states, today, reviews])

  useEffect(() => {
    setSync((s) => (s.state === 'error' ? s : { state: !online ? 'offline' : s.pending > 0 ? 'saving' : 'saved', pending: s.pending }))
  }, [online])

  const write = useCallback(
    async (label: string, ops: WriteOp[], undoOps?: WriteOp[]): Promise<boolean> => {
      if (ops.length === 0) return true
      const id = opId('w')
      setPendingOps((p) => [...p, { id, ops }])
      pendingCount.current++
      setSync({ state: navigator.onLine ? 'saving' : 'offline', pending: pendingCount.current })
      try {
        await store.apply(uid, ops)
        pendingCount.current--
        setSync({ state: pendingCount.current ? 'saving' : 'saved', pending: pendingCount.current })
        if (undoOps) setUndo({ id, label, run: () => void write(`Undo: ${label}`, undoOps) })
        return true
      } catch (e) {
        pendingCount.current--
        const msg = (e as Error).message || 'Unknown error'
        setSync({
          state: 'error',
          pending: pendingCount.current,
          message: `“${label}” was not saved and has been rolled back. ${msg}`,
          retry: () => void write(label, ops, undoOps),
        })
        return false
      } finally {
        setPendingOps((p) => p.filter((x) => x.id !== id))
      }
    },
    [store, uid],
  )

  const ctx = useMemo(
    () => ({ uid, user, today, now, tz, profile, plan, plans, states, journal, attempts, reviews, sessions, schedule, planTasks, frozenDays, taskById, template, workbookTasks }),
    [uid, user, today, now, tz, profile, plan, plans, states, journal, attempts, reviews, sessions, schedule, planTasks, frozenDays, taskById, template, workbookTasks],
  )
  const actions = useMemo(() => makeActions(ctx, write), [ctx, write])

  // First visit: create the profile document. Never overwrites existing data.
  const creating = useRef(false)
  useEffect(() => {
    if (loaded && !raw.profile && !creating.current) {
      creating.current = true
      void write('Create profile', [
        { kind: 'set', path: [], merge: true, data: { timezone: detectTimeZone(), onboarded: false, email: user?.email ?? '', displayName: user?.displayName ?? '', createdAt: SERVER_TIME, updatedAt: SERVER_TIME } },
      ])
    }
  }, [loaded, raw.profile, write, user])

  const value: AppData = {
    ready: loaded && !!view.profile,
    error,
    template,
    today,
    now,
    tz,
    profile,
    plans,
    plan,
    tasks,
    taskById,
    workbookTasks,
    planTasks,
    states,
    journal,
    attempts,
    sessions,
    reviews,
    topics,
    resources,
    frozenDays,
    schedule,
    sync: !online && sync.state !== 'error' ? { ...sync, state: 'offline' } : sync,
    undo,
    dismissUndo: () => setUndo(null),
    storeKind: store.kind,
    actions,
  }
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}

// ---------- Actions: pure op builders + one write each ----------

type Ctx = {
  uid: string
  today: DateKey
  now: number
  tz: string
  profile: Profile | null
  plan: Plan | null
  plans: Plan[]
  states: Record<string, TaskState>
  journal: JournalEntry[]
  attempts: Attempt[]
  reviews: Review[]
  sessions: Session[]
  schedule: Schedule | null
  planTasks: Task[]
  frozenDays: PlanDay[]
  taskById: Map<string, Task>
  template: Template
  workbookTasks: Task[]
}

const TASK_STATUS_FIELDS = ['status', 'completedAt', 'completedLocalDate', 'history', 'lastOpId', 'deferred'] as const

function taskFields(s: TaskState | undefined, fields: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    const v = (s as unknown as Record<string, unknown> | undefined)?.[f]
    // Firestore rules require a timestamp for completedAt; epoch millis become a Date (→ Timestamp).
    if (f === 'completedAt' && typeof v === 'number') out[f] = new Date(v)
    else out[f] = v === undefined || v === null ? DELETE : v
  }
  return out
}

function reviewData(r: Review): Record<string, unknown> {
  const { id: _id, ...rest } = r
  void _id
  const out: Record<string, unknown> = { ...rest, updatedAt: SERVER_TIME }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]
  return out
}

function freezeOps(c: Ctx): WriteOp[] {
  if (!c.schedule || !c.plan) return []
  return pastDaysToFreeze(c.schedule, c.today).map((d) => ({
    kind: 'set' as const,
    path: ['plans', c.plan!.id, 'days', d.date],
    data: { taskIds: d.taskIds, frozen: true, updatedAt: SERVER_TIME },
  }))
}

function planData(p: Partial<Plan>): Record<string, unknown> {
  const { id: _id, ...rest } = p
  void _id
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) out[k] = v
  return out
}

function makeActions(c: Ctx, persist: (label: string, ops: WriteOp[], undo?: WriteOp[]) => Promise<boolean>) {
  function entry(taskId: string, kind: JournalEntry['kind'], extra: Partial<JournalEntry> = {}): WriteOp {
    const task = c.taskById.get(taskId)!
    const state = c.states[taskId]
    const display = viewTask(task, state)
    const lesson = task.kind === 'lesson' && kind !== 'commit'
    return {
      kind: 'set', path: ['journal', opId('event')],
      data: stripUndefined({
        kind, taskId, localDate: c.today, title: display.heading.slice(0, 1000), topic: task.topic.slice(0, 100),
        boundary: lesson ? (state?.swap?.boundary ?? task.stopAt)?.slice(0, 1000) : undefined,
        url: lesson && display.url?.startsWith('https://') ? display.url : undefined, ...extra, createdAt: SERVER_TIME,
      }),
    }
  }
  function write(label: string, ops: WriteOp[], undo?: WriteOp[]) {
    const events: WriteOp[] = []
    for (const op of ops) {
      if (op.kind !== 'set' || op.path[0] !== 'tasks') continue
      const id = op.path[1]
      if (!c.taskById.has(id)) continue
      if (op.data.status === 'done' && op.data.completedLocalDate === c.today && c.states[id]?.status !== 'done') {
        events.push(entry(id, 'completion'))
      }
      const url = op.data.evidenceUrl
      if (typeof url === 'string' && /^https:\/\/github\.com\/[^/]+\/[^/]+\/commit\/[a-f0-9]+/i.test(url)
        && !ops.some(x => x.path[0] === 'journal')) events.push(entry(id, 'commit', { url }))
    }
    for (const event of events) undo?.push({ kind: 'delete', path: event.path })
    return persist(label, [...ops, ...events], undo)
  }
  const path = (id: string) => ['tasks', id]
  const preserve = () => c.plan?.adaptive ? freezeOps(c) : []
  return {
    finishPractice(review: Review) {
      if (review.stage !== 'practice' || review.state !== 'open') return Promise.resolve(false)
      const path = ['reviews', review.id]
      return write('Finished extra practice',
        [{ kind: 'set', path, data: reviewData({ ...review, state: 'resolved', resolvedLocalDate: c.today }) }],
        [{ kind: 'set', path, data: reviewData(review) }])
    },
    recordWatched(taskId: string) {
      const watched = entry(taskId, 'watched')
      return write('Logged lesson video', [watched], [{ kind: 'delete', path: watched.path }])
    },
    attachCommit(taskId: string, url: string, message: string, files: string[]) {
      const evidence = entry(taskId, 'commit', { url, message: message.slice(0, 500), files })
      const replace = (value: unknown): WriteOp => ({ kind: 'set', path: path(taskId), merge: true, data: { evidenceUrl: value, updatedAt: SERVER_TIME } })
      return write('Linked commit', [evidence, replace(url)], [
        { kind: 'delete', path: evidence.path }, replace(c.states[taskId]?.evidenceUrl ?? DELETE),
      ])
    },
    /** Check or uncheck. Saves immediately; returns false when the save failed and was rolled back. */
    toggle(taskId: string, checked: boolean) {
      const id = opId('t')
      const r = toggleTask(c.states[taskId], checked, c.now, c.today, id)
      if (!r) return Promise.resolve(true)
      const t = c.taskById.get(taskId)
      const label = `${checked ? 'Checked' : 'Unchecked'} ${t ? t.title.split('\n').pop() : taskId}`
      return write(
        label,
        [...preserve(), { kind: 'set', path: path(taskId), merge: true, data: { ...taskFields(r.next, TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } }],
        [{ kind: 'set', path: path(taskId), merge: true, data: { ...taskFields(r.undo, TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } }],
      )
    },
    setStatus(taskId: string, status: TaskStatus) {
      const prev = c.states[taskId]
      const next = setStatus(prev, status, c.now, c.today, opId('s'))
      return write(
        `Status → ${status}`,
        [...preserve(), { kind: 'set', path: path(taskId), merge: true, data: { ...taskFields(next, TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } }],
        [{ kind: 'set', path: path(taskId), merge: true, data: { ...taskFields(prev, TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } }],
      )
    },
    setDeferred(taskId: string, deferred: boolean) {
      return write(deferred ? 'Deferred task' : 'Restored task', [{ kind: 'set', path: path(taskId), merge: true, data: { status: c.states[taskId]?.status ?? 'todo', deferred, updatedAt: SERVER_TIME } }], [
        { kind: 'set', path: path(taskId), merge: true, data: { deferred: c.states[taskId]?.deferred ?? false } },
      ])
    },
    /** Notes, solution URL, evidence, difficulty, outline, checklist, scratchpad, topic correction. */
    saveFields(taskId: string, fields: Partial<Pick<TaskState, 'notes' | 'solutionUrl' | 'evidenceUrl' | 'difficulty' | 'outline' | 'checklist' | 'scratchpad' | 'topicOverride' | 'tags'>>, label = 'Saved') {
      const prev = c.states[taskId]
      const data: Record<string, unknown> = { status: prev?.status ?? 'todo', updatedAt: SERVER_TIME }
      const undo: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(fields)) {
        data[k] = v === undefined || v === '' ? DELETE : v
        const pv = (prev as unknown as Record<string, unknown> | undefined)?.[k]
        undo[k] = pv === undefined ? DELETE : pv
      }
      const ops: WriteOp[] = [{ kind: 'set', path: path(taskId), merge: true, data }]
      const revert: WriteOp[] = [{ kind: 'set', path: path(taskId), merge: true, data: undo }]
      const task = c.taskById.get(taskId)
      if (c.plan?.adaptive && task && 'difficulty' in fields) {
        const reviewKey = 'difficulty-' + taskId
        const prior = c.reviews.find(r => r.id === reviewKey)
        const p = ['reviews', reviewKey]
        if (fields.difficulty === 'hard') {
          const dueDate = addDays(c.today, 2)
          const practice: Review = { id: reviewKey, problemId: problemKey(task), taskId, topic: task.topic, stage: 'practice', state: 'open', dueDate, optional: true, originDate: c.today }
          if (!c.reviews.some(r => r.taskId === taskId && r.state === 'open' && r.stage === 'retry')) ops.push({ kind: 'set', path: p, data: reviewData(practice) })
        } else if (prior?.state === 'open') ops.push({ kind: 'delete', path: p })
        if (ops.length > 1) revert.push(prior ? { kind: 'set', path: p, data: reviewData(prior) } : { kind: 'delete', path: p })
      }
      return write(label, ops, revert)
    },
    recordAttempt(taskId: string, input: AttemptInput) {
      const task = c.taskById.get(taskId)
      if (!task) return Promise.resolve(null)
      const attemptId = opId('a')
      const out = applyAttempt({ attemptId, task, input, today: c.today, now: c.now, reviews: c.reviews, states: c.states })
      const { id: _a, createdAt: _c, ...attemptData } = out.attempt
      void _a
      void _c
      const ops: WriteOp[] = [...preserve(), { kind: 'set', path: ['attempts', attemptId], data: { ...stripUndefined(attemptData), createdAt: SERVER_TIME } }]
      const undo: WriteOp[] = [{ kind: 'delete', path: ['attempts', attemptId] }]
      for (const [tid, st] of Object.entries(out.taskStates)) {
        ops.push({ kind: 'set', path: path(tid), merge: true, data: { ...taskFields(st, TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } })
        undo.push({ kind: 'set', path: path(tid), merge: true, data: { ...taskFields(c.states[tid], TASK_STATUS_FIELDS), updatedAt: SERVER_TIME } })
      }
      for (const r of out.reviews) {
        ops.push({ kind: 'set', path: ['reviews', r.id], data: { ...reviewData(r), createdAt: SERVER_TIME } })
        const prev = c.reviews.find((x) => x.id === r.id)
        undo.push(prev ? { kind: 'set', path: ['reviews', r.id], data: reviewData(prev) } : { kind: 'delete', path: ['reviews', r.id] })
      }
      return write(`Recorded attempt`, ops, undo).then((ok) => (ok ? out : null))
    },
    logSession(taskId: string, seconds: number, startedAt?: number, stoppedAt?: number) {
      const id = opId('ses')
      const data: Record<string, unknown> = { taskId, seconds: Math.round(seconds), localDate: c.today, createdAt: SERVER_TIME }
      if (startedAt) data.startedAt = new Date(startedAt)
      if (stoppedAt) data.stoppedAt = new Date(stoppedAt)
      return write(`Logged ${Math.round(seconds / 60)} min`, [{ kind: 'set', path: ['sessions', id], data }], [{ kind: 'delete', path: ['sessions', id] }])
    },
    /** Move tasks to a date (or back to the plan with null). Freezes history first. */
    moveTasks(taskIds: string[], to: DateKey | null) {
      const ops: WriteOp[] = [...freezeOps(c)]
      const undo: WriteOp[] = []
      for (const id of taskIds) {
        const prev = c.states[id]
        const from = c.schedule?.dateOf.get(id) ?? null
        ops.push({ kind: 'set', path: path(id), merge: true, data: { status: prev?.status ?? 'todo', movedTo: to ?? DELETE, movedFrom: to ? (from ?? DELETE) : DELETE, updatedAt: SERVER_TIME } })
        undo.push({ kind: 'set', path: path(id), merge: true, data: { movedTo: prev?.movedTo ?? DELETE, movedFrom: prev?.movedFrom ?? DELETE } })
      }
      return write(to ? `Moved ${taskIds.length} task${taskIds.length === 1 ? '' : 's'}` : 'Returned to plan', ops, undo)
    },
    swapResource(taskId: string, swap: TaskState['swap']) {
      const prev = c.states[taskId]
      return write(swap ? 'Swapped resource' : 'Restored original resource', [{ kind: 'set', path: path(taskId), merge: true, data: { status: prev?.status ?? 'todo', swap: swap ?? DELETE, updatedAt: SERVER_TIME } }], [
        { kind: 'set', path: path(taskId), merge: true, data: { swap: prev?.swap ?? DELETE } },
      ])
    },
    /** Change future plan settings. History before today is frozen first; nothing in the past moves. */
    updatePlan(changes: Partial<Plan>, label = 'Updated plan') {
      if (!c.plan) return Promise.resolve(false)
      const affectsPacking = ['adaptive', 'dailyMinutes', 'studyDays', 'pausedDates', 'startDate', 'topics'].some((k) => k in changes)
      const rebase = affectsPacking ? (c.plan.startDate > c.today && !changes.startDate ? null : changes.startDate && changes.startDate > c.today ? null : c.today) : undefined
      const data: Record<string, unknown> = { ...planData(changes), updatedAt: SERVER_TIME }
      if (changes.adaptive && !c.plan.originalFinish && c.schedule?.finishDate) data.originalFinish = c.schedule.finishDate
      if (rebase !== undefined) data.rebaseDate = rebase ?? DELETE
      const undoData: Record<string, unknown> = {}
      for (const k of Object.keys(data)) if (k !== 'updatedAt') undoData[k] = (c.plan as unknown as Record<string, unknown>)[k] ?? DELETE
      return write(label, [...(affectsPacking ? freezeOps(c) : []), { kind: 'set', path: ['plans', c.plan.id], merge: true, data }], [{ kind: 'set', path: ['plans', c.plan.id], merge: true, data: undoData }])
    },
    /** Create (or switch to) a plan. Completed tasks and attempts are shared across plans and never touched. */
    createPlan(input: PlanInput) {
      const id = opId('plan')
      const anyDone = Object.values(c.states).some((s) => s.status === 'done')
      const rebase = anyDone && input.startDate < c.today ? c.today : null
      const ops: WriteOp[] = []
      // Carry history: the old plan's past days become frozen days of the new plan.
      if (c.schedule && c.plan) {
        for (const d of pastDaysToFreeze(c.schedule, c.today)) ops.push({ kind: 'set', path: ['plans', id, 'days', d.date], data: { taskIds: d.taskIds, frozen: true, updatedAt: SERVER_TIME } })
        for (const d of c.frozenDays) if (d.frozen) ops.push({ kind: 'set', path: ['plans', id, 'days', d.date], data: { taskIds: d.taskIds, frozen: true, updatedAt: SERVER_TIME } })
      }
      ops.push({
        kind: 'set',
        path: ['plans', id],
        data: stripUndefined({
          adaptive: input.adaptive ?? true,
          originalFinish: buildSchedule({
            tasks: planPool(input, c.workbookTasks, [...c.taskById.values()].filter(t => t.origin === 'custom')),
            plan: { ...input, id, templateId: c.template.templateId, templateVersion: c.template.schemaVersion, pausedDates: [] },
          }).finishDate ?? undefined,
          mode: input.mode,
          name: input.name,
          templateId: c.template.templateId,
          templateVersion: c.template.schemaVersion,
          startDate: input.startDate,
          ...(rebase ? { rebaseDate: rebase } : {}),
          studyDays: input.studyDays,
          dailyMinutes: input.dailyMinutes,
          timezone: input.timezone,
          sundayOptional: input.sundayOptional,
          pausedDates: [],
          topics: input.topics,
          subtopics: input.subtopics,
          goal: input.goal,
          language: input.language,
          resourcePrefs: input.resourcePrefs,
          priorities: input.priorities,
          createdAt: SERVER_TIME,
          updatedAt: SERVER_TIME,
        }),
      })
      ops.push({ kind: 'set', path: [], merge: true, data: stripUndefined({ activePlanId: id, onboarded: true, timezone: input.timezone, levels: input.levels, updatedAt: SERVER_TIME }) })
      return write(`Created “${input.name}”`, ops)
    },
    switchPlan(planId: string) {
      return write('Switched plan', [{ kind: 'set', path: [], merge: true, data: { activePlanId: planId, updatedAt: SERVER_TIME } }], [
        { kind: 'set', path: [], merge: true, data: { activePlanId: c.profile?.activePlanId ?? DELETE } },
      ])
    },
    updateProfile(fields: Partial<Profile>) {
      const data: Record<string, unknown> = { updatedAt: SERVER_TIME }
      const undo: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(fields)) {
        data[k] = v === undefined ? DELETE : v
        undo[k] = (c.profile as Record<string, unknown> | null)?.[k] ?? DELETE
      }
      return write('Saved settings', [{ kind: 'set', path: [], merge: true, data }], [{ kind: 'set', path: [], merge: true, data: undo }])
    },
    saveTopic(t: CustomTopic) {
      const { id, ...rest } = t
      return write(`Saved topic “${t.name}”`, [{ kind: 'set', path: ['topics', id], data: { ...stripUndefined(rest), updatedAt: SERVER_TIME } }])
    },
    deleteTopic(id: string) {
      return write('Deleted topic', [{ kind: 'delete', path: ['topics', id] }])
    },
    saveResource(r: CustomResource) {
      const { id, ...rest } = r
      return write(`Saved resource “${r.title}”`, [{ kind: 'set', path: ['resources', id], data: { ...stripUndefined(rest), updatedAt: SERVER_TIME } }], [{ kind: 'delete', path: ['resources', id] }])
    },
    /**
     * Clear progress: completions and statuses, attempts, reviews, logged sessions, moves, notes
     * and the active plan's frozen history. Plans, topics, resources and settings stay.
     * Irreversible, so the UI confirms first. With restartFromToday the plan re-packs from today.
     */
    clearProgress(restartFromToday: boolean) {
      const ops: WriteOp[] = [
        ...Object.keys(c.states).map((id) => ({ kind: 'delete' as const, path: ['tasks', id] })),
        ...c.journal.map(a => ({ kind: 'delete' as const, path: ['journal', a.id] })),
        ...c.attempts.map((a) => ({ kind: 'delete' as const, path: ['attempts', a.id] })),
        ...c.reviews.map((r) => ({ kind: 'delete' as const, path: ['reviews', r.id] })),
        ...c.sessions.map((x) => ({ kind: 'delete' as const, path: ['sessions', x.id] })),
      ]
      if (c.plan) {
        for (const d of c.frozenDays) ops.push({ kind: 'delete', path: ['plans', c.plan.id, 'days', d.date] })
        ops.push({ kind: 'set', path: ['plans', c.plan.id], merge: true, data: { rebaseDate: restartFromToday && c.plan.startDate < c.today ? c.today : DELETE, updatedAt: SERVER_TIME } })
      }
      return write('Cleared progress', ops)
    },
    deleteResource(id: string) {
      return write('Deleted resource', [{ kind: 'delete', path: ['resources', id] }])
    },
  }
}

function stripUndefined(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v
  return out
}

export type Actions = ReturnType<typeof makeActions>
