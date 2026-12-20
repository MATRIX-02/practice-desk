import { describe, expect, it } from 'vitest'
import { computeStats, parseBoundary, templateTasks, urlStartSeconds, validateTemplate, formatIssue } from '../curriculum'
import { addDays, localDateKey, nextMonday, weekday, diffDays, isDateKey } from '../dates'
import { template } from '../../test/fixtures'

describe('curriculum import (acceptance test 1)', () => {
  it('loads 40 weeks, 240 days, 720 blocks and 480 URL targets', () => {
    const s = computeStats(template)
    expect(s).toEqual({ weeks: 40, days: 240, blocks: 720, urls: 480, leetcodeAttempts: 197, distinctProblems: 120 })
  })

  it('day 1 is the JDK setup and day 240 holds the final mock review', () => {
    const d1 = template.days[0]
    expect(d1.blocks[0].title).toBe('Install JDK 21\nCheck java and javac versions')
    expect(d1.blocks[0].url).toBe('https://adoptium.net/temurin/releases/?version=21')
    const d240 = template.days[239]
    expect(d240.day).toBe(240)
    expect(d240.weekFocus).toBe('Mock interviews')
    expect(d240.blocks.map((b) => b.title).join(' ')).toMatch(/Mock loop/)
    expect(d240.blocks[2].title).toMatch(/Summarize 4 mock results/)
  })

  it('preserves IDs, text, query strings, line breaks and time offsets', () => {
    const tasks = templateTasks(template)
    const lesson = tasks.find((t) => t.id === 'd004-lesson')!
    expect(lesson.url).toBe('https://www.youtube.com/watch?v=xTtL8E4LzTQ&t=32151s')
    expect(lesson.stopAt).toBe('ArrayList\n8:55:51 to 9:05:29')
    expect(lesson.title).toBe('Bro Code\nJava basics')
    expect(urlStartSeconds(lesson.url)).toBe(32151)
    const urls = template.days.flatMap((d) => d.blocks).filter((b) => b.url).map((b) => b.url)
    expect(tasks.filter((t) => t.url).map((t) => t.url)).toEqual(urls)
    expect(new Set(tasks.map((t) => t.id)).size).toBe(720)
  })

  it('parses exact video boundaries without inventing timestamps', () => {
    const b = parseBoundary('ArrayList\n8:55:51 to 9:05:29')!
    expect(b.label).toBe('ArrayList')
    expect(b.range).toMatchObject({ start: 32151, end: 32729, runtimeSec: 578 })
    expect(parseBoundary('Chapter 1, sections 1.1 to 1.4')).toEqual({ label: 'Chapter 1, sections 1.1 to 1.4' })
    expect(parseBoundary(undefined)).toBeNull()
  })

  it('reports the affected day and field for invalid input', () => {
    const broken = structuredClone(template)
    delete (broken.days[3].blocks[1] as { url?: string }).url
    broken.days[9].blocks[0].kind = 'build'
    const v = validateTemplate(broken)
    expect(v.ok).toBe(false)
    const msgs = v.issues.map(formatIssue)
    expect(msgs.some((m) => m.startsWith('Day 4 · d004-lesson — blocks[1].url'))).toBe(true)
    expect(v.issues.some((i) => i.day === 10 && i.field === 'blocks[0].kind')).toBe(true)
  })

  it('rejects a non-object and a missing days array', () => {
    expect(validateTemplate(null).ok).toBe(false)
    expect(validateTemplate({ templateId: 'x' }).issues.some((i) => i.field === 'days')).toBe(true)
  })

  it('every lesson stopAt with a clock range has end after start', () => {
    for (const d of template.days) {
      const b = parseBoundary(d.blocks[1].stopAt)
      if (b?.range) expect(b.range.end).toBeGreaterThan(b.range.start)
    }
  })
})

describe('dates', () => {
  it('derives local date keys in Asia/Kolkata near midnight', () => {
    // 23:59:59 IST on 26 Dec 2026 = 18:29:59 UTC
    expect(localDateKey(Date.UTC(2026, 11, 26, 18, 29, 59), 'Asia/Kolkata')).toBe('2026-12-26')
    expect(localDateKey(Date.UTC(2026, 11, 26, 18, 30, 0), 'Asia/Kolkata')).toBe('2026-12-27')
    expect(localDateKey(Date.UTC(2026, 11, 26, 18, 30, 0), 'UTC')).toBe('2026-12-26')
  })

  it('does arithmetic on keys across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(diffDays('2027-01-02', '2026-12-31')).toBe(2)
    expect(weekday('2026-12-21')).toBe(1)
    expect(nextMonday('2026-12-20')).toBe('2026-12-21')
    expect(nextMonday('2026-12-21')).toBe('2026-12-21')
    expect(nextMonday('2026-12-22')).toBe('2026-12-28')
    expect(isDateKey('2027-02-29')).toBe(false)
  })
})
