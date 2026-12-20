import { useEffect, useId, useRef, useState } from 'react'
import { Pause, Play, Square, Trash2, Timer as TimerIcon } from 'lucide-react'
import { useApp } from '../data/AppData'
import { formatDate, formatSeconds, relativeDays } from '../domain/dates'
import { RESULT_LABEL } from '../domain/reviews'
import { STATUS_LABEL } from '../domain/status'
import { CATALOG_TOPICS } from '../domain/topics'
import type { AttemptResult, Task, TaskStatus } from '../domain/types'
import { elapsed, timer, useTick, useTimerState } from './timer'
import { cx } from '../ui/ui'

// ---------- Timer (instrument panel) ----------
export function TimerPanel({ task }: { task: Task }) {
  const { actions } = useApp()
  const t = useTimerState()
  const mine = t?.taskId === task.id
  const running = mine && !!t?.startedAt
  useTick(running)
  const secs = mine ? elapsed(t) : 0
  const [manual, setManual] = useState('')
  const [logged, setLogged] = useState<string | null>(null)
  const otherRunning = !!t && !mine
  const slot = task.minutes * 60
  const over = secs > slot
  return (
    <div className="rounded-md bg-instrument p-4 text-instrument-text">
      <div className="flex flex-wrap items-center gap-3">
        <TimerIcon size={15} strokeWidth={1.75} aria-hidden className="text-instrument-muted" />
        <div className="min-w-[7ch] font-mono text-[1.75rem] font-normal tracking-tight tabular-nums" aria-live="off" role="timer" aria-label="Elapsed study time">
          {formatSeconds(secs)}
        </div>
        <div className="font-mono text-[0.6875rem] text-instrument-muted">
          of {task.minutes} min slot {over && <span className="ml-1 rounded-[2px] bg-amber px-1 text-on-amber">over by {formatSeconds(secs - slot)}</span>}
        </div>
        <div className="ml-auto flex gap-1.5">
          {!running ? (
            <button className="ikey" onClick={() => timer.start(task.id)} disabled={otherRunning} title={otherRunning ? 'Another task’s timer is running' : undefined}>
              <Play size={13} aria-hidden /> {mine ? 'Resume' : 'Start timer'}
            </button>
          ) : (
            <button className="ikey" onClick={() => timer.pause()}>
              <Pause size={13} aria-hidden /> Pause
            </button>
          )}
          {mine && (
            <>
              <button
                className="ikey"
                onClick={async () => {
                  const r = timer.stop()
                  if (r && r.seconds >= 30) {
                    await actions.logSession(task.id, r.seconds, r.firstStart, Date.now())
                    setLogged(`Logged ${formatSeconds(r.seconds)}`)
                  } else setLogged('Under 30 seconds — not logged')
                }}
              >
                <Square size={12} aria-hidden /> Stop & log
              </button>
              <button className="ikey w-[1.875rem] justify-center px-0 text-instrument-muted" aria-label="Discard timer" onClick={() => timer.discard()}>
                <Trash2 size={13} />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-instrument-rule pt-3 font-mono text-[0.6875rem] text-instrument-muted">
        <label htmlFor={`manual-${task.id}`}>Or log minutes</label>
        <input
          id={`manual-${task.id}`}
          inputMode="numeric"
          className="h-8 w-16 rounded-[3px] border border-instrument-rule bg-[oklch(8%_0_0)] px-2 font-mono text-sm text-instrument-text outline-none focus:border-[oklch(70%_0.12_188)]"
          value={manual}
          onChange={(e) => setManual(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
        />
        <button
          className="ikey"
          disabled={!manual || Number(manual) < 1 || Number(manual) > 600}
          onClick={async () => {
            await actions.logSession(task.id, Number(manual) * 60)
            setLogged(`Logged ${manual} min`)
            setManual('')
          }}
        >
          Log
        </button>
        <span aria-live="polite" className="text-instrument-text">
          {logged}
        </span>
        <span className="ml-auto">Timers never mark a task done.</span>
      </div>
    </div>
  )
}

// ---------- Attempt outcome ----------
const MISTAKES = ['Wrong approach', 'Missed edge case', 'Bug in code', 'Too slow (complexity)', 'Forgot API or syntax', 'Misread the problem', 'Other']

export function AttemptPanel({ task, reviewId, compact }: { task: Task; reviewId?: string; compact?: boolean }) {
  const { actions, attempts, today } = useApp()
  const t = useTimerState()
  const [result, setResult] = useState<AttemptResult | null>(null)
  const [mistakeType, setMistakeType] = useState('')
  const [mistake, setMistake] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const id = useId()
  const key = task.problemSlug ?? task.id
  const history = attempts.filter((a) => a.problemId === key || a.taskId === task.id)
  const needsHelp = result && result !== 'independent'
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="label">Outcome {reviewId ? 'of this review' : 'of this attempt'}</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Outcome">
          {(Object.keys(RESULT_LABEL) as AttemptResult[]).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={result === r}
              className={cx('chip', r !== 'independent' && 'chip-gold')}
              onClick={() => setResult(r)}
            >
              {RESULT_LABEL[r]}
            </button>
          ))}
        </div>
        <p className="hint mt-1.5">Recorded by you. LeetCode submissions are not verified here.</p>
      </fieldset>
      {needsHelp && (
        <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
          <div>
            <label className="label" htmlFor={`${id}-mt`}>
              Mistake type
            </label>
            <select id={`${id}-mt`} className="field" value={mistakeType} onChange={(e) => setMistakeType(e.target.value)}>
              <option value="">Choose…</option>
              {MISTAKES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-m`}>
              What went wrong
            </label>
            <input id={`${id}-m`} className="field" value={mistake} maxLength={300} onChange={(e) => setMistake(e.target.value)} placeholder="One line you want to see at the retry" />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn btn-primary"
          disabled={!result || busy}
          onClick={async () => {
            if (!result) return
            setBusy(true)
            const elapsedSec = t?.taskId === task.id ? elapsed(t) : undefined
            const out = await actions.recordAttempt(task.id, { result, mistake: mistake.trim() || undefined, mistakeType: mistakeType || undefined, elapsedSec, reviewId })
            setBusy(false)
            if (!out) return
            const retry = out.reviews.find((r) => r.state === 'open' && r.stage === 'retry')
            setMsg(
              result === 'independent'
                ? reviewId && !out.taskStates[task.id]
                  ? 'Saved. Review resolved.'
                  : `Saved. Task marked Done${out.reviews.some((r) => r.stage !== 'retry' && r.state === 'open') ? '; optional recall checks scheduled' : ''}.`
                : `Saved. ${out.taskStates[task.id] ? 'Task set to Revisit. ' : ''}Retry due ${retry ? formatDate(retry.dueDate, 'weekday') + ' (' + relativeDays(retry.dueDate, today) + ')' : 'in two days'}.`,
            )
            setResult(null)
            setMistake('')
            setMistakeType('')
          }}
        >
          Save outcome
        </button>
        <span role="status" className="text-sm text-ink-2">
          {msg}
        </span>
      </div>
      {!compact && history.length > 0 && (
        <div>
          <p className="label">Attempt history ({history.length})</p>
          <ol className="divide-y divide-rule rounded-sm border border-rule text-sm">
            {[...history].reverse().map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
                <span className="tabular-nums text-ink-3">{formatDate(a.localDate, 'weekday')}</span>
                <span className={cx('font-medium', a.result === 'independent' ? 'text-teal-ink' : 'text-amber-ink')}>{RESULT_LABEL[a.result]}</span>
                {a.taskId !== task.id && <span className="text-xs text-ink-3">via {a.taskId}</span>}
                {a.elapsedSec ? <span className="text-ink-3 tabular-nums">{formatSeconds(a.elapsedSec)}</span> : null}
                {(a.mistakeType || a.mistake) && <span className="text-ink-2">{[a.mistakeType, a.mistake].filter(Boolean).join(': ')}</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

// ---------- Debounced text field saving to the task ----------
export function SavedText({ task, field, label, placeholder, multiline = true, type = 'text', rows }: { task: Task; field: 'notes' | 'solutionUrl' | 'evidenceUrl' | 'outline' | 'scratchpad'; label: string; placeholder?: string; multiline?: boolean; type?: string; rows?: number }) {
  const { states, actions } = useApp()
  const saved = (states[task.id]?.[field] as string | undefined) ?? ''
  const [value, setValue] = useState(saved)
  const [state, setState] = useState<'idle' | 'dirty' | 'saved' | 'invalid'>('idle')
  const dirty = useRef(false)
  useEffect(() => {
    if (!dirty.current) setValue(saved)
  }, [saved])
  const id = useId()
  const isUrl = type === 'url'
  const valid = !isUrl || value === '' || /^https:\/\/\S+$/.test(value)
  const commit = async () => {
    if (!dirty.current) return
    if (!valid) return setState('invalid')
    dirty.current = false
    if (value === saved) return setState('idle')
    const ok = await actions.saveFields(task.id, { [field]: value.trim() }, `Saved ${label.toLowerCase()}`)
    setState(ok ? 'saved' : 'dirty')
  }
  useEffect(() => {
    if (state !== 'dirty' || isUrl) return
    const t = setTimeout(commit, 900)
    return () => clearTimeout(t)
  })
  const common = {
    id,
    value,
    placeholder,
    className: cx('field', field === 'scratchpad' && 'mono text-sm'),
    'aria-invalid': !valid || undefined,
    onChange: (e: { target: { value: string } }) => {
      dirty.current = true
      setValue(e.target.value)
      setState('dirty')
    },
    onBlur: commit,
  }
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="label" htmlFor={id}>
          {label}
        </label>
        <span className="text-xs text-ink-3" aria-live="polite">
          {state === 'saved' ? 'Saved' : state === 'dirty' ? 'Editing…' : state === 'invalid' ? '' : ''}
        </span>
      </div>
      {multiline ? <textarea {...common} rows={rows ?? 3} spellCheck={field !== 'scratchpad'} /> : <input {...common} type={type} inputMode={isUrl ? 'url' : undefined} />}
      {!valid && <p className="mt-1 text-[0.8125rem] text-danger">Use a full https:// link.</p>}
    </div>
  )
}

// ---------- Difficulty feedback ----------
export function DifficultyFeedback({ task }: { task: Task }) {
  const { states, actions } = useApp()
  const cur = states[task.id]?.difficulty ?? null
  const opts = [
    { v: 'easy', label: 'Too easy' },
    { v: 'right', label: 'About right' },
    { v: 'hard', label: 'Too hard' },
  ] as const
  return (
    <div>
      <p className="label" id={`diff-${task.id}`}>
        How did the difficulty feel?
      </p>
      <div className="segmented" role="group" aria-labelledby={`diff-${task.id}`}>
        {opts.map((o) => (
          <button key={o.v} type="button" className="tab" aria-pressed={cur === o.v} onClick={() => actions.saveFields(task.id, { difficulty: cur === o.v ? null : o.v }, 'Saved difficulty')}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="hint mt-1">Your rating is kept separate from recorded outcomes.</p>
    </div>
  )
}

// ---------- Status + topic correction ----------
export function StatusControls({ task }: { task: Task }) {
  const { states, actions } = useApp()
  const s = states[task.id]
  const status = s?.status ?? 'todo'
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label" htmlFor={`st-${task.id}`}>
          Status
        </label>
        <select id={`st-${task.id}`} className="field w-36" value={status} onChange={(e) => actions.setStatus(task.id, e.target.value as TaskStatus)}>
          {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((k) => (
            <option key={k} value={k}>
              {STATUS_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      {task.origin === 'workbook' && (
        <div>
          <label className="label" htmlFor={`tp-${task.id}`}>
            Primary topic
          </label>
          <select
            id={`tp-${task.id}`}
            className="field w-72"
            value={s?.topicOverride ?? task.catalogTopic}
            onChange={(e) => actions.saveFields(task.id, { topicOverride: e.target.value === task.catalogTopic ? '' : e.target.value }, 'Corrected topic')}
          >
            {CATALOG_TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
                {t === task.catalogTopic ? ' (workbook)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}
      <button className="btn" onClick={() => actions.setDeferred(task.id, !s?.deferred)} aria-pressed={!!s?.deferred}>
        {s?.deferred ? 'Undefer' : 'Defer'}
      </button>
    </div>
  )
}

export function CompletionHistory({ task }: { task: Task }) {
  const { states } = useApp()
  const h = states[task.id]?.history ?? []
  if (!h.length) return null
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-ink-3">Status history ({h.length})</summary>
      <ol className="mt-2 space-y-1 text-ink-2">
        {[...h].reverse().map((e, i) => (
          <li key={i} className="tabular-nums">
            {formatDate(e.localDate, 'weekday')} · {STATUS_LABEL[e.from]} → {STATUS_LABEL[e.to]}
          </li>
        ))}
      </ol>
    </details>
  )
}
