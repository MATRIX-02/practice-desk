import { describe, expect, it } from 'vitest'
import { applyAttempt, reviewId } from '../reviews'
import { recommend } from '../recommend'
import { buildReport } from '../reports'
import { buildSchedule } from '../schedule'
import { resolveTopic } from '../topics'
import { supplementalTasks, RECALL_PROMPTS, DESIGN_PROMPTS, PROJECT_EXERCISES, CODING_EXERCISES } from '../content'
import type { Attempt, Review, TaskState } from '../types'
import { tasks, taskById, templatePlan } from '../../test/fixtures'

const cd = taskById.get('d004-practice')!

function run(steps: { result: Attempt['result']; day: string; taskId?: string; reviewId?: string }[]) {
  let reviews: Review[] = []
  let states: Record<string, TaskState> = {}
  const attempts: Attempt[] = []
  steps.forEach((s, i) => {
    const task = taskById.get(s.taskId ?? 'd004-practice')!
    const out = applyAttempt({ attemptId: 'a' + i, task, input: { result: s.result, mistake: s.result === 'hint' ? 'Forgot HashSet.add returns false' : undefined }, today: s.day, now: i + 1, reviews, states })
    attempts.push(out.attempt)
    states = { ...states, ...out.taskStates }
    const m = new Map(reviews.map((r) => [r.id, r]))
    for (const r of out.reviews) m.set(r.id, r)
    reviews = [...m.values()]
  })
  return { reviews, states, attempts }
}

describe('reviews (acceptance tests 3 and 6)', () => {
  it('hint → Revisit and a retry two calendar days later', () => {
    const { reviews, states } = run([{ result: 'hint', day: '2026-12-24' }])
    expect(states['d004-practice'].status).toBe('revisit')
    expect(reviews).toHaveLength(1)
    expect(reviews[0]).toMatchObject({ stage: 'retry', dueDate: '2026-12-26', state: 'open', priorOutcome: 'hint', problemId: 'contains-duplicate' })
  })

  it('hint then independent: two attempts, one unique problem, one updated retry, no double credit', () => {
    const { reviews, states, attempts } = run([
      { result: 'hint', day: '2026-12-24' },
      { result: 'independent', day: '2026-12-26' },
    ])
    expect(attempts).toHaveLength(2)
    expect(new Set(attempts.map((a) => a.problemId)).size).toBe(1)
    const retries = reviews.filter((r) => r.stage === 'retry')
    expect(retries).toHaveLength(1)
    expect(retries[0]).toMatchObject({ state: 'resolved', resolvedLocalDate: '2026-12-26' })
    expect(states['d004-practice'].status).toBe('done')
    // Optional recall checks at 7 and 21 days after the original attempt
    const recalls = reviews.filter((r) => r.stage !== 'retry').map((r) => [r.stage, r.dueDate, r.optional])
    expect(recalls).toEqual([
      ['recall7', '2026-12-31', true],
      ['recall21', '2027-01-14', true],
    ])
    const report = buildReport({ today: '2026-12-26', window: { from: null, to: null }, workbookTasks: tasks, planTasks: tasks, allTasks: taskById, states, attempts, sessions: [], reviews, schedule: buildSchedule({ tasks, plan: templatePlan() }), templateDays: 240 })
    expect(report.curriculum.blocks).toEqual({ num: 1, den: 720 })
    expect(report.independentRate).toEqual({ num: 1, den: 1 })
    expect(report.firstAttempt).toEqual({ num: 0, den: 1 })
  })

  it('a same-day retry suggested twice creates only one review', () => {
    const { reviews } = run([
      { result: 'hint', day: '2026-12-24' },
      { result: 'solution', day: '2026-12-24' },
    ])
    expect(reviews.filter((r) => r.state === 'open')).toHaveLength(1)
    expect(reviews[0].id).toBe(reviewId('contains-duplicate', 'retry', '2026-12-26'))
  })

  it('an unsuccessful retry restarts the two-day interval', () => {
    const { reviews } = run([
      { result: 'hint', day: '2026-12-24' },
      { result: 'failed', day: '2026-12-26' },
    ])
    const open = reviews.filter((r) => r.state === 'open')
    expect(open).toHaveLength(1)
    expect(open[0].dueDate).toBe('2026-12-28')
    expect(open[0].originDate).toBe('2026-12-24')
    expect(reviews.find((r) => r.dueDate === '2026-12-26')!.state).toBe('superseded')
  })

  it('skips recall targets that already passed', () => {
    const { reviews } = run([
      { result: 'hint', day: '2026-12-24' },
      { result: 'independent', day: '2027-01-05' },
    ])
    expect(reviews.filter((r) => r.stage !== 'retry').map((r) => r.dueDate)).toEqual(['2027-01-14'])
  })

  it('an optional recall failure never reopens a completed task', () => {
    const first = run([
      { result: 'hint', day: '2026-12-24' },
      { result: 'independent', day: '2026-12-26' },
    ])
    const recall = first.reviews.find((r) => r.stage === 'recall7')!
    const out = applyAttempt({ attemptId: 'z', task: cd, input: { result: 'failed', reviewId: recall.id }, today: '2026-12-31', now: 99, reviews: first.reviews, states: first.states })
    expect(out.taskStates['d004-practice']).toBeUndefined()
    expect(out.reviews.find((r) => r.id === recall.id)!.state).toBe('resolved')
  })
})

