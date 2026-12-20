import { problemName, titleLines } from '../domain/curriculum'
import { formatDate } from '../domain/dates'
import { RESULT_LABEL } from '../domain/reviews'
import type { Attempt, DateKey, GitHubSyncPrefs, Task, TaskState } from '../domain/types'
import type { github, SourceFile } from './github'

// Auto-save to GitHub: on Save, the task's files go into a structured folder in the learner's own
// repository, with a notes README per task and an index README at the root.

export const MAX_SYNC_FILES = 14 // 12 workspace files + task README + root README

const TOPIC_DIR: Record<string, string> = {
  Java: 'java',
  'Data structures and algorithms': 'dsa',
  'React and TypeScript': 'react',
  'Spring Boot and backend': 'spring-boot',
  'SQL and databases': 'sql',
  Testing: 'testing',
  'DevOps and cloud': 'devops',
  'Agentic AI': 'agentic-ai',
  'Low-level design': 'low-level-design',
  'Web fundamentals': 'web-fundamentals',
  'Frontend system design': 'frontend-system-design',
  'Backend system design': 'backend-system-design',
  'Interview preparation': 'interview-prep',
}

export function slug(text: string, max = 48): string {
  const s = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return s.slice(0, max).replace(/-+$/, '') || 'task'
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** Folder for a task. Topic layout groups by skill (DSA by pattern); week layout mirrors the plan. */
export function folderFor(task: Task, layout: GitHubSyncPrefs['layout']): string {
  const name = task.problemSlug ?? slug(titleLines(task.title).head)
  const day = task.day !== undefined ? `day-${pad(task.day, 3)}-` : ''
  if (layout === 'week') {
    if (task.origin === 'workbook' && task.week !== undefined) return `week-${pad(task.week)}/${day}${name}`
    return `extra/${TOPIC_DIR[task.topic] ?? slug(task.topic)}/${slug(task.id)}`
  }
  const topic = TOPIC_DIR[task.topic] ?? slug(task.topic)
  if (task.problemSlug) return `${topic}/${slug(task.pattern ?? 'problems')}/${task.problemSlug}`
  if (task.origin !== 'workbook') return `${topic}/extra/${slug(task.id)}`
  return `${topic}/${day}${name}`
}

/** Place workspace files inside the task folder, dropping a leading folder that repeats the task name. */
export function placeFiles(folder: string, files: SourceFile[], task: Task): SourceFile[] {
  const lead = (task.problemSlug ?? task.id) + '/'
  return files
    .filter((f) => f.content.trim())
    .map((f) => {
      const rel = f.path.startsWith(lead) ? f.path.slice(lead.length) : f.path
      return { path: `${folder}/${rel.replace(/^\/+/, '')}`, content: f.content.endsWith('\n') ? f.content : f.content + '\n' }
    })
}

export function taskReadme(task: Task, state: TaskState | undefined, attempts: Attempt[], today: DateKey, files: SourceFile[]): string {
  const name = task.problemSlug ? problemName(task) : titleLines(task.title).head
  const latest = [...attempts].sort((a, b) => a.createdAt - b.createdAt).pop()
  const lines = [
    `# ${name}`,
    '',
    `- **Topic:** ${task.topic}${task.pattern ? ` · ${task.pattern}` : ''}`,
    task.origin === 'workbook' && task.day !== undefined ? `- **Plan:** week ${task.week}, day ${task.day} (${task.id})` : `- **Task:** ${task.id} (${task.origin === 'supplemental' ? 'supplemental exercise' : 'personal resource'})`,
    task.url ? `- **Link:** ${task.url}` : null,
    latest ? `- **Latest outcome:** ${RESULT_LABEL[latest.result]} on ${formatDate(latest.localDate)} (recorded by me)` : null,
    `- **Last saved:** ${formatDate(today)}`,
    '',
    '## Task',
    '',
    task.title.replace(/\n/g, ' — '),
    state?.outline?.trim() ? ['', '## Approach', '', state.outline.trim()].join('\n') : null,
    state?.notes?.trim() ? ['', '## Notes', '', state.notes.trim()].join('\n') : null,
    '',
    '## Files',
    '',
    ...files.map((f) => `- [${f.path.split('/').pop()}](./${f.path.split('/').pop()})`),
    '',
    '_Saved from Practice Desk._',
    '',
  ]
  return lines.filter((l) => l !== null).join('\n')
}

const title = (dir: string) => dir.replace(/^day-\d+-/, '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Root README: every task folder that has a README, grouped by its top-level folder. */
export function rootReadme(repo: string, taskReadmes: string[], layout: GitHubSyncPrefs['layout']): string {
  const folders = [...new Set(taskReadmes.map((p) => p.replace(/\/README\.md$/, '')))].filter((f) => f.includes('/')).sort()
  const groups = new Map<string, string[]>()
  for (const f of folders) {
    const top = f.split('/')[0]
    groups.set(top, [...(groups.get(top) ?? []), f])
  }
  const out = [
    `# ${repo.split('/')[1]}`,
    '',
    `My practice work from Practice Desk, organised by ${layout === 'week' ? 'plan week and day' : 'topic'}. ${folders.length} task${folders.length === 1 ? '' : 's'} so far.`,
    '',
  ]
  for (const [top, list] of groups) {
    out.push(`## ${title(top)}`, '')
    for (const f of list) out.push(`- [${f.split('/').slice(1).map(title).join(' / ')}](./${f})`)
    out.push('')
  }
  out.push('_This index is updated automatically on every save._', '')
  return out.join('\n')
}

export interface SyncResult {
  status: 'committed' | 'unchanged'
  url?: string
  sha?: string
  message?: string
  files: string[]
}

/** Commit one task's files (plus its README and the root index) to the learner's repository. */
export async function syncTask(args: {
  client: ReturnType<typeof github>
  prefs: GitHubSyncPrefs
  task: Task
  files: SourceFile[]
  state: TaskState | undefined
  attempts: Attempt[]
  today: DateKey
}): Promise<SyncResult> {
  const { client, prefs, task, state, attempts, today } = args
  const info = await client.getRepo(prefs.repo)
  if (!info) throw new Error(`Repository ${prefs.repo} is no longer available. Check its name in Settings.`)
  const branch = info.default_branch
  const folder = folderFor(task, prefs.layout)
  const code = placeFiles(folder, args.files, task)
  if (!code.length) throw new Error('Nothing to save yet. Add some code first.')
  const readmePath = `${folder}/README.md`
  const existing = await client.paths(prefs.repo, branch)
  const readmes = [...existing.filter((p) => p.endsWith('/README.md')), readmePath]
  const files: SourceFile[] = [
    ...code,
    { path: readmePath, content: taskReadme(task, state, attempts, today, code) },
    { path: 'README.md', content: rootReadme(prefs.repo, readmes, prefs.layout) },
  ]
  let preview
  try {
    preview = await client.preview(prefs.repo, branch, files, MAX_SYNC_FILES)
  } catch (e) {
    if (/already match/.test((e as Error).message)) return { status: 'unchanged', files: code.map((f) => f.path) }
    throw e
  }
  const name = task.problemSlug ? problemName(task) : titleLines(task.title).head
  const message = `${task.day !== undefined ? `Day ${task.day}: ` : ''}${name}`.slice(0, 120)
  const commit = await client.publish(preview, message, MAX_SYNC_FILES)
  return { status: 'committed', sha: commit.sha, message, url: `https://github.com/${prefs.repo}/commit/${commit.sha}`, files: commit.files }
}
