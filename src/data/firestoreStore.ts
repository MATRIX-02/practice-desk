import { collection, deleteField, doc, onSnapshot, serverTimestamp, Timestamp, writeBatch, type Firestore, type DocumentData } from 'firebase/firestore'
import { emptySnapshot, type DataStore, type RawSnapshot, type WriteOp } from './store'

const COLLECTIONS = ['plans', 'tasks', 'journal', 'attempts', 'sessions', 'reviews', 'topics', 'resources'] as const

/** Firestore Timestamps → epoch millis, recursively (one level of arrays/maps is enough here). */
function normalize(data: DocumentData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v instanceof Timestamp) out[k] = v.toMillis()
    else if (Array.isArray(v)) out[k] = v.map((x) => (x instanceof Timestamp ? x.toMillis() : x))
    else out[k] = v
  }
  return out
}

function encode(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && '__pd' in (v as object)) {
      out[k] = (v as { __pd: string }).__pd === 'serverTime' ? serverTimestamp() : deleteField()
    } else if (v !== undefined) out[k] = v
  }
  return out
}

export class FirestoreStore implements DataStore {
  readonly kind = 'firestore' as const
  constructor(private db: Firestore) {}

  subscribe(uid: string, planId: string | null, onData: (s: RawSnapshot, m: { fromCache: boolean; pendingWrites: boolean }) => void, onError: (e: Error) => void) {
    const snap = emptySnapshot()
    const pending = new Map<string, boolean>()
    const cache = new Map<string, boolean>()
    const loaded = new Set<string>()
    const expected = 1 + COLLECTIONS.length + (planId ? 1 : 0)
    const emit = () => {
      if (loaded.size < expected) return
      onData(
        { ...snap, plans: { ...snap.plans }, tasks: { ...snap.tasks } },
        { fromCache: [...cache.values()].some(Boolean), pendingWrites: [...pending.values()].some(Boolean) },
      )
    }
    const unsubs: (() => void)[] = []
    const opts = { includeMetadataChanges: true }
    unsubs.push(
      onSnapshot(
        doc(this.db, 'users', uid),
        opts,
        (d) => {
          snap.profile = d.exists() ? normalize(d.data({ serverTimestamps: 'estimate' })) : null
          pending.set('profile', d.metadata.hasPendingWrites)
          cache.set('profile', d.metadata.fromCache)
          loaded.add('profile')
          emit()
        },
        onError,
      ),
    )
    const listen = (name: string, path: string[], assign: (m: Record<string, Record<string, unknown>>) => void) => {
      unsubs.push(
        onSnapshot(
          collection(this.db, 'users', uid, ...path),
          opts,
          (qs) => {
            const m: Record<string, Record<string, unknown>> = {}
            qs.forEach((d) => (m[d.id] = normalize(d.data({ serverTimestamps: 'estimate' }))))
            assign(m)
            pending.set(name, qs.metadata.hasPendingWrites)
            cache.set(name, qs.metadata.fromCache)
            loaded.add(name)
            emit()
          },
          onError,
        ),
      )
    }
    for (const c of COLLECTIONS) listen(c, [c], (m) => ((snap as unknown as Record<string, unknown>)[c] = m))
    if (planId) listen('days', ['plans', planId, 'days'], (m) => (snap.days = m))
    return () => unsubs.forEach((u) => u())
  }

  async apply(uid: string, ops: WriteOp[]) {
    // Firestore batches are atomic and limited to 500 writes; split larger freezes in order.
    for (let i = 0; i < ops.length; i += 450) {
      const batch = writeBatch(this.db)
      for (const op of ops.slice(i, i + 450)) {
        const ref = doc(this.db, 'users', uid, ...op.path)
        if (op.kind === 'delete') batch.delete(ref)
        else batch.set(ref, encode(op.data), { merge: !!op.merge })
      }
      await batch.commit()
    }
  }
}
