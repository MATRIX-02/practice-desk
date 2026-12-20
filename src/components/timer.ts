import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useAuth } from '../data/auth'

// A running or paused session belongs to one account on this device.
export interface TimerState {
  taskId: string
  reviewId?: string
  goal: number // minutes, independent of the curriculum budget
  startedAt: number | null
  accumulated: number // seconds before the current run
  firstStart: number
}

export function elapsed(s: TimerState | null, now = Date.now()): number {
  if (!s) return 0
  return s.accumulated + (s.startedAt === null ? 0 : Math.max(0, now - s.startedAt) / 1000)
}

export function sessionPath(t: TimerState) {
  const review = t.reviewId ? '?review=' + encodeURIComponent(t.reviewId) : ''
  return `/practice/${t.taskId}${review}`
}

function parseTimer(snapshot: string | null): TimerState | null {
  try {
    const t = JSON.parse(snapshot || 'null')
    if (typeof t?.taskId !== 'string' || !Number.isFinite(t.goal) || t.goal <= 0 ||
      !Number.isFinite(t.firstStart) || !Number.isFinite(t.accumulated) ||
      (t.startedAt !== null && !Number.isFinite(t.startedAt))) return null
    return t
  } catch {
    return null
  }
}

export function createTimer(uid: string) {
  const key = 'pd:timer:' + uid
  function snapshot() {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }

  const read = () => parseTimer(snapshot())

  function write(s: TimerState | null) {
    if (s) localStorage.setItem(key, JSON.stringify(s))
    else localStorage.removeItem(key)
    window.dispatchEvent(new Event(key))
  }

  return {
    subscribe(cb: () => void) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === key || e.key === null) cb()
      }
      window.addEventListener('storage', onStorage)
      window.addEventListener(key, cb)
      return () => {
        window.removeEventListener('storage', onStorage)
        window.removeEventListener(key, cb)
      }
    },
    snapshot,
    read,
    start(taskId: string, goal: number, reviewId?: string) {
      const cur = read()
      const now = Date.now()
      if (!cur) write({ taskId, goal, reviewId, startedAt: now, accumulated: 0, firstStart: now })
      else if (cur.taskId === taskId && cur.startedAt === null) write({ ...cur, startedAt: now })
    },
    pause(taskId: string) {
      const cur = read()
      if (cur?.taskId === taskId && cur.startedAt !== null) write({ ...cur, accumulated: elapsed(cur), startedAt: null })
    },
    stop(taskId: string) {
      const cur = read()
      if (cur?.taskId !== taskId) return null
      const seconds = elapsed(cur)
      write(null)
      return { seconds, firstStart: cur.firstStart }
    },
    clearAll() {
      write(null)
    },
  }
}

export function useTimer() {
  const uid = useAuth().user!.uid
  return useMemo(() => createTimer(uid), [uid])
}

export function useTimerState() {
  const timer = useTimer()
  const snapshot = useSyncExternalStore(timer.subscribe, timer.snapshot, () => null)
  return useMemo(() => parseTimer(snapshot), [snapshot])
}

/** Re-render every second while a timer runs. */
export function useTick(active: boolean) {
  const [, set] = useState(0)
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => set((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [active])
}
