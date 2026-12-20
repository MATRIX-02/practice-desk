import { diffDays, formatDate, relativeDays } from './dates'
import { problemName, titleLines } from './curriculum'
import { RESULT_LABEL } from './reviews'
import { prereqStatus, resolveTopic, taskSubtopic, CATALOG_TOPICS, type PrereqStatus } from './topics'
import type { Attempt, CustomResource, CustomTopic, DateKey, Level, Review, Task, TaskState } from './types'

export type Bucket = 'pinned' | 'retry' | 'recall' | 'unfinished' | 'weak' | 'new' | 'paired'

export interface RecItem {
  taskId: string
  minutes: number
  bucket: Bucket
  reason: string
  /** Same-topic candidates that fit in this slot, best first. */
  alternatives: string[]
  reviewId?: string
}

export interface RecGap {
  topic: string
  message: string
  diagnostic?: string
  outline?: string[]
}

export interface RecResult {
  items: RecItem[]
  totalMinutes: number
  budget: number
  blocked: PrereqStatus[]
  gaps: RecGap[]
  /** When nothing fits: the shortest valid task and how many extra minutes it needs. */
  noFit?: { taskId: string; minutes: number; extra: number }
}

export interface RecommendInput {
  today: DateKey
  budget: number
  /** Primary topics to draw from. Empty = every active topic. */
  topics: string[]
  /** Optional subtopics (DSA patterns or week focuses). */
  subtopics?: string[]
  tasks: Task[]
  states: Record<string, TaskState | undefined>
  attempts: Attempt[]
  reviews: Review[]
  /** Current home date per task, for overdue detection. */
  scheduledDate?: Map<string, DateKey>
  levels?: Record<string, Level | undefined>
  waivers?: Record<string, boolean | undefined>
  customTopics?: CustomTopic[]
  customResources?: CustomResource[]
  /** Paused or archived topics, plus anything the user excluded. */
  excludedTopics?: string[]
  /** Tasks skipped or replaced in this session. */
  excludedTaskIds?: string[]
  pinned?: string[]
  priorities?: Record<string, number>
  kinds?: Task['kind'][]
  includeSupplemental?: boolean
}

interface Candidate {
  task: Task
  bucket: Bucket
  reason: string
  rank: number
  reviewId?: string
}

/**
 * Explainable, deterministic recommendations (Website-Prompt.md §8). Pure: no I/O and no AI.
 * Order: pinned → due assisted retries → due recall checks → unfinished work → weak areas → new material.
 * Ties break on topic priority, then the topic practised least recently, then original plan order.
 * Never exceeds the budget and never splits a task (no invented timestamps).
 */