describe('recommendations (§8 scenarios)', () => {
  const allTasks = [...tasks, ...supplementalTasks()]
  const base = { tasks: allTasks, states: {}, attempts: [] as Attempt[], reviews: [] as Review[] }

  it('"DSA only, hashing, 60 minutes" shows the due Contains Duplicate retry with its link and reason, no Spring Boot', () => {
    const { reviews, states, attempts } = run([{ result: 'hint', day: '2026-12-24' }])
    const r = recommend({ ...base, states, attempts, reviews, today: '2026-12-26', budget: 60, topics: ['DSA'], subtopics: ['Hashing'] })
    expect(r.items[0]).toMatchObject({ taskId: 'd004-practice', bucket: 'retry', minutes: 60 })
    expect(taskById.get(r.items[0].taskId)!.url).toBe('https://leetcode.com/problems/contains-duplicate/')
    expect(r.items[0].reason).toBe('You used a hint on Contains Duplicate 2 days ago. The retry is due today.')
    expect(r.totalMinutes).toBeLessThanOrEqual(60)
    expect(r.items.every((i) => allTasks.find((t) => t.id === i.taskId)!.topic === 'Data structures and algorithms')).toBe(true)
  })

  it('"Frontend system design, 90 minutes" pairs the 30-minute autocomplete lesson with a 60-minute related exercise', () => {
    // Day 173 (W3C combobox lesson + keyboard build) is already done, so the video lesson is next.
    const states: Record<string, TaskState> = { 'd173-lesson': { status: 'done', completedLocalDate: '2027-07-01' }, 'd173-build': { status: 'done', completedLocalDate: '2027-07-01' } }
    const r = recommend({ ...base, states, today: '2027-07-02', budget: 90, topics: ['Frontend system design'], subtopics: ['Caching and autocomplete'], levels: { 'React and TypeScript': 'comfortable' } })
    const ids = r.items.map((i) => i.taskId)
    expect(ids).toContain('d174-lesson')
    expect(r.totalMinutes).toBe(90)
    const lesson = taskById.get('d174-lesson')!
    expect(lesson.stopAt).toBe('Autocomplete\n32:16 to 52:16')
    const other = r.items.find((i) => i.taskId !== 'd174-lesson')!
    expect(other.minutes).toBe(60)
    expect(taskById.get(other.taskId)!.day).toBe(174)
  })

  it('adding Rust shows a content gap and never labels Java tasks as Rust', () => {
    const r = recommend({ ...base, today: '2026-12-24', budget: 60, topics: ['Rust'] })
    expect(r.items).toEqual([])
    expect(r.gaps[0].topic).toBe('Rust')
    expect(r.gaps[0].message).toMatch(/no seeded track/i)
    expect(r.gaps[0].outline!.length).toBeGreaterThan(0)
  })

  it('a 60-minute budget never produces more than 60 minutes, for any topic mix', () => {
    for (const budget of [15, 30, 45, 60, 75, 90, 120, 150]) {
      for (const topics of [[], ['Java'], ['DSA'], ['Spring Boot', 'SQL'], ['React']]) {
        const r = recommend({ ...base, today: '2027-02-01', budget, topics, levels: { Java: 'strong', 'SQL and databases': 'strong', 'Web fundamentals': 'strong' } })
        expect(r.totalMinutes).toBeLessThanOrEqual(budget)
      }
    }
  })

  it('shows the shortest valid alternative when nothing fits', () => {
    const r = recommend({ ...base, today: '2026-12-24', budget: 5, topics: ['DSA'], includeSupplemental: false })
    expect(r.items).toEqual([])
    expect(r.noFit).toMatchObject({ minutes: 60, extra: 55 })
  })

  it('replacing a task keeps pinned tasks untouched', () => {
    const r1 = recommend({ ...base, today: '2026-12-24', budget: 150, topics: ['Java'], pinned: ['d001-build'] })
    expect(r1.items[0]).toMatchObject({ taskId: 'd001-build', bucket: 'pinned' })
    const victim = r1.items[1].taskId
    const r2 = recommend({ ...base, today: '2026-12-24', budget: 150, topics: ['Java'], pinned: ['d001-build'], excludedTaskIds: [victim] })
    expect(r2.items[0].taskId).toBe('d001-build')
    expect(r2.items.map((i) => i.taskId)).not.toContain(victim)
  })

  it('respects prerequisites and lets the learner test out', () => {
    const r = recommend({ ...base, today: '2026-12-24', budget: 60, topics: ['Spring Boot'] })
    expect(r.items.filter((i) => taskById.get(i.taskId)?.topic === 'Spring Boot and backend')).toHaveLength(0)
    expect(r.blocked.map((b) => b.prereq)).toEqual(['Java', 'Web fundamentals', 'SQL and databases'])
    const r2 = recommend({ ...base, today: '2026-12-24', budget: 60, topics: ['Spring Boot'], waivers: { Java: true, 'Web fundamentals': true, 'SQL and databases': true } })
    expect(r2.items.length).toBeGreaterThan(0)
  })

  it('aliases resolve to catalog names', () => {
    for (const q of ['Springboot', 'Spring Boot', 'Java backend']) expect(resolveTopic(q)[0].topic).toBe('Spring Boot and backend')
    expect(resolveTopic('Rust')).toEqual([])
  })
})

