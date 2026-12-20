/**
 * Convert Study-Plan.xlsx into the versioned JSON template, or verify an existing JSON against it.
 *
 *   npm run convert:xlsx -- ../Study-Plan.xlsx out.json            # convert (only if no JSON exists)
 *   npm run convert:xlsx -- ../Study-Plan.xlsx --verify public/curriculum/engineering-40w-v1.json
 *
 * The workbook holds the source text and links. Topic, pattern and week focus are suggested
 * metadata that the workbook does not contain: when converting, pass --metadata <existing.json>
 * to copy them by block ID; otherwise a keyword heuristic fills topic and the week focus says
 * "Week N", and the output is marked "metadataSource": "heuristic".
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { readPlanRows, readSheet, type WorkbookRow } from './xlsx'
import { validateTemplate } from '../src/domain/curriculum'
import type { Template, TemplateBlock, TemplateDay } from '../src/domain/types'

const args = process.argv.slice(2)
const xlsxPath = args[0]
if (!xlsxPath) {
  console.error('Usage: tsx scripts/xlsx-to-json.ts <Study-Plan.xlsx> (<out.json> [--metadata ref.json] | --verify <plan.json>)')
  process.exit(2)
}
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i === -1 ? null : args[i + 1]
}

const TOPIC_RULES: [RegExp, string][] = [
  [/leetcode\.com/, 'Data structures and algorithms'],
  [/spring ai|agent|llm|mcp|retrieval|prompt/i, 'Agentic AI'],
  [/docker|aws|nginx|github actions|deploy/i, 'DevOps and cloud'],
  [/postgres|sql|index|transaction/i, 'SQL and databases'],
  [/spring|jpa|rest|controller/i, 'Spring Boot and backend'],
  [/react|typescript|vite/i, 'React and TypeScript'],
  [/junit|playwright|test/i, 'Testing'],
  [/java/i, 'Java'],
]
const guessTopic = (text: string, url?: string | null) => TOPIC_RULES.find(([re]) => re.test(`${url ?? ''} ${text}`))?.[1] ?? 'Interview preparation'
const slugOf = (url: string | null) => url?.match(/leetcode\.com\/problems\/([a-z0-9-]+)/)?.[1]

function toTemplate(rows: WorkbookRow[], startMonday: string, meta: Template | null): Template {
  const metaBlocks = new Map<string, TemplateBlock>()
  const metaDays = new Map<string, TemplateDay>()
  for (const d of meta?.days ?? []) {
    metaDays.set(d.id, d)
    for (const b of d.blocks) metaBlocks.set(b.id, b)
  }
  const firstSeen = new Map<string, string>()
  const days: TemplateDay[] = rows.map((r) => {
    const id = `d${String(r.day).padStart(3, '0')}`
    const pm = metaBlocks.get(`${id}-practice`)
    const lm = metaBlocks.get(`${id}-lesson`)
    const bm = metaBlocks.get(`${id}-build`)
    const slug = slugOf(r.practice.url)
    const practice: TemplateBlock = { id: `${id}-practice`, kind: 'practice', title: r.practice.text, topic: pm?.topic ?? guessTopic(r.practice.text, r.practice.url), minutes: 60, url: r.practice.url ?? undefined }
    if (slug) {
      practice.problemSlug = slug
      practice.pattern = pm?.pattern
      if (firstSeen.has(slug)) practice.reviewOf = pm?.reviewOf ?? firstSeen.get(slug)
      else firstSeen.set(slug, practice.id)
    }
    return {
      id,
      day: r.day,
      week: r.week,
      sourceDate: r.date,
      sourceStatus: r.status,
      weekFocus: metaDays.get(id)?.weekFocus ?? `Week ${r.week}`,
      blocks: [
        practice,
        { id: `${id}-lesson`, kind: 'lesson', title: r.lesson.text, topic: lm?.topic ?? guessTopic(r.lesson.text, r.lesson.url), minutes: 30, url: r.lesson.url ?? undefined, stopAt: r.stopAt },
        { id: `${id}-build`, kind: 'build', title: r.build, topic: bm?.topic ?? guessTopic(r.build), minutes: 60 },
      ],
    }
  })
  return {
    schemaVersion: 1,
    templateId: meta?.templateId ?? 'engineering-40w-v1',
    title: meta?.title ?? 'Study plan',
    source: 'Study-Plan.xlsx',
    sheet: 'Plan',
    startMonday,
    timezone: meta?.timezone ?? 'Asia/Kolkata',
    studyDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    project: meta?.project ?? '',
    instructions: meta?.instructions ?? '',
    topics: meta?.topics ?? [...new Set(days.flatMap((d) => d.blocks.map((b) => b.topic)))],
    days,
    ...(meta ? {} : { metadataSource: 'heuristic' }),
  } as Template
}

/** Compare source fields only (topics and patterns are suggested metadata). */
function verify(json: Template, rows: WorkbookRow[], startMonday: string): string[] {
  const out: string[] = []
  if (json.startMonday !== startMonday) out.push(`startMonday: JSON ${json.startMonday} ≠ workbook D5 ${startMonday}`)
  if (json.days.length !== rows.length) out.push(`days: JSON has ${json.days.length}, workbook rows 8–247 have ${rows.length}`)
  for (const r of rows) {
    const d = json.days.find((x) => x.day === r.day)
    if (!d) {
      out.push(`Day ${r.day}: missing from JSON`)
      continue
    }
    const [p, l, b] = d.blocks
    const cmp = (field: string, a: unknown, w: unknown) => a !== w && out.push(`Day ${r.day} · ${field}: JSON ${JSON.stringify(a)} ≠ workbook ${JSON.stringify(w)}`)
    cmp('week', d.week, r.week)
    cmp('sourceDate', d.sourceDate, r.date)
    cmp('sourceStatus', d.sourceStatus, r.status)
    cmp('practice.title', p.title, r.practice.text)
    cmp('practice.url', p.url, r.practice.url ?? undefined)
    cmp('lesson.title', l.title, r.lesson.text)
    cmp('lesson.url', l.url, r.lesson.url ?? undefined)
    cmp('lesson.stopAt', l.stopAt, r.stopAt)
    cmp('build.title', b.title, r.build)
  }
  return out
}

