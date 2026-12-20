import type { DateKey } from './types'

// Date keys are calendar dates (YYYY-MM-DD) in the user's time zone. All arithmetic on
// keys is done in UTC so that daylight-saving shifts never move a key.

export function localDateKey(instant: Date | number, timeZone: string): DateKey {
  const d = typeof instant === 'number' ? new Date(instant) : instant
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

function toUTC(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUTC(d: Date): DateKey {
  return d.toISOString().slice(0, 10)
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = toUTC(key)
  d.setUTCDate(d.getUTCDate() + n)
  return fromUTC(d)
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(key: DateKey): number {
  return toUTC(key).getUTCDay()
}

export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((toUTC(a).getTime() - toUTC(b).getTime()) / 86400000)
}

export function isDateKey(s: unknown): s is DateKey {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return fromUTC(toUTC(s)) === s
}

/** Monday on or after the given date. */
export function nextMonday(key: DateKey): DateKey {
  const wd = weekday(key)
  return addDays(key, wd === 1 ? 0 : (8 - wd) % 7)
}

/** Monday of the week containing the date. */
export function mondayOf(key: DateKey): DateKey {
  const wd = weekday(key)
  return addDays(key, -((wd + 6) % 7))
}

export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = []
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k)
  return out
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAY_SHORT = WD

export function formatDate(key: DateKey, style: 'short' | 'long' | 'weekday' = 'short'): string {
  const d = toUTC(key)
  if (style === 'long') return d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  if (style === 'weekday') return d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
  return d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatMinutes(min: number): string {
  const m = Math.round(min)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

export function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  } catch {
    return 'Asia/Kolkata'
  }
}

export function relativeDays(target: DateKey, today: DateKey): string {
  const n = diffDays(target, today)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}
