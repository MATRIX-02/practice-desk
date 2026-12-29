import { describe, expect, it } from 'vitest'
import { AURAS, auraFor, levelFor, nextAura, nextStage, stageFor, totalXp, xpAtLevel } from '../power'

const tasks = new Map([['a', { minutes: 60 }], ['b', { minutes: 45 }]])

describe('totalXp', () => {
  it('counts finished minutes, full days and problems solved alone', () => {
    const states = { a: { status: 'done' as const }, b: { status: 'started' as const }, gone: { status: 'done' as const } }
    const attempts = [
      { result: 'independent' as const, problemId: 'p' },
      { result: 'independent' as const, problemId: 'p' },
      { result: 'hint' as const, problemId: 'q' },
    ]
    expect(totalXp(tasks, states, attempts, 1)).toBe(60 + 20 + 10)
    expect(totalXp(tasks, {}, [], 0)).toBe(0)
  })
})

describe('levels', () => {
  it('starts each level exactly at its threshold', () => {
    for (let n = 1; n < 80; n++) {
      expect(levelFor(xpAtLevel(n))).toMatchObject({ level: n, into: 0 })
      const last = levelFor(xpAtLevel(n + 1) - 1)
      expect(last.level).toBe(n)
      expect(last.into).toBe(last.need - 1)
    }
  })
  it('names the outfit for a level and the next one', () => {
    expect([1, 9, 10, 25, 50, 99].map((l) => stageFor(l).id)).toEqual([1, 1, 2, 3, 4, 4])
    expect(nextStage(9)?.level).toBe(10)
    expect(nextStage(50)).toBeUndefined()
  })
})

describe('aura', () => {
  it('changes on the day a tier is reached', () => {
    expect([0, 1, 2, 3, 7, 13, 14, 30, 200].map((s) => auraFor(s).id)).toEqual(['none', 'spark', 'spark', 'flame', 'gold', 'gold', 'blue', 'storm', 'storm'])
    expect(nextAura(3)?.from).toBe(7)
    expect(nextAura(AURAS.at(-1)!.from)).toBeUndefined()
  })
})
