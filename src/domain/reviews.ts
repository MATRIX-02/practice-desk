import { addDays } from './dates'
import { setStatus } from './status'
import type { Attempt, AttemptResult, DateKey, Review, Task, TaskState } from './types'

export const RESULT_LABEL: Record<AttemptResult, string> = {
  independent: 'Independent',
  hint: 'With hint',
  solution: 'Viewed solution',
  failed: 'Could not solve',
}

export const RETRY_DAYS = 2
export const RECALL_OFFSETS = [7, 21] as const

/** Reviews for one problem share a key: the LeetCode slug when there is one, else the original task. */
export function problemKey(task: Pick<Task, 'id' | 'problemSlug' | 'reviewOf'>): string {
  return task.problemSlug ?? task.reviewOf ?? task.id
}

/** Deterministic ID: two suggestions for the same problem, stage and date merge into one document. */
export function reviewId(key: string, stage: Review['stage'], due: DateKey): string {
  return `${key}--${stage}--${due}`
}

export interface AttemptInput {
  result: AttemptResult
  mistake?: string
  mistakeType?: string
  notes?: string
  approach?: string
  complexity?: string
  edgeCases?: string
  elapsedSec?: number
  kind?: Attempt['kind']
  rubric?: Record<string, boolean>
  /** The review being worked on, when the attempt comes from the Reviews queue. */
  reviewId?: string
}

export interface AttemptOutcome {
  attempt: Attempt
  taskStates: Record<string, TaskState>
  reviews: Review[]
}

/**
 * Apply the review rules (Website-Prompt.md §9) to a new attempt. Pure: returns the records to write.
 * - Hint, viewed solution or failure → task goes to Revisit and a retry is due in two calendar days.
 *   An unsuccessful retry restarts the interval; a retry for the same problem on the same date merges.
 * - Independent solve while a retry is open → close the required task, resolve the retry and add
 *   optional recall checks 7 and 21 days after the original attempt (skipping targets already passed).
 * - An optional recall review never reopens a completed task.
 */
export function applyAttempt(args: {
  attemptId: string
  task: Task
  input: AttemptInput
  today: DateKey
  now: number
  reviews: Review[]
  states: Record<string, TaskState | undefined>
  tasksById?: Map<string, Task>
}): AttemptOutcome {
  const { attemptId, task, input, today, now, reviews, states } = args
  const key = problemKey(task)
  const attempt: Attempt = {
    id: attemptId,
    taskId: task.id,
    problemId: key,
    result: input.result,
    hintUsed: input.result === 'hint',
    localDate: today,
    createdAt: now,
    kind: input.kind ?? (task.problemSlug ? 'coding' : 'project'),
    ...(input.mistake ? { mistake: input.mistake } : {}),
    ...(input.mistakeType ? { mistakeType: input.mistakeType } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    ...(input.approach ? { approach: input.approach } : {}),
    ...(input.complexity ? { complexity: input.complexity } : {}),
    ...(input.edgeCases ? { edgeCases: input.edgeCases } : {}),
    ...(input.elapsedSec ? { elapsedSec: Math.round(input.elapsedSec) } : {}),
    ...(input.rubric ? { rubric: input.rubric } : {}),
  }
  const mine = reviews.filter((r) => r.problemId === key)
  const openRetries = mine.filter((r) => r.state === 'open' && r.stage === 'retry')
  const working = input.reviewId ? mine.find((r) => r.id === input.reviewId) : undefined
  const fromOptionalRecall = !!working && working.stage !== 'retry'
  const outReviews: Review[] = []
  const taskStates: Record<string, TaskState> = {}
  const canonicalTaskId = openRetries[0]?.taskId ?? task.reviewOf ?? task.id
  const opId = attemptId

  if (input.result !== 'independent') {
    const due = addDays(today, RETRY_DAYS)
    const id = reviewId(key, 'retry', due)
    const originDate = openRetries[0]?.originDate ?? today
    for (const r of openRetries) if (r.id !== id) outReviews.push({ ...r, state: 'superseded', resolvedLocalDate: today })
    if (working && working.stage !== 'retry' && working.state === 'open') outReviews.push({ ...working, state: 'resolved', resolvedLocalDate: today })
    const existing = mine.find((r) => r.id === id)
    outReviews.push({
      ...(existing ?? {}),
      id,
      taskId: canonicalTaskId,
      problemId: key,
      topic: task.topic,
      stage: 'retry',
      dueDate: due,
      state: 'open',
      originDate,
      sourceAttemptId: attemptId,
      priorOutcome: input.result,
      optional: fromOptionalRecall,
      ...(input.mistake ? { mistake: input.mistake } : existing?.mistake ? { mistake: existing.mistake } : {}),
      ...(input.mistakeType ? { mistakeType: input.mistakeType } : existing?.mistakeType ? { mistakeType: existing.mistakeType } : {}),
    })
    if (!fromOptionalRecall) {
      taskStates[task.id] = setStatus(states[task.id], 'revisit', now, today, opId)
    }
    return { attempt, taskStates, reviews: outReviews }
  }

  // Independent solve
  if (working && working.stage !== 'retry') {
    if (working.state === 'open') outReviews.push({ ...working, state: 'resolved', resolvedLocalDate: today })
    return { attempt, taskStates, reviews: outReviews }
  }
  taskStates[task.id] = setStatus(states[task.id], 'done', now, today, opId)
  if (openRetries.length) {
    const origin = openRetries.map((r) => r.originDate ?? today).sort()[0]
    for (const r of openRetries) {
      outReviews.push({ ...r, state: 'resolved', resolvedLocalDate: today })
      if (r.taskId !== task.id && states[r.taskId]?.status === 'revisit') {
        taskStates[r.taskId] = setStatus(states[r.taskId], 'done', now, today, opId)
      }
    }
    for (const offset of RECALL_OFFSETS) {
      const due = addDays(origin, offset)
      if (due < today) continue // target passed: the next future target takes over
      const stage = offset === 7 ? 'recall7' : 'recall21'
      const id = reviewId(key, stage, due)
      if (outReviews.some((r) => r.id === id)) continue
      outReviews.push({
        id,
        taskId: canonicalTaskId,
        problemId: key,
        topic: task.topic,
        stage,
        dueDate: due,
        state: 'open',
        originDate: origin,
        sourceAttemptId: attemptId,
        priorOutcome: openRetries[0]?.priorOutcome,
        optional: true,
        ...(openRetries[0]?.mistake ? { mistake: openRetries[0].mistake } : {}),
      })
    }
  }
  return { attempt, taskStates, reviews: outReviews }
}

export type ReviewFilter = 'overdue' | 'today' | 'upcoming' | 'resolved'

export function reviewBucket(r: Review, today: DateKey): ReviewFilter {
  if (r.state !== 'open') return 'resolved'
  if (r.dueDate < today) return 'overdue'
  if (r.dueDate === today) return 'today'
  return 'upcoming'
}

export const STAGE_LABEL: Record<Review['stage'], string> = {
  practice: 'Extra practice',
  retry: 'Retry',
  recall7: 'Recall · day 7',
  recall21: 'Recall · day 21',
}
