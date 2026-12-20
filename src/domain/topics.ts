import type { CustomTopic, Level, Task } from './types'

/** Exact catalog names from the template. Used internally everywhere. */
export const CATALOG_TOPICS = [
  'Java',
  'Data structures and algorithms',
  'Frontend system design',
  'React and TypeScript',
  'Testing',
  'SQL and databases',
  'Spring Boot and backend',
  'Web fundamentals',
  'Backend system design',
  'DevOps and cloud',
  'Interview preparation',
  'Low-level design',
  'Agentic AI',
] as const

export type CatalogTopic = (typeof CATALOG_TOPICS)[number]

export const SHORT_TOPIC: Record<string, string> = {
  Java: 'Java',
  'Data structures and algorithms': 'DSA',
  'Frontend system design': 'Frontend design',
  'React and TypeScript': 'React',
  Testing: 'Testing',
  'SQL and databases': 'SQL',
  'Spring Boot and backend': 'Spring Boot',
  'Web fundamentals': 'Web',
  'Backend system design': 'Backend design',
  'DevOps and cloud': 'DevOps',
  'Interview preparation': 'Interviews',
  'Low-level design': 'LLD',
  'Agentic AI': 'Agentic AI',
}

/** Seeded skill names and aliases → catalog topic (and optional subtopic). */
const ALIASES: [string, CatalogTopic, string?][] = [
  ['java', 'Java'],
  ['core java', 'Java'],
  ['java collections', 'Java', 'Collections and hashing'],
  ['collections', 'Java', 'Collections and hashing'],
  ['dsa', 'Data structures and algorithms'],
  ['dsa patterns', 'Data structures and algorithms'],
  ['algorithms', 'Data structures and algorithms'],
  ['data structures', 'Data structures and algorithms'],
  ['leetcode', 'Data structures and algorithms'],
  ['hashing', 'Data structures and algorithms', 'Hashing'],
  ['sql', 'SQL and databases'],
  ['postgres', 'SQL and databases'],
  ['postgresql', 'SQL and databases'],
  ['databases', 'SQL and databases'],
  ['spring boot', 'Spring Boot and backend'],
  ['springboot', 'Spring Boot and backend'],
  ['spring', 'Spring Boot and backend'],
  ['java backend', 'Spring Boot and backend'],
  ['backend', 'Spring Boot and backend'],
  ['jpa', 'Spring Boot and backend', 'JPA and migrations'],
  ['rest', 'Spring Boot and backend'],
  ['react', 'React and TypeScript'],
  ['typescript', 'React and TypeScript'],
  ['frontend', 'React and TypeScript'],
  ['frontend system design', 'Frontend system design'],
  ['fe system design', 'Frontend system design'],
  ['backend system design', 'Backend system design'],
  ['system design', 'Backend system design'],
  ['low-level design', 'Low-level design'],
  ['low level design', 'Low-level design'],
  ['lld', 'Low-level design'],
  ['ood', 'Low-level design'],
  ['devops', 'DevOps and cloud'],
  ['docker', 'DevOps and cloud'],
  ['aws', 'DevOps and cloud'],
  ['cloud', 'DevOps and cloud'],
  ['testing', 'Testing'],
  ['junit', 'Testing'],
  ['agentic ai', 'Agentic AI'],
  ['ai', 'Agentic AI'],
  ['llm', 'Agentic AI'],
  ['spring ai', 'Agentic AI'],
  ['interviews', 'Interview preparation'],
  ['interview', 'Interview preparation'],
  ['mock interviews', 'Interview preparation'],
  ['http', 'Web fundamentals'],
  ['web', 'Web fundamentals'],
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim()

export interface TopicMatch {
  topic: string
  subtopic?: string
  source: 'catalog' | 'alias' | 'custom'
}

/** Resolve free text to catalog or custom topics. "Springboot", "Spring Boot" and "Java backend" all match. */
export function resolveTopic(query: string, custom: CustomTopic[] = []): TopicMatch[] {
  const q = norm(query)
  if (!q) return []
  const out: TopicMatch[] = []
  const seen = new Set<string>()
  const add = (m: TopicMatch) => {
    const k = m.topic + '|' + (m.subtopic ?? '')
    if (!seen.has(k)) {
      seen.add(k)
      out.push(m)
    }
  }
  for (const t of CATALOG_TOPICS) if (norm(t) === q || norm(SHORT_TOPIC[t]) === q) add({ topic: t, source: 'catalog' })
  for (const [alias, topic, sub] of ALIASES) if (alias === q || alias.replace(/ /g, '') === q.replace(/ /g, '')) add({ topic, subtopic: sub, source: 'alias' })
  for (const c of custom) {
    if (c.state === 'archived') continue
    if (norm(c.name) === q || (c.aliases ?? []).some((a) => norm(a) === q)) add({ topic: c.name, source: 'custom' })
  }
  if (out.length === 0 && q.length >= 3) {
    for (const t of CATALOG_TOPICS) if (norm(t).includes(q)) add({ topic: t, source: 'catalog' })
    for (const c of custom) if (c.state !== 'archived' && norm(c.name).includes(q)) add({ topic: c.name, source: 'custom' })
  }
  return out
}

/**
 * Topic prerequisites. A prerequisite is met after 3 completed tasks in that topic, a declared
 * level of "comfortable" or above, or an explicit waiver (test out).
 */
export const TOPIC_PREREQS: Record<string, { topic: string; why: string }[]> = {
  'Spring Boot and backend': [
    { topic: 'Java', why: 'Spring Boot code is Java: classes, collections and exceptions come first.' },
    { topic: 'Web fundamentals', why: 'HTTP methods and status codes come before REST controllers and REST security.' },
    { topic: 'SQL and databases', why: 'SQL comes before JPA repositories and migrations.' },
  ],
  'Backend system design': [{ topic: 'SQL and databases', why: 'Storage and consistency trade-offs assume SQL basics.' }],
  'Frontend system design': [{ topic: 'React and TypeScript', why: 'Design prompts assume component state and effects.' }],
  'Low-level design': [{ topic: 'Java', why: 'Design patterns are practised in Java classes.' }],
  'Agentic AI': [{ topic: 'Spring Boot and backend', why: 'The AI assistant is built as a Spring Boot feature.' }],
  Testing: [{ topic: 'Java', why: 'JUnit tests exercise Java code you have written.' }],
}
export const PREREQ_THRESHOLD = 3

export interface PrereqStatus {
  topic: string
  prereq: string
  why: string
  done: number
  needed: number
  met: boolean
  via?: 'completed' | 'level' | 'waiver'
}

export function prereqStatus(
  topic: string,
  completedByTopic: Record<string, number>,
  levels: Record<string, Level | undefined> = {},
  waivers: Record<string, boolean | undefined> = {},
  custom: CustomTopic[] = [],
): PrereqStatus[] {
  const list = [...(TOPIC_PREREQS[topic] ?? [])]
  const c = custom.find((x) => x.name === topic)
  for (const p of c?.prerequisites ?? []) list.push({ topic: p, why: `${topic} lists ${p} as a prerequisite.` })
  return list.map(({ topic: prereq, why }) => {
    const done = completedByTopic[prereq] ?? 0
    const lvl = levels[prereq]
    const via = waivers[`${topic}>${prereq}`] || waivers[prereq] ? 'waiver' : lvl === 'comfortable' || lvl === 'strong' ? 'level' : done >= PREREQ_THRESHOLD ? 'completed' : undefined
    return { topic, prereq, why, done, needed: PREREQ_THRESHOLD, met: !!via, via }
  })
}

/** Subtopics: DSA patterns, plus week focuses for every other topic. */
export function subtopicsByTopic(tasks: Task[]): Record<string, string[]> {
  const m: Record<string, Set<string>> = {}
  for (const t of tasks) {
    const s = (m[t.topic] ??= new Set())
    if (t.pattern) s.add(t.pattern)
    else if (t.weekFocus && t.topic !== 'Data structures and algorithms') s.add(t.weekFocus)
  }
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]))
}

