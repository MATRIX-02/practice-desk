import { describe, expect, it } from 'vitest'
import { buildSchedule, diffSchedules, pastDaysToFreeze, requiredOn, studyDayNumber } from '../schedule'
import { dayProgress, toggleTask } from '../status'
import { computeStreak } from '../streak'
import type { PlanDay, TaskState } from '../types'
import { template, tasks, taskById, templatePlan } from '../../test/fixtures'

const D4 = ['d004-practice', 'd004-lesson', 'd004-build']

describe('schedule', () => {
  it('reproduces every workbook date at 150 min, Mon–Sat from 21 Dec 2026', () => {
    const s = buildSchedule({ tasks, plan: templatePlan() })
    for (const d of template.days) {
      expect(s.byDate.get(d.sourceDate)).toEqual(d.blocks.map((b) => b.id))
    }
    expect(s.finishDate).toBe('2027-09-25')
    expect(studyDayNumber(s, '2026-12-24')).toBe(4)
  })

  it('shifts to the chosen Monday and keeps original order', () => {
    const s = buildSchedule({ tasks, plan: templatePlan({ startDate: '2027-01-04' }) })
    expect(s.byDate.get('2027-01-04')).toEqual(['d001-practice', 'd001-lesson', 'd001-build'])
    expect(s.byDate.has('2027-01-10')).toBe(false) // Sunday stays free
  })

  it('150 → 60 min after finishing two tasks keeps completions and only changes the future (scenario 3, acceptance 5)', () => {
    const plan = templatePlan()
    const states: Record<string, TaskState> = {
      'd001-practice': { status: 'done', completedLocalDate: '2026-12-21', notes: 'JDK 21.0.5' },
      'd001-lesson': { status: 'done', completedLocalDate: '2026-12-21' },
    }
    const today = '2026-12-22'
    const before = buildSchedule({ tasks, plan, states })
    const frozen: PlanDay[] = pastDaysToFreeze(before, today)
    expect(frozen.map((f) => f.date)).toEqual(['2026-12-21'])
    const inputSnapshot = JSON.stringify({ plan, states })
    const after = buildSchedule({ tasks, plan: { ...plan, dailyMinutes: 60, rebaseDate: today }, states, frozenDays: frozen })
    // Cancelling the preview must not have mutated anything.
    expect(JSON.stringify({ plan, states })).toBe(inputSnapshot)
    expect(requiredOn(after, '2026-12-21')).toEqual(['d001-practice', 'd001-lesson', 'd001-build'])
    // Every future day respects the 60-minute budget.
    for (const [date, ids] of after.byDate) {
      if (date < today) continue
      expect(ids.reduce((s, id) => s + taskById.get(id)!.minutes, 0)).toBeLessThanOrEqual(60)
    }
    const diff = diffSchedules(before, after, taskById, today)
    expect(diff.moved.length).toBeGreaterThan(0)
    expect(diff.pastChanged).toBe(false)
    expect(diff.newFinish! > diff.oldFinish!).toBe(true)
    expect(states['d001-practice'].status).toBe('done')
  })

  it('moving an overdue task freezes history so the missed day stays missed', () => {
    const plan = templatePlan()
    const today = '2026-12-23'
    const before = buildSchedule({ tasks, plan })
    const frozen = pastDaysToFreeze(before, today)
    const states: Record<string, TaskState> = { 'd001-build': { status: 'todo', movedTo: '2026-12-27' } }
    const after = buildSchedule({ tasks, plan, frozenDays: frozen, states })
    expect(requiredOn(after, '2026-12-21')).toContain('d001-build')
    expect(after.byDate.get('2026-12-27')).toEqual(['d001-build'])
    expect(after.byDate.get('2026-12-24')).toEqual(D4) // future untouched
  })
})

describe('day status (acceptance test 2)', () => {
  it('2 of 3 → Started, 3 of 3 → Done, undo → 2 of 3', () => {
    const now = Date.UTC(2026, 11, 24, 6)
    let states: Record<string, TaskState> = {}
    for (const id of D4.slice(0, 2)) states[id] = toggleTask(states[id], true, now, '2026-12-24', 'op-' + id)!.next
    expect(dayProgress(D4, states)).toEqual({ status: 'started', done: 2, total: 3 })
    const r = toggleTask(states['d004-build'], true, now, '2026-12-24', 'op3')!
    states = { ...states, 'd004-build': r.next }
    expect(dayProgress(D4, states)).toEqual({ status: 'done', done: 3, total: 3 })
    states = { ...states, 'd004-build': r.undo }
    expect(dayProgress(D4, states)).toMatchObject({ done: 2, total: 3 })
  })

  it('double check is idempotent and uncheck keeps history', () => {
    const a = toggleTask(undefined, true, 1, '2026-12-24', 'x')!.next
    expect(toggleTask(a, true, 2, '2026-12-24', 'y')).toBeNull()
    const b = toggleTask(a, false, 3, '2026-12-24', 'z')!.next
    expect(b.status).toBe('started')
    expect(b.completedLocalDate).toBeNull()
    expect(b.history).toHaveLength(2)
  })

  it('Revisit outranks Started; a deferred task stays incomplete', () => {
    const st: Record<string, TaskState> = { 'd004-practice': { status: 'revisit' }, 'd004-lesson': { status: 'done' }, 'd004-build': { status: 'todo', deferred: true } }
    expect(dayProgress(D4, st)).toEqual({ status: 'revisit', done: 1, total: 3 })
    expect(dayProgress(D4, {})).toEqual({ status: 'todo', done: 0, total: 3 })
  })
})

describe('streak (acceptance test 4)', () => {
  const plan = templatePlan()
  const s = buildSchedule({ tasks, plan })
  const complete = (dates: string[], when: (d: string) => string = (d) => d) => {
    const st: Record<string, TaskState> = {}
    for (const d of dates) for (const id of s.byDate.get(d)!) st[id] = { status: 'done', completedLocalDate: when(d) }
    return st
  }
  // Week 1: Mon 21 … Sat 26 Dec, Sun 27 rest, Mon 28, Tue 29
  const sat = '2026-12-26'
  const mon = '2026-12-28'
  const tue = '2026-12-29'
  const week1 = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', sat]

  it('completed Saturday + rest Sunday + completed Monday keeps the streak', () => {
    const st = complete([...week1, mon])
    expect(computeStreak(s, st, mon)).toMatchObject({ current: 7, longest: 7 })
  })

  it('a missed Tuesday stays visible until the day ends, then breaks after local midnight', () => {
    const st = complete([...week1, mon])
    expect(computeStreak(s, st, tue)).toMatchObject({ current: 7, pendingToday: true })
    expect(computeStreak(s, st, '2026-12-30').current).toBe(0)
    expect(computeStreak(s, st, '2026-12-30').longest).toBe(7)
  })

  it('late completion improves progress but never backdates the streak', () => {
    const st = complete([...week1, mon, tue], (d) => (d === tue ? '2026-12-30' : d))
    expect(computeStreak(s, st, '2026-12-30').current).toBe(0)
  })

  it('a new account starts at zero', () => {
    expect(computeStreak(s, {}, '2026-12-24')).toMatchObject({ current: 0, longest: 0 })
    expect(computeStreak(s, {}, '2026-12-01')).toMatchObject({ current: 0, longest: 0, endedScheduled: 0 })
  })
})
