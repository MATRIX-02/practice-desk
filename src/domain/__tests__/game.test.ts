import { describe, expect, it } from 'vitest'
import { nextRank, ownsWeapon, RANKS, rankFor, statsFrom, WEAPONS, weaponOf } from '../game'
import { STAGES } from '../power'
import type { BlockKind } from '../types'

describe('ranks', () => {
  it('changes on the level that earns it', () => {
    expect([1, 9, 10, 19, 20, 30, 40, 49, 50, 120].map((l) => rankFor(l).id)).toEqual(['E', 'E', 'D', 'D', 'C', 'B', 'A', 'A', 'S', 'S'])
    expect(nextRank(1)?.id).toBe('D')
    expect(nextRank(RANKS.at(-1)!.level)).toBeUndefined()
  })
})

describe('weapons', () => {
  const none = { beaten: 0, total: 10 }
  it('has one for every outfit, earned at the same level', () => {
    for (const s of STAGES) expect(weaponOf(s.id).level).toBe(s.level)
  })
  it('are earned by level, and the last one by beating every boss', () => {
    const at = (level: number, bosses = none) => WEAPONS.filter((w) => ownsWeapon(w, level, bosses)).map((w) => w.id)
    expect(at(1)).toEqual(['shortblade'])
    expect(at(39)).toEqual(['shortblade', 'dagger', 'longsword'])
    expect(at(99)).not.toContain('riftscythe')
    expect(at(1, { beaten: 10, total: 10 })).toEqual(['shortblade', 'riftscythe'])
    // A plan without a project has no boss to beat.
    expect(at(99, { beaten: 0, total: 0 })).not.toContain('riftscythe')
  })
})

describe('statsFrom', () => {
  const kinds: Record<string, BlockKind> = { p1: 'practice', p2: 'practice', l1: 'lesson', b1: 'build', old: 'practice' }
  const taskById = new Map(Object.entries(kinds).map(([id, kind]) => [id, { kind }]))
  const planTasks = ['p1', 'p2', 'l1', 'b1'].map((id) => ({ id, kind: kinds[id] }))
  it('counts only what was really done', () => {
    const stats = statsFrom({
      planTasks,
      taskById,
      states: { p1: { status: 'done' }, p2: { status: 'started' }, l1: { status: 'done' }, old: { status: 'done' }, gone: { status: 'done' } },
      reviews: [{ state: 'resolved' }, { state: 'open' }],
      attempts: [{ problemId: 'a', result: 'independent' }, { problemId: 'a', result: 'independent' }, { problemId: 'b', result: 'hint' }],
      longestStreak: 6,
    })
    expect(Object.fromEntries(stats.map((s) => [s.id, s.value]))).toEqual({ power: 2, insight: 1, craft: 0, mastery: 1, recall: 1, grit: 6 })
    expect(Object.fromEntries(stats.map((s) => [s.id, s.of]))).toMatchObject({ power: 2, insight: 1, craft: 1, mastery: undefined })
  })
  it('starts at nothing', () => {
    expect(statsFrom({ planTasks, taskById, states: {}, reviews: [], attempts: [], longestStreak: 0 }).every((s) => s.value === 0)).toBe(true)
  })
})
