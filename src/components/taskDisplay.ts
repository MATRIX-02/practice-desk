import { parseBoundary, problemName, resourceHost, titleLines, type Boundary } from '../domain/curriculum'
import type { Task, TaskState } from '../domain/types'

export interface TaskView {
  heading: string
  lines: string[]
  url?: string
  host: string | null
  boundary: Boundary | null
  swapped: boolean
  requirement: string
  kindLabel: string
  actionLabel: string
  isCoding: boolean
}

const KIND_LABEL = { practice: 'Practice', lesson: 'Lesson', build: 'Build' } as const

/** How a task is shown. Original text is preserved: lines are only arranged, never rewritten. */
export function viewTask(t: Task, s?: TaskState): TaskView {
  const swap = s?.swap
  const url = swap ? swap.url : t.url
  const host = resourceHost(url)
  const isCoding = !!t.problemSlug || t.id.startsWith('s-code')
  let heading: string
  let lines: string[]
  if (t.problemSlug) {
    heading = problemName(t)
    lines = t.title.split('\n').slice(0, -1)
  } else {
    const tl = titleLines(t.title)
    heading = tl.head
    lines = tl.rest
  }
  if (swap) {
    heading = swap.title
    lines = [`Swapped from: ${t.title.replace(/\n/g, ' · ')}`]
  }
  const boundary = parseBoundary(swap ? swap.boundary : t.stopAt)
  let requirement: string
  if (t.kind === 'build') requirement = t.origin === 'workbook' ? 'Confirm the output matches the instruction, then check it. Attaching a commit is optional.' : 'Meet every acceptance criterion, then check it.'
  else if (t.kind === 'lesson') requirement = 'Save a note or mark the lesson complete.'
  else if (isCoding) requirement = 'Save the outcome (independent, hint, solution or not solved), then check the task.'
  else requirement = 'Finish the exercise and check it.'
  let actionLabel = 'Open resource'
  if (host?.includes('leetcode')) actionLabel = 'Open on LeetCode'
  else if (host?.includes('youtube')) actionLabel = boundary?.range ? `Play from ${boundary.range.startText}` : 'Open video'
  else if (t.kind === 'lesson') actionLabel = 'Open reading'
  return { heading, lines, url, host, boundary, swapped: !!swap, requirement, kindLabel: KIND_LABEL[t.kind], actionLabel, isCoding }
}
