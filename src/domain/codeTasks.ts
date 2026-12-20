import type { Task } from './types'

// Which tasks involve writing code (and therefore get the code workspace and GitHub auto-save).
// Lessons, recall, system design, interview prep and writing tasks do not.

const CODE_TOPICS = new Set([
  'Java',
  'Data structures and algorithms',
  'React and TypeScript',
  'Spring Boot and backend',
  'SQL and databases',
  'Testing',
  'Agentic AI',
  'Low-level design',
  'Web fundamentals',
  'DevOps and cloud',
])
const DESIGN_TOPICS = new Set(['Frontend system design', 'Backend system design'])

/** Starts with a verb that produces prose, a diagram, a talk or a number rather than code. */
const NON_CODE = /^(draw|sketch|summari[sz]e|list|explain|estimate|calculate|compare|read|record|rate|note|plan|outline|describe|review|watch|install|check|answer|prepare|schedule|time yourself|mock|pitch|tell|rehearse|apply|document|trace|predict|report|demo|design|specify|present|map|tailor|draft|choose|update your|polish your|write down|write a short|write a \d+-step|write \d+ (?:sentences|bullets|lines|experience|project)|write (?:a |an )?(?:story|summary|plan|note|post|answer|checklist|readme section))/i
/** Hands-on code even when the sentence starts with "check", "read" or "calculate". */
const STRONG = /\b(tests?|fix|implement|sum|print|returns?|select|alias|query|method|class|function|deduplicate|extract|refactor|endpoint|controller)\b/i
/** Signals hands-on code in system-design topics. */
const CODE_SIGNAL = /\b(implement|code|component|hook|function|class|endpoint|controller|repository|unit test|tests?|build (?:a|one)|refactor|fix|deduplicate|typescript|react|java|sql|query|api|cache|counter|table)\b/i

export function isCodeTask(t: Pick<Task, 'id' | 'kind' | 'topic' | 'title' | 'problemSlug' | 'origin'>): boolean {
  if (t.kind === 'lesson') return false
  if (t.problemSlug || t.id.startsWith('s-code') || t.id.startsWith('s-project')) return true
  if (t.origin === 'supplemental') return false
  const text = t.title.replace(/\n/g, ' ').trim()
  const prose = NON_CODE.test(text)
  if (CODE_TOPICS.has(t.topic)) return !prose || STRONG.test(text)
  if (DESIGN_TOPICS.has(t.topic)) return !prose && CODE_SIGNAL.test(text)
  return false
}