describe('supplemental content', () => {
  it('has at least 12 recall prompts with rubric and source, and one exercise per practice mode', () => {
    expect(RECALL_PROMPTS.length).toBeGreaterThanOrEqual(12)
    for (const p of RECALL_PROMPTS) {
      expect(p.rubric.length).toBeGreaterThanOrEqual(3)
      expect(p.source.url).toMatch(/^https:\/\//)
    }
    expect(new Set(RECALL_PROMPTS.map((p) => p.topic)).size).toBeGreaterThanOrEqual(8)
    expect(DESIGN_PROMPTS.map((d) => d.topic).sort()).toEqual(['Backend system design', 'Frontend system design'])
    expect(PROJECT_EXERCISES.length).toBeGreaterThan(0)
    expect(CODING_EXERCISES.length).toBeGreaterThan(0)
  })
})

describe('report denominators', () => {
  it('a repeat of Two Sum increases attempts without increasing unique problems', () => {
    const attempts: Attempt[] = [
      { id: '1', taskId: 'd005-practice', problemId: 'two-sum', result: 'hint', localDate: '2026-12-25', createdAt: 1, kind: 'coding' },
      { id: '2', taskId: 'd011-practice', problemId: 'two-sum', result: 'independent', localDate: '2027-01-02', createdAt: 2, kind: 'coding' },
    ]
    const rep = buildReport({ today: '2027-01-02', window: { from: null, to: null }, workbookTasks: tasks, planTasks: tasks, allTasks: taskById, states: {}, attempts, sessions: [], reviews: [], schedule: buildSchedule({ tasks, plan: templatePlan() }), templateDays: 240 })
    const hashing = rep.patterns.find((p) => p.pattern === 'Hashing')!
    expect(hashing.attempts).toBe(2)
    expect(hashing.uniqueProblems).toBe(1)
    expect(rep.independentRate).toEqual({ num: 1, den: 1 })
    expect(rep.firstAttempt).toEqual({ num: 0, den: 1 })
    expect(rep.weakAreas[0]).toMatchObject({ verdict: false, sample: 2 })
  })

  it('a new account reports zeros with honest denominators', () => {
    const rep = buildReport({ today: '2026-12-24', window: { from: null, to: null }, workbookTasks: tasks, planTasks: tasks, allTasks: taskById, states: {}, attempts: [], sessions: [], reviews: [], schedule: buildSchedule({ tasks, plan: templatePlan() }), templateDays: 240 })
    expect(rep.curriculum).toEqual({ blocks: { num: 0, den: 720 }, days: { num: 0, den: 240 } })
    expect(rep.independentRate.den).toBe(0)
    expect(rep.studySeconds).toBe(0)
    expect(rep.consistency).toMatchObject({ current: 0, longest: 0, num: 0, den: 3 })
    expect(rep.recentMistakes).toEqual([])
  })

  it('study time sums sessions only, never checked tasks', () => {
    const states: Record<string, TaskState> = { 'd001-practice': { status: 'done', completedLocalDate: '2026-12-21' } }
    const rep = buildReport({ today: '2026-12-22', window: { from: null, to: null }, workbookTasks: tasks, planTasks: tasks, allTasks: taskById, states, attempts: [], sessions: [{ id: 's', taskId: 'd001-practice', seconds: 1500, localDate: '2026-12-21' }], reviews: [], schedule: buildSchedule({ tasks, plan: templatePlan() }), templateDays: 240 })
    expect(rep.studySeconds).toBe(1500)
    expect(rep.plannedMinutes).toBe(240 * 150)
  })
})
