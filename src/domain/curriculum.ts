import type { BlockKind, Task, Template, TemplateBlock, TemplateDay } from './types'

export interface ValidationIssue {
  day?: number
  dayId?: string
  blockId?: string
  field: string
  message: string
}

export interface ValidationResult {
  ok: boolean
  issues: ValidationIssue[]
  template?: Template
  stats?: CurriculumStats
}

export interface CurriculumStats {
  weeks: number
  days: number
  blocks: number
  urls: number
  leetcodeAttempts: number
  distinctProblems: number
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const KINDS: BlockKind[] = ['practice', 'lesson', 'build']

/** Expected shape of the bundled 40-week template (Website-Prompt.md §2). */
export const EXPECTED = { weeks: 40, days: 240, blocks: 720, urls: 480, distinctProblems: 120, leetcodeAttempts: 197 }

function isStr(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0
}

/**
 * Validate an untrusted template object. Never repairs or invents data: every problem
 * is reported with the affected day and field so the import can be fixed at the source.
 */
export function validateTemplate(raw: unknown, opts: { expectCounts?: boolean } = {}): ValidationResult {
  const issues: ValidationIssue[] = []
  const push = (i: ValidationIssue) => issues.push(i)
  if (!raw || typeof raw !== 'object') return { ok: false, issues: [{ field: 'root', message: 'File is not a JSON object.' }] }
  const t = raw as Record<string, unknown>
  for (const f of ['templateId', 'title', 'startMonday', 'timezone'] as const) {
    if (!isStr(t[f])) push({ field: f, message: `Missing or empty "${f}".` })
  }
  if (typeof t.schemaVersion !== 'number') push({ field: 'schemaVersion', message: 'Missing numeric "schemaVersion".' })
  if (isStr(t.startMonday) && !DATE_RE.test(t.startMonday)) push({ field: 'startMonday', message: `"${t.startMonday}" is not a YYYY-MM-DD date.` })
  if (!Array.isArray(t.days)) {
    push({ field: 'days', message: 'Missing "days" array.' })
    return { ok: false, issues }
  }
  const dayIds = new Set<string>()
  const blockIds = new Set<string>()
  const days = t.days as unknown[]
  days.forEach((rawDay, idx) => {
    const d = rawDay as Partial<TemplateDay>
    const dayNo = typeof d?.day === 'number' ? d.day : idx + 1
    const at = (field: string, message: string, blockId?: string) => push({ day: dayNo, dayId: d?.id, blockId, field, message })
    if (!d || typeof d !== 'object') return at('day', 'Day entry is not an object.')
    if (!isStr(d.id)) at('id', 'Missing day id.')
    else if (dayIds.has(d.id)) at('id', `Duplicate day id "${d.id}".`)
    else dayIds.add(d.id)
    if (typeof d.day !== 'number') at('day', 'Missing day number.')
    else if (d.day !== idx + 1) at('day', `Expected day ${idx + 1} at this position, found ${d.day}.`)
    if (typeof d.week !== 'number' || d.week < 1) at('week', 'Missing or invalid week number.')
    if (!isStr(d.sourceDate) || !DATE_RE.test(d.sourceDate)) at('sourceDate', 'Missing or invalid sourceDate (YYYY-MM-DD).')
    if (!isStr(d.sourceStatus)) at('sourceStatus', 'Missing sourceStatus.')
    if (!isStr(d.weekFocus)) at('weekFocus', 'Missing weekFocus.')
    if (!Array.isArray(d.blocks) || d.blocks.length !== 3) return at('blocks', 'Each day needs exactly three ordered blocks.')
    d.blocks.forEach((rawBlock, bi) => {
      const b = rawBlock as Partial<TemplateBlock>
      const bid = b?.id
      const bat = (field: string, message: string) => at(`blocks[${bi}].${field}`, message, bid)
      if (!isStr(b.id)) bat('id', 'Missing block id.')
      else if (blockIds.has(b.id)) bat('id', `Duplicate block id "${b.id}".`)
      else blockIds.add(b.id)
      if (!b.kind || !KINDS.includes(b.kind)) bat('kind', `Unknown kind "${String(b.kind)}".`)
      else if (b.kind !== KINDS[bi]) bat('kind', `Expected "${KINDS[bi]}" in position ${bi + 1}, found "${b.kind}".`)
      if (!isStr(b.title)) bat('title', 'Missing title.')
      if (!isStr(b.topic)) bat('topic', 'Missing topic.')
      if (typeof b.minutes !== 'number' || b.minutes <= 0) bat('minutes', 'Missing or invalid minutes.')
      if (b.kind === 'practice' || b.kind === 'lesson') {
        if (!isStr(b.url)) bat('url', `${b.kind} block needs a URL.`)
        else if (!/^https?:\/\//.test(b.url)) bat('url', `URL "${b.url}" is not http(s).`)
      }
      if (b.kind === 'lesson' && !isStr(b.stopAt)) bat('stopAt', 'Lesson block needs stopAt.')
      if (b.kind === 'build' && b.url) bat('url', 'Build block must be a standalone instruction without a URL.')
      if (b.problemSlug !== undefined && !/^[a-z0-9-]+$/.test(String(b.problemSlug))) bat('problemSlug', `Invalid problemSlug "${b.problemSlug}".`)
    })
  })
  // reviewOf must point to an existing block with the same problem
  const byId = new Map<string, TemplateBlock>()
  for (const d of days as TemplateDay[]) for (const b of d?.blocks ?? []) if (b?.id) byId.set(b.id, b)
  for (const d of days as TemplateDay[]) {
    for (const b of d?.blocks ?? []) {
      if (!b?.reviewOf) continue
      const orig = byId.get(b.reviewOf)
      if (!orig) push({ day: d.day, dayId: d.id, blockId: b.id, field: 'reviewOf', message: `reviewOf "${b.reviewOf}" does not exist.` })
      else if (orig.problemSlug !== b.problemSlug) push({ day: d.day, dayId: d.id, blockId: b.id, field: 'reviewOf', message: `reviewOf "${b.reviewOf}" is a different problem.` })
    }
  }
  if (issues.length) return { ok: false, issues }
  const template = raw as Template
  const stats = computeStats(template)
  if (opts.expectCounts) {
    const check = (k: keyof CurriculumStats) => {
      if (stats[k] !== EXPECTED[k]) push({ field: k, message: `Expected ${EXPECTED[k]} ${k}, found ${stats[k]}.` })
    }
    ;(['weeks', 'days', 'blocks', 'urls', 'distinctProblems', 'leetcodeAttempts'] as const).forEach(check)
  }
  return { ok: issues.length === 0, issues, template, stats }
}

export function computeStats(t: Template): CurriculumStats {
  const blocks = t.days.flatMap((d) => d.blocks)
  const lc = blocks.filter((b) => b.problemSlug)
  return {
    weeks: new Set(t.days.map((d) => d.week)).size,
    days: t.days.length,
    blocks: blocks.length,
    urls: blocks.filter((b) => b.url).length,
    leetcodeAttempts: lc.length,
    distinctProblems: new Set(lc.map((b) => b.problemSlug)).size,
  }
}

export function formatIssue(i: ValidationIssue): string {
  const where = [i.day !== undefined ? `Day ${i.day}` : null, i.blockId ?? null].filter(Boolean).join(' · ')
  return `${where ? where + ' — ' : ''}${i.field}: ${i.message}`
}

/** Expand template blocks into schedulable tasks. Text, URLs and IDs are preserved verbatim. */
export function templateTasks(t: Template, topicOverrides: Record<string, string | undefined> = {}): Task[] {
  const out: Task[] = []
  let order = 0
  for (const d of t.days) {
    for (const b of d.blocks) {
      const override = topicOverrides[b.id]
      out.push({
        id: b.id,
        origin: 'workbook',
        kind: b.kind,
        title: b.title,
        topic: override || b.topic,
        catalogTopic: b.topic,
        minutes: b.minutes,
        url: b.url,
        stopAt: b.stopAt,
        pattern: b.pattern,
        problemSlug: b.problemSlug,
        reviewOf: b.reviewOf,
        day: d.day,
        week: d.week,
        order: order++,
        weekFocus: d.weekFocus,
        tags: [b.topic, b.pattern, d.weekFocus].filter((x): x is string => !!x),
      })
    }
  }
  return out
}

// ---------- Display helpers for exact resource boundaries ----------

/** "8:55:51" → 32151 seconds. Returns null for anything that is not a clock time. */
export function parseClock(s: string): number | null {
  const m = s.trim().match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/)
  if (!m) return null
  const parts = m.slice(1).filter((x) => x !== undefined).map(Number)
  return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1]
}

