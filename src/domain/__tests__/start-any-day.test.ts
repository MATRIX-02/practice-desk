import { describe, expect, it } from 'vitest'
import { buildSchedule, planWeek } from '../schedule'
import { reminderBody } from '../../pwa/useReminders'
import { tasks, templatePlan } from '../../test/fixtures'

describe('starting on any day', () => {
  it('a Wednesday start puts Day 1 on Wednesday, skips Sunday and keeps all 240 days', () => {
    const plan = templatePlan({ startDate: '2026-12-23' }) // Wednesday
    const s = buildSchedule({ tasks, plan })
    expect(s.byDate.get('2026-12-23')).toEqual(['d001-practice', 'd001-lesson', 'd001-build'])
    expect(s.byDate.has('2026-12-27')).toBe(false) // Sunday
    expect(s.byDate.get('2026-12-28')![0]).toBe('d005-practice')
    expect(s.studyDates).toHaveLength(240)
    expect(planWeek(plan, '2026-12-23')).toBe(1)
    expect(planWeek(plan, '2026-12-28')).toBe(2)
  })

  it('a Sunday start with Mon–Sat study days begins on Monday', () => {
    const s = buildSchedule({ tasks, plan: templatePlan({ startDate: '2026-12-20' }) })
    expect(s.byDate.has('2026-12-20')).toBe(false)
    expect(s.byDate.get('2026-12-21')![0]).toBe('d001-practice')
  })
})

describe('reminder text', () => {
  it('names tasks left and reviews due, and is empty when nothing is waiting', () => {
    expect(reminderBody(2, 1, true)).toBe('2 tasks left today · 1 review due')
    expect(reminderBody(1, 3, false)).toBe('1 task left today')
    expect(reminderBody(0, 0, true)).toBe('')
  })
})
