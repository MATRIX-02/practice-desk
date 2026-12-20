import { useId, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowRight, ChevronDown, Clock, CodeXml, Focus, Hammer, MonitorPlay, PencilLine, Play } from 'lucide-react'
import { useApp } from '../data/AppData'
import { formatClock } from '../domain/curriculum'
import { formatDate, formatMinutes } from '../domain/dates'
import type { Task } from '../domain/types'
import { isCodeTask } from '../domain/codeTasks'
import { CheckBox, CopyLink, ResourceLink, StatusBadge, TopicTag, cx } from '../ui/ui'
import { viewTask } from './taskDisplay'
import { AttemptPanel, CompletionHistory, DifficultyFeedback, SavedText, StatusControls } from './TaskParts'
import { useReveal } from '../ui/motion'
import { ManualLog } from './focus/FocusTimer'
import { useTimerState } from './timer'

const KIND_ICON = { practice: PencilLine, lesson: MonitorPlay, build: Hammer }

export function TaskRow({ task, isNext, movedTo, optional, defaultOpen = false }: { task: Task; isNext?: boolean; movedTo?: string | null; optional?: boolean; defaultOpen?: boolean }) {
  const { states, actions } = useApp()
  const s = states[task.id]
  const status = s?.status ?? 'todo'
  const done = status === 'done'
  const v = viewTask(task, s)
  const codeTask = isCodeTask(task)
  const [open, setOpen] = useState(defaultOpen)
  const { pathname } = useLocation()
  const detailsRef = useReveal<HTMLDivElement>(open)
  const detailsId = useId()
  const reqId = useId()
  const Icon = KIND_ICON[task.kind]
  const timerState = useTimerState()
  const timing = timerState?.taskId === task.id
  const range = v.boundary?.range

  return (
    <li
      id={`task-${task.id}`}
      data-task={task.id}
      data-next={isNext || undefined}
      className={cx(
        'group relative scroll-mt-24 overflow-hidden rounded-lg border transition-colors duration-200',
        isNext ? 'border-edge shadow-[var(--lift-1)]' : 'border-rule-strong hover:border-edge',
        done ? 'bg-sunk' : 'bg-raised',
        movedTo && 'opacity-70',
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-3.5 py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-4">
        <div className="pt-0.5">
          <CheckBox
            checked={done}
            label={`${done ? 'Uncheck' : 'Check'} ${v.kindLabel.toLowerCase()}: ${v.heading}`}
            describedBy={reqId}
            onChange={(c) => void actions.toggle(task.id, c)}
            disabled={!!movedTo}
          />
        </div>
        <div className="min-w-0">
          <h3 className={cx('text-[17px] leading-snug font-semibold tracking-[-0.01em]', done && 'text-ink-2 line-through decoration-ink-3/40')}>
            {v.heading}
            {isNext && !done && (
              <span className="gold-chip ml-2 align-[2px]">
                Next up <ArrowRight size={11} aria-hidden />
              </span>
            )}
          </h3>
          {v.lines.map((l, i) => (
            <p key={i} className="text-sm text-ink-2">
              {l}
            </p>
          ))}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-ink-3">
            <Icon size={13} strokeWidth={1.75} aria-hidden />
            <span>{v.kindLabel}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock size={12} strokeWidth={1.75} aria-hidden />
              {formatMinutes(task.minutes)}
            </span>
            {task.origin === 'workbook' && task.day !== undefined && (
              <>
                <span aria-hidden>·</span>
                <span className="tabular-nums">Workbook day {task.day}</span>
              </>
            )}
            {task.origin === 'supplemental' && <span className="tag">Supplemental</span>}
            {task.reviewOf && <span className="tag">Planned repeat</span>}
            {optional && <span className="tag">Optional</span>}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <TopicTag topic={task.topic} corrected={!!s?.topicOverride} />
            {task.pattern && <span className="text-xs text-ink-3">{task.pattern}</span>}
            {s?.deferred && <span className="tag">Deferred · still incomplete</span>}
            {movedTo && <span className="text-xs font-medium text-ink-2">Moved to {formatDate(movedTo, 'weekday')}</span>}
            {timing && (
              <span className="tag">{timerState.startedAt ? 'Timer running' : 'Timer paused'}</span>
            )}
          </div>

          {/* Resource boundary: exact range or heading, with runtime separate from budget */}
          {(v.boundary || v.url || codeTask) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {v.url && (
                <ResourceLink url={v.url} primary={isNext && !done} className="btn-sm">
                  {range ? <Play size={13} aria-hidden /> : null}
                  {v.actionLabel}
                </ResourceLink>
              )}
              {v.url && <CopyLink url={v.url} iconOnly />}
              {codeTask && !movedTo && <Link to={`/practice/${task.id}/code`} className={cx('btn btn-sm', isNext && !v.url && 'btn-primary')}><CodeXml size={14} /> Code</Link>}
              {range ? (
                <span className="text-sm text-ink-2">
                  <span className="code">
                    {range.startText} to {range.endText}
                  </span>
                  <span className="ml-2 text-[0.8125rem] text-ink-3">
                    {v.boundary!.label} · {formatClock(range.runtimeSec)} of video in a {task.minutes} min slot
                  </span>
                </span>
              ) : v.boundary ? (
                <span className="text-sm text-ink-2">
                  <span className="text-ink-3">{task.kind === 'lesson' ? 'Stop at: ' : 'Scope: '}</span>
                  {v.boundary.label}
                </span>
              ) : null}
            </div>
          )}
          <p id={reqId} className="mt-2 text-[12.5px] text-ink-3">
            {task.kind === 'build' && task.origin === 'workbook' ? (
              <>
                <span className="font-semibold text-ink">Done when</span> the program does exactly what the instruction above says. Attaching a commit is optional.
              </>
            ) : (
              v.requirement
            )}
          </p>
        </div>
        <div className="col-start-2 mt-2 flex items-center gap-2 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:flex-col sm:items-end sm:justify-between">
          <StatusBadge status={status} />
          <div className="ml-auto flex flex-wrap items-center gap-1 sm:ml-0 sm:flex-col">
            {!movedTo && (
              <Link className="btn btn-sm" to={`/practice/${task.id}`} state={{ day: pathname }}>
                <Focus size={14} aria-hidden /> Focus
              </Link>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm ml-auto sm:ml-0"
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? 'Less' : 'Details'}
              <ChevronDown size={14} aria-hidden className={cx('transition-transform duration-200', open && 'rotate-180')} />
            </button>
          </div>
        </div>
      </div>
      <div ref={detailsRef} id={detailsId} hidden={!open} className="space-y-5 border-t border-rule bg-paper/50 px-3.5 py-5 sm:px-4 sm:pl-[3rem]">
        {open && (
          <>
            <ManualLog task={task} />
            {v.isCoding && <AttemptPanel task={task} />}
            {!v.isCoding && task.kind === 'practice' && <AttemptPanel task={task} compact />}
            <div className="grid gap-4 md:grid-cols-2">
              <SavedText task={task} field="notes" label={task.kind === 'lesson' ? 'Lesson notes' : 'Notes'} placeholder={task.kind === 'lesson' ? 'Three things you can recall without the video' : 'Approach, gotchas, what to remember'} />
              <div className="space-y-4">
                {v.isCoding && <SavedText task={task} field="solutionUrl" label="Saved solution URL" type="url" multiline={false} placeholder="https://github.com/…" />}
                {task.kind === 'build' && <SavedText task={task} field="evidenceUrl" label="Commit or evidence URL (optional)" type="url" multiline={false} placeholder="https://github.com/you/repo/commit/…" />}
                <DifficultyFeedback task={task} />
              </div>
            </div>
            <StatusControls task={task} />
            <CompletionHistory task={task} />
          </>
        )}
      </div>
    </li>
  )
}
