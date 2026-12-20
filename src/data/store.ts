// A tiny persistence interface. Domain actions produce WriteOps; a store applies them atomically.
// FirestoreStore writes under users/{uid}; LocalStore is the development-only demo mode.

export const SERVER_TIME = { __pd: 'serverTime' } as const
export const DELETE = { __pd: 'delete' } as const

export type DocPath = string[] // relative to users/{uid}; [] is the profile document

export type WriteOp =
  | { kind: 'set'; path: DocPath; data: Record<string, unknown>; merge?: boolean }
  | { kind: 'delete'; path: DocPath }

export interface RawSnapshot {
  profile: Record<string, unknown> | null
  plans: Record<string, Record<string, unknown>>
  days: Record<string, Record<string, unknown>> // active plan's days
  tasks: Record<string, Record<string, unknown>>
  journal: Record<string, Record<string, unknown>>
  attempts: Record<string, Record<string, unknown>>
  sessions: Record<string, Record<string, unknown>>
  reviews: Record<string, Record<string, unknown>>
  topics: Record<string, Record<string, unknown>>
  resources: Record<string, Record<string, unknown>>
}

export const emptySnapshot = (): RawSnapshot => ({ profile: null, plans: {}, days: {}, tasks: {}, journal: {}, attempts: {}, sessions: {}, reviews: {}, topics: {}, resources: {} })

export interface SnapshotMeta {
  fromCache: boolean
  pendingWrites: boolean
}

export interface DataStore {
  readonly kind: 'firestore' | 'local'
  /** Subscribe to every collection the app needs. `planId` selects which plan's days to load. */
  subscribe(uid: string, planId: string | null, onData: (s: RawSnapshot, meta: SnapshotMeta) => void, onError: (e: Error) => void): () => void
  /** Apply operations atomically (one batch / transaction). */
  apply(uid: string, ops: WriteOp[]): Promise<void>
}

/** Collection name for a path, used by stores to route documents. */
export function collectionOf(path: DocPath): keyof RawSnapshot {
  if (path.length === 0) return 'profile'
  if (path[0] === 'plans' && path.length === 4 && path[2] === 'days') return 'days'
  return path[0] as keyof RawSnapshot
}

let counter = 0
/** Stable operation ID: used as the document ID for attempts so retries never duplicate. */
export function opId(prefix = 'op'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14)
  return `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}-${rnd}`
}

/** Apply ops to a snapshot in memory (optimistic overlay). Pure. */
export function applyOpsToSnapshot(s: RawSnapshot, ops: WriteOp[], planId: string | null): RawSnapshot {
  const next: RawSnapshot = { ...s }
  const now = Date.now()
  const clean = (data: Record<string, unknown>, prev: Record<string, unknown> = {}) => {
    const out: Record<string, unknown> = { ...prev }
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && '__pd' in (v as object)) {
        if ((v as { __pd: string }).__pd === 'delete') delete out[k]
        else out[k] = now
      } else if (v !== undefined) out[k] = v
    }
    return out
  }
  for (const op of ops) {
    const col = collectionOf(op.path)
    if (col === 'profile') {
      next.profile = op.kind === 'delete' ? null : clean(op.data, op.merge ? (next.profile ?? {}) : {})
      continue
    }
    let id: string
    if (col === 'days') {
      if (op.path[1] !== planId) continue
      id = op.path[3]
    } else id = op.path[1]
    const map = { ...(next[col] as Record<string, Record<string, unknown>>) }
    if (op.kind === 'delete') delete map[id]
    else map[id] = clean(op.data, op.merge ? map[id] : {})
    ;(next as unknown as Record<string, unknown>)[col] = map
  }
  return next
}
