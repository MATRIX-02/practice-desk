import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, Circle, CircleDashed, CloudOff, Copy, ExternalLink as ExtIcon, Loader2, RotateCcw, RotateCw, X } from 'lucide-react'
import { useApp } from '../data/AppData'
import { STATUS_LABEL } from '../domain/status'
import type { TaskStatus } from '../domain/types'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

// ---------- Status (icon + word; never colour alone) ----------
const STATUS_ICON: Record<TaskStatus, typeof Circle> = { todo: Circle, started: CircleDashed, revisit: RotateCcw, done: Check }

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  const Icon = STATUS_ICON[status]
  const tone = status === 'done' ? 'text-ink' : status === 'revisit' ? 'text-amber-ink' : status === 'started' ? 'text-ink' : 'text-ink-3'
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap', tone, className)}>
      <Icon size={14} strokeWidth={2.5} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  )
}

// ---------- Checkbox ----------
export function CheckBox({ checked, onChange, label, disabled, describedBy }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; describedBy?: string }) {
  return (
    <label className="relative -m-2 inline-flex cursor-pointer items-center justify-center p-2 [@media(pointer:coarse)]:-m-3 [@media(pointer:coarse)]:p-3">
      <input
        type="checkbox"
        className="peer absolute inset-0 cursor-pointer opacity-0"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className={cx(
          'grid size-6 place-items-center rounded-sm border-2 transition-[background-color,border-color,box-shadow] duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)]',
          checked ? 'border-pick bg-pick text-on-pick' : 'border-edge',
        )}
      >
        {checked && <Check size={14} strokeWidth={3} className="animate-rise" />}
      </span>
    </label>
  )
}

/** The check on a task: shows what kind of work it is until it is done. */
export function Orb({ checked, onChange, label, disabled, describedBy, icon }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; describedBy?: string; icon: ReactNode }) {
  return (
    <label className="orb">
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={label} aria-describedby={describedBy} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden>{checked ? <Check size={20} strokeWidth={3} /> : icon}</span>
    </label>
  )
}

// ---------- Meter (bar + raw counts) ----------
export function Meter({ num, den, label, tone = 'leaf', className }: { num: number; den: number; label: string; tone?: 'leaf' | 'amber' | 'ink'; className?: string }) {
  const pct = den === 0 ? 0 : Math.min(100, (num / den) * 100)
  const fill = tone === 'amber' ? 'bg-amber-rich' : tone === 'leaf' ? 'bg-leaf' : 'bg-ink-3'
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={den} aria-valuenow={num} aria-valuetext={`${num} of ${den}`} className="h-1.5 flex-1 overflow-hidden bg-track">
        <div className={cx('h-full transition-[width] duration-300', fill)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm whitespace-nowrap text-ink-2">
        {num} / {den}
      </span>
    </div>
  )
}

export function Pct({ num, den, empty = 'No attempts yet' }: { num: number; den: number; empty?: string }) {
  if (den === 0) return <span className="text-ink-3">{empty}</span>
  return (
    <span className="tabular-nums">
      {Math.round((num / den) * 100)}% <span className="text-ink-3">({num} / {den})</span>
    </span>
  )
}

// ---------- Dialog (native, focus-trapped by the browser) ----------
export function Dialog({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className={cx(
        'win m-auto max-h-[min(88dvh,760px)] w-[calc(100vw-1.5rem)] overflow-visible !p-0 text-ink backdrop:bg-[var(--scrim)] open:flex open:flex-col open:opens',
        wide ? 'max-w-3xl' : 'max-w-lg',
      )}
    >
      <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-2">
        <h2 id={id} className="display text-[1.7rem]">
          {title}
        </h2>
        <button className="btn btn-ghost btn-sm btn-icon" onClick={onClose} aria-label="Close dialog">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule px-6 py-4">{footer}</div>}
    </dialog>
  )
}

// ---------- Field ----------
export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 flex items-center gap-1 text-sm text-danger" id={`${htmlFor}-error`}>
          <AlertTriangle size={13} aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p className="hint mt-1">{hint}</p>
      ) : null}
    </div>
  )
}

// ---------- Empty state ----------
export function Empty({ title, children, action, icon, bare }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode; bare?: boolean }) {
  return (
    <div className={cx('flex flex-col items-start gap-2', bare ? 'py-2' : 'panel')}>
      <div className="flex items-center gap-2 text-[1.1rem] font-bold text-ink">
        {icon}
        {title}
      </div>
      {children && <div className="max-w-prose text-sm text-ink-2">{children}</div>}
      {action}
    </div>
  )
}

// ---------- External resource ----------
export function ResourceLink({ url, children, className, primary }: { url: string; children: ReactNode; className?: string; primary?: boolean }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cx('btn', primary && 'btn-primary', className)}>
      {children}
      <ExtIcon size={13} aria-hidden className="opacity-70" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