async function main() {
  const sheet = await readSheet(readFileSync(xlsxPath))
  const { startMonday, rows, issues } = readPlanRows(sheet)
  if (issues.length) console.warn('Workbook warnings:\n  ' + issues.join('\n  '))
  const verifyPath = flag('--verify')
  if (verifyPath) {
    const json = JSON.parse(readFileSync(verifyPath, 'utf8')) as Template
    const diffs = verify(json, rows, startMonday)
    const links = rows.reduce((n, r) => n + (r.practice.url ? 1 : 0) + (r.lesson.url ? 1 : 0), 0)
    console.log(`Workbook: ${rows.length} rows, ${links} native hyperlinks, start ${startMonday}.`)
    if (diffs.length) {
      console.error(`✗ ${diffs.length} difference(s) between JSON and workbook:\n  ` + diffs.slice(0, 50).join('\n  '))
      process.exit(1)
    }
    console.log(`✓ ${verifyPath} matches the workbook on every source field (dates, statuses, text, line breaks, link targets and stop points).`)
    return
  }
  const outPath = args[1]
  if (!outPath || outPath.startsWith('--')) throw new Error('Give an output path, or --verify <json>.')
  if (existsSync(outPath)) throw new Error(`${outPath} already exists. The JSON is the source of truth; use --verify instead of importing twice.`)
  const metaPath = flag('--metadata')
  const meta = metaPath ? (JSON.parse(readFileSync(metaPath, 'utf8')) as Template) : null
  const tpl = toTemplate(rows, startMonday, meta)
  const v = validateTemplate(tpl)
  if (!v.ok) {
    console.error('Converted template failed validation:\n  ' + v.issues.slice(0, 30).map((i) => `Day ${i.day ?? '?'} ${i.blockId ?? ''} ${i.field}: ${i.message}`).join('\n  '))
    process.exit(1)
  }
  writeFileSync(outPath, JSON.stringify(tpl, null, 1))
  console.log(`Wrote ${outPath}: ${v.stats!.days} days, ${v.stats!.blocks} blocks, ${v.stats!.urls} URLs${meta ? '' : ' (topics are heuristic suggestions)'}.`)
}

main().catch((e) => {
  console.error('✗ ' + (e as Error).message)
  process.exit(1)
})
