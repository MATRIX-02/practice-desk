import { describe, expect, it } from 'vitest'
import { tasks, templatePlan } from '../../test/fixtures'
import { buildSchedule, pastDaysToFreeze, requiredOn } from '../schedule'
import { computeStreak } from '../streak'
import { journalDays } from '../journal'
import type { TaskState } from '../types'

const plan = templatePlan({ adaptive: true })
const today = '2026-12-21'
const tomorrow = '2026-12-22'
const finish = (n: number): Record<string, TaskState> => Object.fromEntries(tasks.slice(0, n).map(t => [t.id, { status: 'done', completedLocalDate: today }]))
describe('adaptive study schedule', () => {
  it('advances the finish date after an extra day without moving the current checklist or counting extra streak days', () => {
    const states = finish(6)
    const s = buildSchedule({ tasks, plan, today, states })
    expect(s.finishDate).toBe('2027-09-24')
    expect(requiredOn(s, today)).toEqual(tasks.slice(0, 3).map(t => t.id))
    expect(requiredOn(s, tomorrow)).toEqual(tasks.slice(6, 9).map(t => t.id))
    expect(computeStreak(s, states, today).current).toBe(1)
    expect(buildSchedule({ tasks, plan, today, states: finish(3) }).finishDate).toBe('2027-09-25')
  })
  it('carries overdue work inside the budget, respects rest days and keeps missed dates missed', () => {
    const s = buildSchedule({ tasks, plan, today: tomorrow, states: finish(2) })
    expect(s.dateOf.get(tasks[2].id)).toBe(tomorrow)
    expect(s.byDate.has('2026-12-27')).toBe(false)
    expect(s.finishDate! > '2027-09-25').toBe(true)
    const frozenDays = pastDaysToFreeze(s, tomorrow)
    const late = { ...finish(2), [tasks[2].id]: { status: 'done' as const, completedLocalDate: tomorrow } }
    const next = buildSchedule({ tasks, plan, today: tomorrow, states: late, frozenDays })
    expect(requiredOn(next, today)).toEqual(requiredOn(s, today))
    expect(computeStreak(next, late, tomorrow).completedOnTime).toBe(0)
    const future = [...next.byDate].filter(([d]) => d >= tomorrow).flatMap(([,ids]) => ids)
    expect(new Set(future).size).toBe(future.length)
  })
  it('reserves manual moves, skips pauses and gives a due retry priority', () => {
    const s = buildSchedule({ tasks, today, plan: { ...plan, pausedDates: [tomorrow] },
      states: { [tasks[1].id]: { status: 'todo', movedTo: '2026-12-24' } },
      reviews: [{ id: 'retry', stage: 'retry', taskId: tasks[5].id, dueDate: '2026-12-23', originDate: today, state: 'open' }] })
    expect(s.dateOf.get(tasks[1].id)).toBe('2026-12-24')
    expect(s.byDate.has(tomorrow)).toBe(false)
    expect(s.byDate.get('2026-12-23')?.[0]).toBe(tasks[5].id)
  })
  it('keeps the original pin in history and carries a missed pin forward only once', () => {
    const id = tasks[8].id
    const s = buildSchedule({ tasks, plan, today: tomorrow, states: { [id]: { status: 'todo', movedTo: today } } })
    expect(requiredOn(s, today)).toContain(id)
    expect(s.dateOf.get(id)! >= tomorrow).toBe(true)
    expect([...s.byDate].filter(([date, ids]) => date >= tomorrow && ids.includes(id))).toHaveLength(1)
  })
  it('does not grow a completed plan', () => {
    const s = buildSchedule({ tasks: tasks.slice(0, 3), plan, today: tomorrow, states: finish(3) })
    expect(s.finishDate).toBe(today)
    expect(s.byDate.has(tomorrow)).toBe(false)
  })
})

it('groups by the date of the activity and counts each completion once', () => {
  const id = tasks[0].id
  const days = journalDays(finish(1), [], [{ id: 's', taskId: id, seconds: 30, localDate: tomorrow }],
    [{ id: 'j', taskId: id, localDate: today, title: 'Task', topic: 'Java', kind: 'completion', createdAt: 1 }])
  expect(days.get(today)?.completed.size).toBe(1)
  expect(days.get(tomorrow)?.time.get(id)).toBe(30)
  expect(days.get(today)?.seconds).toBe(0)
})