export function CopyLink({ url, label = 'Copy link', iconOnly }: { url: string; label?: string; iconOnly?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const t = setTimeout(() => setState('idle'), 1800)
    return () => clearTimeout(t)
  }, [state])
  return (
    <button
      type="button"
      className={cx('btn btn-ghost btn-sm', iconOnly && 'btn-icon')}
      aria-label={iconOnly ? (state === 'copied' ? 'Link copied' : state === 'failed' ? 'Copy blocked by the browser' : label) : undefined}
      title={iconOnly ? (state === 'copied' ? 'Copied' : label) : undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          setState('copied')
        } catch {
          setState('failed')
        }
      }}
    >
      <span className="grid size-[13px] place-items-center">{state === 'copied' ? <Check size={13} /> : <Copy size={13} />}</span>
      <span className={cx('grid', iconOnly && 'sr-only')} aria-live="polite">
        <span className={cx('col-start-1 row-start-1', state !== 'idle' && 'invisible')}>{label}</span>
        <span className={cx('col-start-1 row-start-1', state !== 'copied' && 'invisible')}>
          {state === 'copied' ? 'Copied' : ''}
        </span>
        <span className={cx('col-start-1 row-start-1 text-danger', state !== 'failed' && 'invisible')}>{state === 'failed' ? 'Copy blocked' : ''}</span>
      </span>
    </button>
  )
}

// ---------- Sync indicator ----------
export function SyncIndicator({ compact, short }: { compact?: boolean; short?: boolean }) {
  const { sync } = useApp()
  const map = {
    saved: { icon: <Check size={13} strokeWidth={2.25} aria-hidden />, text: short ? 'Saved' : 'All changes saved', tone: 'text-ink-3' },
    saving: { icon: <Loader2 size={13} aria-hidden className="animate-spin" />, text: short ? 'Saving…' : `Saving${sync.pending > 1 ? ` ${sync.pending} changes` : ''}…`, tone: 'text-ink-2' },
    offline: { icon: <CloudOff size={13} aria-hidden />, text: short ? `Offline${sync.pending ? ` · ${sync.pending}` : ''}` : sync.pending ? `Offline · ${sync.pending} waiting to sync` : 'Offline · changes will sync', tone: 'text-amber-ink' },
    error: { icon: <AlertTriangle size={13} aria-hidden />, text: 'Save failed', tone: 'text-danger' },
  }[sync.state]
  return (
    <div role="status" aria-live="polite" className={cx('flex items-center gap-1.5 text-xs', compact ? 'px-1' : map.tone)} data-sync={sync.state}>
      {!(compact && sync.state === 'saved') && map.icon}
      <span className={compact ? 'sr-only' : ''}>{map.text}</span>
    </div>
  )
}

// ---------- Toasts: undo + save errors ----------
export function Toasts() {
  const { undo, dismissUndo, sync } = useApp()
  const [hidden, setHidden] = useState<string | null>(null)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(dismissUndo, 8000)
    return () => clearTimeout(t)
  }, [undo, dismissUndo])
  const showError = sync.state === 'error' && hidden !== sync.message
  // On wide screens they keep to the left, so the hunter and the level at their feet stay clear.
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-3 lg:bottom-6 lg:items-start lg:pl-[140px]" aria-live="polite">
      {showError && (
        <div role="alert" className="win pointer-events-auto flex max-w-xl items-start gap-3 !px-5 !py-3 text-sm animate-rise">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
          <p className="flex-1">{sync.message}</p>
          {sync.retry && (
            <button className="btn btn-sm" onClick={() => sync.retry?.()}>
              <RotateCw size={13} aria-hidden /> Retry
            </button>
          )}
          <button className="btn btn-ghost btn-sm btn-icon" aria-label="Dismiss" onClick={() => setHidden(sync.message ?? '')}>
            <X size={14} />
          </button>
        </div>
      )}
      {undo && (
        <div key={undo.id} className="win pointer-events-auto flex max-w-full items-center gap-3 !py-2.5 !pr-3 !pl-6 text-sm font-semibold animate-rise">
          <span className="line-clamp-2 max-w-[24rem]">{undo.label}</span>
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              undo.run()
              dismissUndo()
            }}
          >
            <RotateCcw size={13} aria-hidden /> Undo
          </button>
          <button className="btn btn-ghost btn-sm btn-icon" aria-label="Dismiss" onClick={dismissUndo}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton', className)} />
}

export function TopicTag({ topic, corrected }: { topic: string; corrected?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-2" title={corrected ? 'Topic corrected by you' : undefined}>
      {topic}
      {corrected && <span className="text-ink-3">(edited)</span>}
    </span>
  )
}