export function recommend(input: RecommendInput): RecResult {
  const { today, budget, tasks, states, attempts, reviews } = input
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const excludedTopics = new Set(input.excludedTopics ?? [])
  const excludedIds = new Set(input.excludedTaskIds ?? [])
  const pinned = (input.pinned ?? []).filter((id) => byId.has(id))
  const custom = input.customTopics ?? []

  // Resolve selection (aliases allowed) and detect gaps.
  const gaps: RecGap[] = []
  const selected = new Set<string>()
  for (const raw of input.topics) {
    const matches = resolveTopic(raw, custom)
    if (matches.length === 0) {
      gaps.push(contentGap(raw))
      continue
    }
    for (const m of matches) selected.add(m.topic)
  }
  const topicHasContent = (topic: string) => tasks.some((t) => t.topic === topic) || (input.customResources ?? []).some((r) => r.topic === topic)
  for (const t of [...selected]) {
    if (!topicHasContent(t)) {
      gaps.push(contentGap(t))
      selected.delete(t)
    }
  }
  const anyTopic = input.topics.length === 0
  if (!anyTopic && selected.size === 0) {
    return { items: [], totalMinutes: 0, budget, blocked: [], gaps }
  }
  const subtopics = new Set(input.subtopics ?? [])

  // Prerequisites per topic.
  const completedByTopic: Record<string, number> = {}
  for (const t of tasks) if (states[t.id]?.status === 'done') completedByTopic[t.topic] = (completedByTopic[t.topic] ?? 0) + 1
  const blocked: PrereqStatus[] = []
  const topicOk = new Map<string, boolean>()
  const checkTopic = (topic: string) => {
    if (topicOk.has(topic)) return topicOk.get(topic)!
    const st = prereqStatus(topic, completedByTopic, input.levels, input.waivers, custom)
    const unmet = st.filter((s) => !s.met)
    // Already started the topic? Then the learner has effectively moved past the gate.
    const started = (completedByTopic[topic] ?? 0) > 0
    const ok = unmet.length === 0 || started
    if (!ok && (anyTopic ? false : selected.has(topic))) blocked.push(...unmet)
    topicOk.set(topic, ok)
    return ok
  }

  const latestAttempt = new Map<string, Attempt>()
  for (const a of [...attempts].sort((x, y) => x.createdAt - y.createdAt)) latestAttempt.set(a.problemId, a)
  const lastPractised = new Map<string, DateKey>()
  for (const a of attempts) {
    const t = byId.get(a.taskId)
    if (t && (lastPractised.get(t.topic) ?? '') < a.localDate) lastPractised.set(t.topic, a.localDate)
  }
  for (const t of tasks) {
    const d = states[t.id]?.completedLocalDate
    if (d && (lastPractised.get(t.topic) ?? '') < d) lastPractised.set(t.topic, d)
  }

  const inScope = (t: Task) => {
    if (excludedTopics.has(t.topic) || excludedIds.has(t.id)) return false
    if (!anyTopic && !selected.has(t.topic)) return false
    if (subtopics.size && !subtopics.has(taskSubtopic(t) ?? '')) return false
    if (input.kinds?.length && !input.kinds.includes(t.kind)) return false
    if (t.origin === 'supplemental' && input.includeSupplemental === false) return false
    // Accessible resource: a URL, a build instruction, or an explicitly offline exercise.
    if (t.kind !== 'build' && !t.url && t.origin === 'workbook') return false
    return true
  }

  const used = new Set<string>()
  const problemsUsed = new Set<string>()
  const cands: Candidate[] = []
  const push = (c: Candidate) => {
    if (used.has(c.task.id)) return
    if (c.task.problemSlug && problemsUsed.has(c.task.problemSlug)) return
    used.add(c.task.id)
    if (c.task.problemSlug) problemsUsed.add(c.task.problemSlug)
    cands.push(c)
  }

  // Pinned tasks first, untouched by replace/skip of other items.
  pinned.forEach((id, i) => push({ task: byId.get(id)!, bucket: 'pinned', reason: 'Pinned by you.', rank: i }))

  // 1. Due assisted retries, then due optional recall checks.
  const due = reviews.filter((r) => r.state === 'open' && r.dueDate <= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  for (const r of due) {
    const t = byId.get(r.taskId)
    if (!t || !inScope(t)) continue
    const attempt = attempts.find((a) => a.id === r.sourceAttemptId)
    const when = attempt ? relativeDays(attempt.localDate, today) : r.originDate ? relativeDays(r.originDate, today) : 'recently'
    const name = problemName(t)
    const outcome = r.priorOutcome
    const verb = outcome === 'hint' ? 'used a hint on' : outcome === 'solution' ? 'viewed the solution for' : outcome === 'failed' ? 'could not solve' : 'practised'
    if (r.stage === 'practice') {
      push({ task: t, bucket: 'recall', reviewId: r.id, rank: 1, reason: 'You marked this task too hard. Try it again without help.' })
    } else if (r.stage === 'retry') {
      push({ task: t, bucket: 'retry', reviewId: r.id, rank: 0, reason: `You ${verb} ${name} ${when}. The retry is ${r.dueDate < today ? 'overdue since ' + formatDate(r.dueDate, 'weekday') : 'due today'}.` })
    } else {
      push({ task: t, bucket: 'recall', reviewId: r.id, rank: 1, reason: `Optional recall check for ${name}, ${diffDays(r.dueDate, r.originDate ?? r.dueDate)} days after the original attempt.` })
    }
  }

  // 2. Unfinished work in scope (started, revisit, or scheduled in the past and open).
  const pool = tasks.filter(inScope).filter((t) => checkTopic(t.topic))
  const unfinished = pool
    .filter((t) => {
      const s = states[t.id]
      if (s?.status === 'done') return false
      if (s?.status === 'started' || s?.status === 'revisit') return true
      const d = input.scheduledDate?.get(t.id)
      return !!d && d < today
    })
    .sort((a, b) => a.order - b.order)
  for (const t of unfinished) {
    const s = states[t.id]
    const d = input.scheduledDate?.get(t.id)
    const reason =
      s?.status === 'revisit'
        ? `Marked Revisit${s.history?.length ? ' on ' + formatDate(s.history[s.history.length - 1].localDate, 'weekday') : ''} and not yet closed.`
        : s?.status === 'started'
          ? `Started${s.history?.length ? ' on ' + formatDate(s.history[s.history.length - 1].localDate, 'weekday') : ''} and not finished.`
          : `Scheduled for ${formatDate(d!, 'weekday')} and still open.`
    push({ task: t, bucket: 'unfinished', rank: 2, reason })
  }

  // 3. Weak areas: subtopics where the latest outcome on some problem needed help.
  const weakStats = new Map<string, { help: number; total: number }>()
  for (const a of latestAttempt.values()) {
    const t = byId.get(a.taskId)
    if (!t) continue
    const key = taskSubtopic(t) ?? t.topic
    const s = weakStats.get(key) ?? { help: 0, total: 0 }
    s.total++
    if (a.result !== 'independent') s.help++
    weakStats.set(key, s)
  }
  const weakKeys = [...weakStats.entries()].filter(([, s]) => s.help > 0).sort((a, b) => b[1].help / b[1].total - a[1].help / a[1].total)
  for (const [key, s] of weakKeys) {
    const fresh = pool
      .filter((t) => (taskSubtopic(t) ?? t.topic) === key && states[t.id]?.status !== 'done' && !(t.problemSlug && latestAttempt.has(t.problemSlug)))
      .sort((a, b) => a.order - b.order)
    const t = fresh[0]
    if (t) push({ task: t, bucket: 'weak', rank: 3, reason: `You needed help on ${s.help} of ${s.total} ${key} problem${s.total === 1 ? '' : 's'} (latest attempts). This is a fresh one.` })
  }

  // 4. New material, ordered by priority, least-recently-practised topic, then plan order.
  const prio = input.priorities ?? {}
  const fresh = pool
    .filter((t) => !states[t.id] || states[t.id]!.status === 'todo')
    .sort((a, b) => {
      const pa = prio[a.topic] ?? 0
      const pb = prio[b.topic] ?? 0
      if (pa !== pb) return pb - pa
      if (a.topic !== b.topic) {
        const la = lastPractised.get(a.topic) ?? ''
        const lb = lastPractised.get(b.topic) ?? ''
        if (la !== lb) return la.localeCompare(lb)
      }
      return a.order - b.order
    })
  for (const t of fresh) {
    push({ task: t, bucket: 'new', rank: 4, reason: newReason(t) })
  }

  // Fill the budget in candidate order, pairing companions from the same study day.
  const items: RecItem[] = []
  let remaining = budget
  const chosen = new Set<string>()
  const add = (c: Candidate) => {
    items.push({ taskId: c.task.id, minutes: c.task.minutes, bucket: c.bucket, reason: c.reason, alternatives: [], reviewId: c.reviewId })
    chosen.add(c.task.id)
    remaining -= c.task.minutes
  }
  for (const c of cands) {
    if (chosen.has(c.task.id) || c.task.minutes > remaining) continue
    add(c)
    if (c.task.origin === 'workbook' && c.task.day !== undefined && (c.task.kind === 'lesson' || c.task.kind === 'practice')) {
      const companions = cands.filter(
        (o) => !chosen.has(o.task.id) && o.task.day === c.task.day && o.task.kind !== c.task.kind && o.task.topic === c.task.topic && o.task.minutes <= remaining && o.bucket !== 'pinned',
      )
      const comp = companions.sort((a, b) => a.task.order - b.task.order)[0]
      if (comp) add({ ...comp, bucket: 'paired', reason: `Related ${comp.task.kind === 'lesson' ? 'lesson' : 'exercise'} from the same workbook day as "${titleLines(c.task.title).head}".` })
    }
    if (remaining <= 0) break
  }
  // Alternatives: other in-scope candidates of the same topic that fit in the slot.
  for (const it of items) {
    if (it.bucket === 'pinned') continue
    const t = byId.get(it.taskId)!
    it.alternatives = cands
      .filter((c) => !chosen.has(c.task.id) && c.task.minutes <= it.minutes + remaining && c.task.topic === t.topic)
      .slice(0, 3)
      .map((c) => c.task.id)
  }
  const totalMinutes = items.reduce((s, i) => s + i.minutes, 0)
  let noFit: RecResult['noFit']
  if (items.length === 0 && cands.length) {
    const shortest = [...cands].sort((a, b) => a.task.minutes - b.task.minutes || a.rank - b.rank)[0]
    noFit = { taskId: shortest.task.id, minutes: shortest.task.minutes, extra: shortest.task.minutes - budget }
  }
  return { items, totalMinutes, budget, blocked: dedupeBlocked(blocked), gaps, noFit }
}

function dedupeBlocked(b: PrereqStatus[]): PrereqStatus[] {
  const seen = new Set<string>()
  return b.filter((x) => {
    const k = x.topic + '>' + x.prereq
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

function newReason(t: Task): string {
  if (t.origin === 'supplemental') return `Supplemental ${t.tags[0] ?? 'exercise'} for ${t.topic}: not part of the workbook.`
  if (t.origin === 'custom') return `Your resource for ${t.topic}.`
  const where = t.week ? `Week ${t.week}, Day ${t.day}` : ''
  if (t.problemSlug && t.reviewOf) return `Planned repeat of ${problemName(t)} (${where}).`
  if (t.problemSlug) return `Next ${t.pattern ?? 'coding'} problem in plan order (${where}).`
  if (t.kind === 'build') return `Next project step for the purchase approval app (${where}${t.weekFocus ? ', ' + t.weekFocus : ''}).`
  if (t.kind === 'lesson') return `Next ${t.topic} lesson in plan order (${where}).`
  return `Next ${t.topic} practice in plan order (${where}).`
}

/** Honest gap for a topic without seeded content. Outline is generic and labelled as unsourced. */
export function contentGap(topic: string): RecGap {
  const name = topic.trim()
  return {
    topic: name,
    message: `There is no seeded track or validated resource for ${name}. Practice Desk will not invent course links. Add a real resource to start a track.`,
    diagnostic: `Without looking anything up, write down what you already know about ${name}: one thing it is used for, one program or task you could build with it today, and the first concept you would need to learn next. Rate your confidence 1–5.`,
    outline: [
      `Install the ${name} toolchain and run a hello-world program`,
      'Core syntax: types, functions and control flow',
      'Standard collections and error handling',
      `Rebuild one small purchase-approval step (sum three fictional request amounts) in ${name}`,
      'Write tests for that step',
    ],
  }
}

/** Is the name a seeded catalog topic (exact name, short name or alias)? */
export function isSeeded(topic: string): boolean {
  return resolveTopic(topic).some((m) => (CATALOG_TOPICS as readonly string[]).includes(m.topic))
}

export function bucketLabel(b: Bucket): string {
  return { pinned: 'Pinned', retry: 'Retry due', recall: 'Recall', unfinished: 'Unfinished', weak: 'Weak area', new: 'New', paired: 'Paired' }[b]
}

export { RESULT_LABEL }
