import { collectionOf, DELETE, emptySnapshot, SERVER_TIME, type DataStore, type RawSnapshot, type WriteOp } from './store'

// Development-only demo store. Data stays in this browser's localStorage under a "pd-demo" prefix,
// fully separate from Firebase. Cross-tab changes arrive through the storage event.

const KEY = (uid: string) => `pd-demo:data:${uid}`

type Docs = Record<string, Record<string, unknown>> // "a/b/c" → data

function read(uid: string): Docs {
  try {
    return JSON.parse(localStorage.getItem(KEY(uid)) || '{}')
  } catch {
    return {}
  }
}

function resolve(v: unknown): unknown {
  if (v && typeof v === 'object' && '__pd' in (v as object)) return (v as { __pd: string }).__pd === 'serverTime' ? Date.now() : undefined
  return v
}

function toSnapshot(docs: Docs, planId: string | null): RawSnapshot {
  const s = emptySnapshot()
  for (const [key, data] of Object.entries(docs)) {
    const path = key ? key.split('/') : []
    const col = collectionOf(path)
    if (col === 'profile') s.profile = data
    else if (col === 'days') {
      if (path[1] === planId) s.days[path[3]] = data
    } else if (path.length === 2) (s[col] as Record<string, Record<string, unknown>>)[path[1]] = data
  }
  return s
}

export class LocalStore implements DataStore {
  readonly kind = 'local' as const
  private listeners = new Map<string, Set<() => void>>()
  /** Test hook: make the next N writes fail, to exercise rollback UI. */
  failNext = 0

  subscribe(uid: string, planId: string | null, onData: (s: RawSnapshot, m: { fromCache: boolean; pendingWrites: boolean }) => void) {
    const emit = () => onData(toSnapshot(read(uid), planId), { fromCache: false, pendingWrites: false })
    const set = this.listeners.get(uid) ?? new Set()
    set.add(emit)
    this.listeners.set(uid, set)
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY(uid)) emit()
    }
    window.addEventListener('storage', onStorage)
    queueMicrotask(emit)
    return () => {
      set.delete(emit)
      window.removeEventListener('storage', onStorage)
    }
  }

  async apply(uid: string, ops: WriteOp[]) {
    await new Promise((r) => setTimeout(r, 60)) // keep the sync indicator honest about async saves
    if (this.failNext > 0) {
      this.failNext--
      throw new Error('Simulated save failure (demo mode).')
    }
    const docs = read(uid)
    for (const op of ops) {
      const key = op.path.join('/')
      if (op.kind === 'delete') {
        delete docs[key]
        continue
      }
      const prev = op.merge ? (docs[key] ?? {}) : {}
      const next: Record<string, unknown> = { ...prev }
      for (const [k, v] of Object.entries(op.data)) {
        if (v === DELETE || (v && typeof v === 'object' && (v as { __pd?: string }).__pd === 'delete')) delete next[k]
        else next[k] = v === SERVER_TIME ? Date.now() : resolve(v)
      }
      docs[key] = next
    }
    localStorage.setItem(KEY(uid), JSON.stringify(docs))
    this.listeners.get(uid)?.forEach((fn) => fn())
  }
}
