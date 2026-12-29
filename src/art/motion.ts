import { useSyncExternalStore } from 'react'

// Whether the pictures move by themselves. The learner can stop them, and the choice is remembered.

const KEY = 'pd:scene-paused'
let paused = false
try {
  paused = localStorage.getItem(KEY) === '1'
} catch {
  /* storage unavailable */
}
const show = () => {
  document.documentElement.dataset.still = String(paused)
}
show()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const useStill = () => useSyncExternalStore(subscribe, () => paused)

export function setStill(on: boolean) {
  paused = on
  show()
  listeners.forEach((l) => l())
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* storage unavailable */
  }
}
