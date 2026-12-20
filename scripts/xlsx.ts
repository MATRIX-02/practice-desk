import JSZip from 'jszip'

// Minimal, dependency-light reader for the Study-Plan workbook (Website-Prompt.md §2).
// Reads cell values (inline, shared and formula results) and native hyperlink targets
// from the worksheet relationships. A CSV export would lose those links.

export interface Cell {
  value: string | null
  formula: string | null
  link: string | null
}
export type Sheet = Map<string, Cell> // "F8" → cell

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')

/** Strip an optional namespace prefix (x:) from tag names. */
const T = (name: string) => `(?:\\w+:)?${name}`

export async function readSheet(buf: Uint8Array | Buffer, sheetName = 'Plan'): Promise<Sheet> {
  const zip = await JSZip.loadAsync(buf)
  const wb = await zip.file('xl/workbook.xml')!.async('string')
  const sheetRe = new RegExp(`<${T('sheet')}\\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"`, 'g')
  let rid: string | null = null
  for (const m of wb.matchAll(sheetRe)) if (decode(m[1]) === sheetName) rid = m[2]
  if (!rid) throw new Error(`Workbook has no sheet named "${sheetName}".`)
  const wbRels = await zip.file('xl/_rels/workbook.xml.rels')!.async('string')
  const target = [...wbRels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`))?.match(/Target="([^"]+)"/)?.[1]
  if (!target) throw new Error(`Cannot resolve the "${sheetName}" worksheet.`)
  const sheetPath = target.replace(/^\//, '').replace(/^(?!xl\/)/, 'xl/')
  const xml = await zip.file(sheetPath)!.async('string')

  const shared: string[] = []
  const ssFile = zip.file('xl/sharedStrings.xml')
  if (ssFile) {
    const ss = await ssFile.async('string')
    for (const si of ss.matchAll(new RegExp(`<${T('si')}>([\\s\\S]*?)</${T('si')}>`, 'g'))) {
      const text = [...si[1].matchAll(new RegExp(`<${T('t')}[^>]*>([\\s\\S]*?)</${T('t')}>`, 'g'))].map((t) => decode(t[1])).join('')
      shared.push(text)
    }
  }

  const relsName = sheetPath.replace(/worksheets\/(.+)$/, 'worksheets/_rels/$1.rels')
  const rels = new Map<string, string>()
  const relsFile = zip.file(relsName)
  if (relsFile) {
    const r = await relsFile.async('string')
    for (const m of r.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
      const id = m[1].match(/Id="([^"]+)"/)?.[1]
      const tgt = m[1].match(/Target="([^"]+)"/)?.[1]
      if (id && tgt) rels.set(id, decode(tgt))
    }
  }

  const sheet: Sheet = new Map()
  const cellRe = new RegExp(`<${T('c')}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${T('c')}>)`, 'g')
  for (const m of xml.matchAll(cellRe)) {
    const attrs = m[1]
    const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1]
    if (!ref) continue
    const type = attrs.match(/t="([^"]+)"/)?.[1]
    const body = m[2] ?? ''
    const v = body.match(new RegExp(`<${T('v')}>([\\s\\S]*?)</${T('v')}>`))?.[1]
    const f = body.match(new RegExp(`<${T('f')}[^>]*>([\\s\\S]*?)</${T('f')}>`))?.[1]
    const inline = body.match(new RegExp(`<${T('is')}>([\\s\\S]*?)</${T('is')}>`))?.[1]
    let value: string | null = null
    if (type === 's' && v !== undefined) value = shared[Number(v)] ?? null
    else if (type === 'inlineStr' && inline) value = [...inline.matchAll(new RegExp(`<${T('t')}[^>]*>([\\s\\S]*?)</${T('t')}>`, 'g'))].map((t) => decode(t[1])).join('')
    else if (v !== undefined) value = decode(v)
    sheet.set(ref, { value, formula: f ? decode(f) : null, link: null })
  }
  for (const m of xml.matchAll(new RegExp(`<${T('hyperlink')}\\b([^>]*)/?>`, 'g'))) {
    const ref = m[1].match(/ref="([A-Z]+\d+)"/)?.[1]
    const id = m[1].match(/r:id="([^"]+)"/)?.[1]
    if (!ref || !id) continue
    const c = sheet.get(ref) ?? { value: null, formula: null, link: null }
    c.link = rels.get(id) ?? null
    sheet.set(ref, c)
  }
  return sheet
}

/** Excel serial date (1900 system) → YYYY-MM-DD. */
export function serialToDate(serial: number): string {
  const ms = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDaysKey(key: string, n: number): string {
  const d = new Date(key + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export interface WorkbookRow {
  row: number
  day: number
  week: number
  date: string
  status: string
  practice: { text: string; url: string | null }
  lesson: { text: string; url: string | null }
  stopAt: string
  build: string
}

/**
 * Read the Plan sheet: start date in D5, headers in row 7, data in rows 8–247.
 * B day, C week, D date, E status, F practice, G lesson, H exact stop, I build/test.
 * When formula results are missing, week and date are derived from the original Monday and
 * day index. Blank C4 is ignored.
 */
export function readPlanRows(sheet: Sheet): { startMonday: string; rows: WorkbookRow[]; issues: string[] } {
  const issues: string[] = []
  const get = (ref: string) => sheet.get(ref)
  const d5 = get('D5')?.value
  if (!d5 || isNaN(Number(d5))) throw new Error('D5 does not hold the start Monday as a date.')
  const startMonday = serialToDate(Number(d5))
  const expectHeaders = { B7: 'Day', C7: 'Week', D7: 'Date', E7: 'Status' }
  for (const [ref, want] of Object.entries(expectHeaders)) if (get(ref)?.value !== want) issues.push(`Row 7 header ${ref} is "${get(ref)?.value ?? ''}", expected "${want}".`)
  const rows: WorkbookRow[] = []
  for (let r = 8; r <= 247; r++) {
    const dayRaw = get(`B${r}`)?.value
    if (!dayRaw) {
      issues.push(`Row ${r}: missing day number in B${r}.`)
      continue
    }
    const day = Number(dayRaw)
    const weekVal = get(`C${r}`)?.value
    const week = weekVal ? Number(weekVal) : Math.floor((day - 1) / 6) + 1
    const dateVal = get(`D${r}`)?.value
    const date = dateVal && !isNaN(Number(dateVal)) ? serialToDate(Number(dateVal)) : addDaysKey(startMonday, day - 1 + week - 1)
    rows.push({
      row: r,
      day,
      week,
      date,
      status: get(`E${r}`)?.value ?? 'To do',
      practice: { text: get(`F${r}`)?.value ?? '', url: get(`F${r}`)?.link ?? null },
      lesson: { text: get(`G${r}`)?.value ?? '', url: get(`G${r}`)?.link ?? null },
      stopAt: get(`H${r}`)?.value ?? '',
      build: get(`I${r}`)?.value ?? '',
    })
  }
  return { startMonday, rows, issues }
}
