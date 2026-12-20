/** Validate a curriculum JSON file and print its counts. Exits non-zero with day/field details on failure. */
import { readFileSync } from 'node:fs'
import { formatIssue, validateTemplate } from '../src/domain/curriculum'

const path = process.argv[2] ?? 'public/curriculum/engineering-40w-v1.json'
const v = validateTemplate(JSON.parse(readFileSync(path, 'utf8')), { expectCounts: true })
if (!v.ok) {
  console.error(`✗ ${path} failed validation (${v.issues.length} issue(s)):\n  ` + v.issues.slice(0, 50).map(formatIssue).join('\n  '))
  process.exit(1)
}
const s = v.stats!
console.log(`✓ ${path}: ${s.weeks} weeks, ${s.days} days, ${s.blocks} blocks, ${s.urls} URLs, ${s.distinctProblems} distinct LeetCode problems, ${s.leetcodeAttempts} scheduled attempts.`)
