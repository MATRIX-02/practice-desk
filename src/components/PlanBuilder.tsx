import { useState } from 'react'
import { WEEKDAY_SHORT } from '../domain/dates'

const MINUTE_OPTIONS = [30, 60, 90, 120, 150, 180]
/** A week that starts on Monday. */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** IANA zones for a select. Always contains the zones passed in (e.g. the saved one, or UTC). */
export function timeZones(...include: (string | undefined)[]): string[] {
  let list: string[] = []
  try {
    list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  } catch {
    /* older browsers */
  }
  return [...new Set([...include.filter((z): z is string => !!z), ...(list.length ? list : ['Asia/Kolkata', 'UTC'])])]
}

export function DaysPicker({ value, onChange, idPrefix }: { value: number[]; onChange: (v: number[]) => void; idPrefix: string }) {
  return (
    <fieldset>
      <legend className="label">Study days</legend>
      <div className="flex flex-wrap gap-1.5">
        {DAY_ORDER.map((d) => {
          const on = value.includes(d)
          return (
            <button key={d} id={`${idPrefix}-d${d}`} type="button" className="chip w-14 justify-center" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort())}>
              {WEEKDAY_SHORT[d]}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function MinutesPicker({ value, onChange, idPrefix }: { value: number; onChange: (v: number) => void; idPrefix: string }) {
  const [showCustom, setShowCustom] = useState(!MINUTE_OPTIONS.includes(value))
  return (
    <fieldset>
      <legend className="label">Minutes per study day</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {MINUTE_OPTIONS.map((m) => (
          <button key={m} type="button" className="chip" aria-pressed={!showCustom && value === m} onClick={() => (setShowCustom(false), onChange(m))}>
            {m}
          </button>
        ))}
        <button type="button" className="chip" aria-pressed={showCustom} onClick={() => setShowCustom(true)}>
          Custom
        </button>
        {showCustom && (
          <span className="flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-custom`} className="sr-only">
              Custom minutes
            </label>
            <input id={`${idPrefix}-custom`} type="number" min={15} max={600} step={5} className="field w-24" value={value} onChange={(e) => onChange(Math.max(15, Math.min(600, Number(e.target.value) || 15)))} />
            <span className="text-ink-3">min</span>
          </span>
        )}
      </div>
    </fieldset>
  )
}

export function AdaptiveOption({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inset flex cursor-pointer items-start gap-3 px-4 py-3.5">
      <input type="checkbox" className="mt-0.5 size-[18px] shrink-0" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong className="block font-bold">Adaptive schedule</strong>
        <span className="text-ink-2">Missed work moves forward, finished work is skipped and due reviews come first, all inside your study hours. Rest days stay free.</span>
      </span>
    </label>
  )
}