export function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`
}

export interface Boundary {
  /** Heading line(s) from stopAt, e.g. "ArrayList" or "Chapter 1, sections 1.1 to 1.4". */
  label: string
  /** Video range when stopAt contains "a to b" clock times. */
  range?: { start: number; end: number; startText: string; endText: string; runtimeSec: number }
}

/** Parse a lesson stopAt into a heading and an optional exact video range. Never invents a timestamp. */
export function parseBoundary(stopAt: string | undefined): Boundary | null {
  if (!stopAt) return null
  const lines = stopAt.split('\n')
  const last = lines[lines.length - 1]
  const m = last.match(/^\s*(\d+(?::\d{1,2}){1,2})\s+to\s+(\d+(?::\d{1,2}){1,2})\s*$/)
  if (m) {
    const start = parseClock(m[1])
    const end = parseClock(m[2])
    if (start !== null && end !== null && end > start) {
      return {
        label: lines.slice(0, -1).join(' — ') || 'Video segment',
        range: { start, end, startText: m[1], endText: m[2], runtimeSec: end - start },
      }
    }
  }
  return { label: lines.join(' — ') }
}

/** Seconds offset in a YouTube URL's t= parameter, preserved for display only. */
export function urlStartSeconds(url: string | undefined): number | null {
  if (!url) return null
  try {
    const t = new URL(url).searchParams.get('t')
    if (!t) return null
    const m = t.match(/^(\d+)s?$/)
    return m ? Number(m[1]) : null
  } catch {
    return null
  }
}

/** Split a block title into its first line (source) and the rest. Line breaks are preserved. */
export function titleLines(title: string): { head: string; rest: string[] } {
  const [head, ...rest] = title.split('\n')
  return { head, rest }
}

export function resourceHost(url: string | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/** Human title for a LeetCode slug, used only where the source title already names the problem. */
export function problemName(task: Pick<Task, 'title' | 'problemSlug'>): string {
  if (!task.problemSlug) return titleLines(task.title).head
  const lines = task.title.split('\n')
  return lines[lines.length - 1]
}
