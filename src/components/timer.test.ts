import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTimer, elapsed } from './timer'

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

describe('Focus timer', () => {
  it('only counts active seconds and keeps the goal when resumed after navigation', () => {
    vi.useFakeTimers()
    const original = createTimer('learner')
    const firstStart = Date.now()
    original.start('a', 25)
    vi.advanceTimersByTime(40_000)
    original.pause('a')
    vi.advanceTimersByTime(10_000)
    const next = createTimer('learner')
    expect(elapsed(next.read())).toBe(40)
    next.start('a', 60)
    expect(next.read()?.goal).toBe(25)
    vi.advanceTimersByTime(5_000)
    expect(next.stop('a')).toEqual({ seconds: 45, firstStart })
    expect(original.stop('a')).toBeNull()
  })

  it('protects another account and an already active task', () => {
    const one = createTimer('one')
    const two = createTimer('two')
    one.start('a', 15)
    one.pause('a')
    one.start('b', 60)
    expect(one.stop('b')).toBeNull()
    expect(two.read()).toBeNull()
    two.start('a', 60)
    two.clearAll()
    expect(one.read()).toMatchObject({ goal: 15, taskId: 'a', startedAt: null })
  })
})
