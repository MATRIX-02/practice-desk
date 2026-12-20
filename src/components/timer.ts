import { useEffect, useState, useSyncExternalStore } from 'react'

// One optional study timer at a time, persisted per user so a refresh does not lose it.
// A timer never completes a task: stopping it only offers to log a study session.

export interface TimerState {
  taskId: string
  startedAt: number | null // running since (epoch ms) or null when paused
  accumulated: number // seconds before the current run
  firstStart: number
}

const KEY = 'pd:timer'
const listeners = new Set<() => void>()
let cache: TimerState | null | undefined

function read(): TimerState | null {
  if (cache !== undefined) return cache
  try {
    cache = JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    cache = null
  }
  return cache ?? null
}

function write(s: TimerState | null) {
  cache = s
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      cache = undefined
      listeners.forEach((l) => l())
    }
  })
}

export const timer = {
  start(taskId: string) {
    const cur = read()
    if (cur && cur.taskId === taskId) {
      if (!cur.startedAt) write({ ...cur, startedAt: Date.now() })
      return
    }
    write({ taskId, startedAt: Date.now(), accumulated: 0, firstStart: Date.now() })
  },
  pause() {
    const cur = read()
    if (cur?.startedAt) write({ ...cur, accumulated: cur.accumulated + (Date.now() - cur.startedAt) / 1000, startedAt: null })
  },
  /** Stop and return the elapsed seconds; the caller decides whether to log a session. */
  stop(): { taskId: string; seconds: number; firstStart: number } | null {
    const cur = read()
    if (!cur) return null
    const seconds = cur.accumulated + (cur.startedAt ? (Date.now() - cur.startedAt) / 1000 : 0)
    write(null)
    return { taskId: cur.taskId, seconds, firstStart: cur.firstStart }
  },
  discard() {
    write(null)
  },
  clearAll() {
    write(null)
  },
}

export function elapsed(s: TimerState | null, now = Date.now()): number {
  if (!s) return 0
  return s.accumulated + (s.startedAt ? (now - s.startedAt) / 1000 : 0)
}

export function useTimerState(): TimerState | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
    () => null,
  )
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
