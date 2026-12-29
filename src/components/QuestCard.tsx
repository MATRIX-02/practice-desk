import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronDown, CodeXml, DoorOpen, Hammer, MonitorPlay, Play, Swords } from 'lucide-react'
import { useApp } from '../data/AppData'
import { formatClock } from '../domain/curriculum'
import { formatDate, formatMinutes } from '../domain/dates'
import { STAT_NAME, STAT_OF } from '../domain/game'
import { taskXp } from '../domain/power'
import type { Task } from '../domain/types'
import { isCodeTask } from '../domain/codeTasks'
import { CopyLink, Orb, ResourceLink, StatusBadge, cx } from '../ui/ui'
import { viewTask } from './taskDisplay'
import { AttemptPanel, CompletionHistory, DifficultyFeedback, ManualLog, SavedText, StatusControls } from './TaskParts'
import { useReveal } from '../ui/motion'
import { GatePicture } from '../art/Scene'

const KIND_ICON = { practice: Swords, lesson: MonitorPlay, build: Hammer }

/** One task as a gate to clear, painted across its card. The next one is the largest. */
export function QuestCard({ task, isNext, movedTo, optional }: { task: Task; isNext?: boolean; movedTo?: string | null; optional?: boolean }) {
  const { states, actions } = useApp()
  const s = states[task.id]
  const status = s?.status ?? 'todo'
  const done = status === 'done'
  // Finished just now, not on arrival: the card answers once.
  const was = useRef(done)
  const [cleared, setCleared] = useState(false)
  useEffect(() => {
    if (done !== was.current) setCleared(done)
    was.current = done
  }, [done])
  const next = isNext && !done
  const v = viewTask(task, s)
  const codeTask = isCodeTask(task)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const detailsRef = useReveal<HTMLDivElement>(open)
  const detailsId = useId()
  const reqId = useId()
  const Icon = KIND_ICON[task.kind]
  const range = v.boundary?.range
  const facts = [task.topic + (s?.topicOverride ? ' (edited)' : ''), task.pattern, task.origin === 'workbook' && task.day !== undefined && `Workbook day ${task.day}`].filter(Boolean)

  return (
    <li id={`task-${task.id}`} data-task={task.id} data-kind={task.kind} data-next={next || undefined} data-open={open || undefined} data-status={status} data-cleared={cleared || undefined} className="quest scroll-mt-24">
      <div className="quest-gate">
        <GatePicture look={done ? 'clear' : task.kind} />
      </div>
      <Orb
        checked={done}
        icon={<Icon size={18} strokeWidth={2.2} />}
        label={`${done ? 'Uncheck' : 'Check'} ${v.kindLabel.toLowerCase()}: ${v.heading}`}
        describedBy={reqId}
        onChange={(c) => void actions.toggle(task.id, c)}
        disabled={!!movedTo}
      />
      <p className="quest-gain">
        {done ? 'Cleared' : `+${taskXp(task)} XP`}
        <span className="sr-only">,</span> <span>{done ? `+${taskXp(task)} XP` : `${STAT_NAME[STAT_OF[task.kind]]} +1`}</span>
      </p>
      <div className="quest-body">
        <p className="quest-kind">
          {v.kindLabel} <span>{formatMinutes(task.minutes)}</span>
          {next && <span className="sys-chip">Next up</span>}
          {status !== 'todo' && <StatusBadge status={status} />}
        </p>
        <h3 className="quest-title">{v.heading}</h3>
        {v.lines.map((l, i) => (
          <p key={i} className="font-medium">
            {l}
          </p>
        ))}
        {/* Resource boundary: exact range or heading, with runtime separate from budget */}
        {v.boundary && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {range && (
              <span className="code">
                {range.startText} to {range.endText}
              </span>
            )}
            <span>
              {!range && (task.kind === 'lesson' ? 'Stop at: ' : 'Scope: ')}
              {v.boundary.label}
              {range && next && ` · ${formatClock(range.runtimeSec)} of video`}
            </span>
          </p>
        )}
        <p className="mt-1 text-sm text-ink-3">{facts.join(' · ')}</p>
        {(task.origin === 'supplemental' || task.reviewOf || optional || s?.deferred || movedTo) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {task.origin === 'supplemental' && <span className="tag">Supplemental</span>}
            {task.reviewOf && <span className="tag">Planned repeat</span>}
            {optional && <span className="tag">Optional</span>}
            {s?.deferred && <span className="tag">Deferred, not finished</span>}
            {movedTo && <span className="tag">Moved to {formatDate(movedTo, 'weekday')}</span>}
          </div>
        )}
        <p id={reqId} className={cx('mt-2 max-w-[62ch] text-sm text-ink-2', !open && 'sr-only')}>
          {task.kind === 'build' && task.origin === 'workbook' ? (
            <>
              <span className="font-bold text-ink">Done when</span> the program does exactly what the instruction above says. Attaching a commit is optional.
            </>
          ) : (
            v.requirement
          )}
        </p>
        <div className="quest-acts">
          {v.url && (
            <ResourceLink url={v.url} primary={next} className="quest-main">
              {range ? <Play size={13} fill="currentColor" aria-hidden /> : null}
              {v.actionLabel}
            </ResourceLink>
          )}
          {codeTask && !movedTo && (
            <Link to={`/practice/${task.id}/code`} className={cx('btn', next && !v.url && 'btn-primary', !v.url && 'quest-main')}>
              <CodeXml size={16} aria-hidden /> Code
            </Link>
          )}
          <button type="button" className="btn btn-ghost" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen((o) => !o)}>
            {open ? 'Less' : 'Details'}
            <ChevronDown size={15} aria-hidden className={cx('transition-transform duration-200', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      <div ref={detailsRef} id={detailsId} hidden={!open} className="quest-more space-y-6">
        {open && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ManualLog task={task} />
              <div className="flex flex-wrap items-center gap-2">
                {v.url && <CopyLink url={v.url} />}
                {!movedTo && (
                  <Link className="btn btn-ghost" to={`/practice/${task.id}`} state={{ day: pathname }}>
                    <DoorOpen size={16} aria-hidden /> Open full page
                  </Link>
                )}
              </div>
            </div>
            {task.kind === 'practice' && <AttemptPanel task={task} compact={!v.isCoding} />}
            <div className="grid gap-6 md:grid-cols-2">
              <SavedText task={task} field="notes" label={task.kind === 'lesson' ? 'Lesson notes' : 'Notes'} placeholder={task.kind === 'lesson' ? 'Three things you can recall without the video' : 'Approach, gotchas, what to remember'} />
              <div className="space-y-5">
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