export function taskSubtopic(t: Task): string | undefined {
  return t.pattern ?? (t.topic !== 'Data structures and algorithms' ? t.weekFocus : undefined)
}

/** Project milestones for the purchase approval system (Website-Prompt.md §6). */
export const MILESTONES = [
  { id: 'java-models', name: 'Java models', deps: [] as string[] },
  { id: 'postgres', name: 'PostgreSQL', deps: ['java-models'] },
  { id: 'rest', name: 'REST APIs', deps: ['java-models', 'postgres'] },
  { id: 'react', name: 'React', deps: ['rest'] },
  { id: 'permissions', name: 'Permissions', deps: ['rest'] },
  { id: 'tests', name: 'Tests', deps: ['java-models'] },
  { id: 'deployment', name: 'Deployment', deps: ['rest'] },
  { id: 'performance', name: 'Performance', deps: ['postgres', 'rest'] },
  { id: 'system-design', name: 'System design', deps: [] },
  { id: 'ai', name: 'AI assistant', deps: ['rest'] },
] as const

export type MilestoneId = (typeof MILESTONES)[number]['id']

/** Classify a build task into a milestone. Uses week focus first, then topic. */
export function milestoneOf(t: Task): MilestoneId {
  const f = (t.weekFocus ?? '').toLowerCase()
  if (/authori|permission|approval actions/.test(f)) return 'permissions'
  if (/performance|tuning|caching|rate limiting|observability/.test(f) && t.topic !== 'Frontend system design') return 'performance'
  switch (t.topic) {
    case 'Java':
      return 'java-models'
    case 'SQL and databases':
      return 'postgres'
    case 'Spring Boot and backend':
    case 'Web fundamentals':
      return 'rest'
    case 'React and TypeScript':
      return 'react'
    case 'Testing':
      return 'tests'
    case 'DevOps and cloud':
      return 'deployment'
    case 'Agentic AI':
      return 'ai'
    default:
      return 'system-design'
  }
}
