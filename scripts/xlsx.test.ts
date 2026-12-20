import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readPlanRows, readSheet, serialToDate } from './xlsx'

const XLSX = resolve(__dirname, '../../Study-Plan.xlsx')

describe('workbook reader', () => {
  it('converts Excel serial dates', () => {
    expect(serialToDate(46377)).toBe('2026-12-21')
  })

  it.skipIf(!existsSync(XLSX))('reads the Plan sheet with native hyperlinks and matches the bundled JSON', async () => {
    const { startMonday, rows } = readPlanRows(await readSheet(readFileSync(XLSX)))
    expect(startMonday).toBe('2026-12-21')
    expect(rows).toHaveLength(240)
    const json = JSON.parse(readFileSync(resolve(__dirname, '../public/curriculum/engineering-40w-v1.json'), 'utf8'))
    const d4 = rows[3]
    expect(d4.practice.url).toBe(json.days[3].blocks[0].url)
    expect(d4.lesson.url).toBe('https://www.youtube.com/watch?v=xTtL8E4LzTQ&t=32151s')
    expect(d4.stopAt).toBe('ArrayList\n8:55:51 to 9:05:29')
    expect(rows.reduce((n, r) => n + (r.practice.url ? 1 : 0) + (r.lesson.url ? 1 : 0), 0)).toBe(480)
  })
})
