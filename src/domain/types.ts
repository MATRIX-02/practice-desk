// Shared domain types. Everything in src/domain is pure: no React, no Firebase.

export type BlockKind = 'practice' | 'lesson' | 'build'
export type TaskStatus = 'todo' | 'started' | 'revisit' | 'done'
export type DayStatus = TaskStatus
export type AttemptResult = 'independent' | 'hint' | 'solution' | 'failed'
export type DateKey = string // YYYY-MM-DD in the user's local calendar

/** One block as it appears in the bundled template. Text is preserved verbatim. */
export interface TemplateBlock {
  id: string
  kind: BlockKind
  title: string
  topic: string
  minutes: number
  url?: string
  stopAt?: string
  pattern?: string
  problemSlug?: string
  reviewOf?: string
}

export interface TemplateDay {
  id: string
  day: number
  week: number
  sourceDate: DateKey
  sourceStatus: string
  weekFocus: string
  blocks: TemplateBlock[]
}

export interface Template {
  schemaVersion: number
  templateId: string
  title: string
  source: string
  sheet: string
  startMonday: DateKey
  timezone: string
  studyDays: string[]
  project: string
  instructions: string
  topics: string[]
  days: TemplateDay[]
}

/** A schedulable unit: a template block, a custom resource, or a supplemental exercise. */
export interface Task {
  id: string
  origin: 'workbook' | 'custom' | 'supplemental'
  kind: BlockKind
  title: string
  topic: string // primary topic (after user override)
  catalogTopic: string // topic from the source
  minutes: number
  url?: string
  stopAt?: string
  pattern?: string
  problemSlug?: string
  reviewOf?: string
  day?: number
  week?: number
  order: number // position in the original plan; custom tasks sort after
  weekFocus?: string
  tags: string[]
}

/** Per-user mutable state for a task (users/{uid}/tasks/{taskId}). */
export interface TaskState {
  status: TaskStatus
  completedAt?: number | null
  completedLocalDate?: DateKey | null
  notes?: string
  solutionUrl?: string
  evidenceUrl?: string
  difficulty?: 'easy' | 'right' | 'hard' | null
  topicOverride?: string
  tags?: string[]
  movedTo?: DateKey | null
  movedFrom?: DateKey | null
  swap?: { resourceId: string; title: string; url?: string; boundary?: string; minutes: number } | null
  deferred?: boolean
  history?: { at: number; from: TaskStatus; to: TaskStatus; localDate: DateKey }[]
  outline?: string
  checklist?: Record<string, boolean>
  scratchpad?: string
  lastOpId?: string
  updatedAt?: number
}

export interface Attempt {
  id: string
  taskId: string
  problemId: string
  result: AttemptResult
  hintUsed?: boolean
  mistake?: string
  mistakeType?: string
  notes?: string
  approach?: string
  complexity?: string
  edgeCases?: string
  elapsedSec?: number
  localDate: DateKey
  createdAt: number
  kind?: 'coding' | 'recall' | 'design' | 'project'
  rubric?: Record<string, boolean>
}

export interface Session {
  id: string
  taskId: string
  startedAt?: number
  stoppedAt?: number
  seconds: number
  localDate: DateKey
}

export type ReviewStage = 'practice' | 'retry' | 'recall7' | 'recall21'
export interface Review {
  id: string
  taskId: string
  problemId?: string
  topic?: string
  stage: ReviewStage
  dueDate: DateKey
  state: 'open' | 'resolved' | 'superseded'
  originDate?: DateKey
  sourceAttemptId?: string
  mistake?: string
  mistakeType?: string
  priorOutcome?: AttemptResult
  optional?: boolean
  resolvedLocalDate?: DateKey
}

export interface Plan {
  adaptive?: boolean
  originalFinish?: DateKey
  id: string
  mode: 'template' | 'custom'
  name: string
  templateId: string
  templateVersion: number
  startDate: DateKey
  rebaseDate?: DateKey | null
  studyDays: number[] // 0 = Sunday … 6 = Saturday
  dailyMinutes: number
  timezone: string
  sundayOptional: boolean
  pausedDates: DateKey[]
  topics?: string[] // custom mode: primary topics included
  subtopics?: string[] // custom mode: optional subtopic filter within those topics
  goal?: string
  language?: string
  resourcePrefs?: string[]
  priorities?: Record<string, number>
}

export interface PlanDay {
  date: DateKey
  taskIds: string[]
  frozen?: boolean
  rest?: boolean
  note?: string
}

export interface CustomTopic {
  id: string
  name: string
  description?: string
  parent?: string
  prerequisites?: string[]
  language?: string
  targetDate?: DateKey
  weeklyMinutes?: number
  priority?: number
  state?: 'active' | 'paused' | 'archived'
  aliases?: string[]
}

export interface CustomResource {
  id: string
  title: string
  topic: string
  url?: string
  offline?: boolean
  format: 'video' | 'reading' | 'exercise' | 'course' | 'offline'
  boundary: string
  minutes: number
  outcome: string
}

export interface Profile {
  displayName?: string
  email?: string
  timezone: string
  activePlanId?: string
  theme?: 'light' | 'dark' | 'system'
  onboarded?: boolean
  repoUrl?: string
  levels?: Record<string, Level>
  waivers?: Record<string, boolean>
  preferences?: { github?: GitHubSyncPrefs } & Record<string, unknown>
  createdAt?: number
}

export type Level = 'new' | 'some' | 'comfortable' | 'strong'

// Evidence is append-only. Replacing a task's current link leaves older entries intact.
export interface JournalEntry {
  id: string
  kind: 'completion' | 'watched' | 'commit'
  taskId: string
  localDate: DateKey
  title: string
  topic: string
  boundary?: string
  url?: string
  files?: string[]
  message?: string
  createdAt: number
}

/** Auto-save to GitHub (Settings). The token itself never leaves the device. */
export interface GitHubSyncPrefs {
  enabled: boolean
  repo: string // owner/name
  layout: 'topic' | 'week'
}
