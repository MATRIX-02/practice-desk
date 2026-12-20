import { useMemo, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, Check, CodeXml, Eye, EyeOff, ListChecks } from 'lucide-react'
import { useApp } from '../data/AppData'
import { CODING_EXERCISES, DESIGN_PROMPTS, PROJECT_EXERCISES, RECALL_PROMPTS, practiceModeOf, type PracticeMode } from '../domain/content'
import { titleLines } from '../domain/curriculum'
import { formatDate, formatMinutes } from '../domain/dates'
import { RESULT_LABEL, STAGE_LABEL } from '../domain/reviews'
import type { AttemptResult, Task } from '../domain/types'
import { viewTask } from '../components/taskDisplay'
import { AttemptPanel, DifficultyFeedback, SavedText } from '../components/TaskParts'
import { FocusTimer } from '../components/focus/FocusTimer'
import { elapsed, useTimerState } from '../components/timer'
import { CheckBox, CopyLink, Empty, ResourceLink, StatusBadge, cx } from '../ui/ui'

const MODE_LABEL: Record<PracticeMode, string> = { coding: 'Coding', recall: 'Concept recall', design: 'System design', project: 'Project work', lesson: 'Lesson' }

export default function PracticeSessionPage() {
  const day = useLocation().state?.day
  const { taskId } = useParams()
  const [params] = useSearchParams()
  const reviewId = params.get('review') ?? undefined
  const { taskById, states, reviews, actions } = useApp()
  const task = taskId ? taskById.get(taskId) : undefined
  if (!task)
    return (
      <Empty title="Exercise not found" action={<Link className="btn btn-sm" to="/practice">Back to Practice</Link>}>
        No task has the ID “{taskId}”. Task IDs such as d004-practice are permanent.
      </Empty>
    )
  const mode = practiceModeOf(task)
  const review = reviewId ? reviews.find((r) => r.id === reviewId) : undefined
  const v = viewTask(task, states[task.id])
  return (
    <div className="max-w-4xl xl:max-w-none">
      <Link to={review ? '/reviews' : day ?? '/practice'} className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={14} aria-hidden /> {review ? 'Reviews' : day ? 'Back to checklist' : 'Practice'}
      </Link>
      <header className="mt-3 border-b border-rule pb-4">
        <h1 className="display text-[2.5rem] sm:text-[2.875rem]">{v.heading}</h1>
        {v.lines.map((l, i) => (
          <p key={i} className="text-ink-2">
            {l}
          </p>
        ))}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
          <span className="tag">{MODE_LABEL[mode]}</span>
          {task.origin === 'supplemental' && <span className="rounded-xs border border-rule-strong px-1.5">Supplemental · not part of the workbook</span>}
          {task.origin === 'workbook' && <span className="tabular-nums">Workbook day {task.day} · {task.id}</span>}
          <span className="tabular-nums">{formatMinutes(task.minutes)}</span>
          <span>{task.topic}</span>
          <StatusBadge status={states[task.id]?.status ?? 'todo'} />
          <Link className="btn btn-primary" to={`/practice/${task.id}/code${reviewId ? '?review=' + encodeURIComponent(reviewId) : ''}`}>
            <CodeXml size={15} /> Code &amp; GitHub
          </Link>
        </div>
        {review && (
          <div className="mt-4 rounded-md border border-amber-rich bg-raised px-4 py-3 text-sm">
            <p className="font-semibold">
              {STAGE_LABEL[review.stage]} · due {formatDate(review.dueDate, 'weekday')}
              {review.optional ? ' · optional' : ''}
            </p>
            <p className="mt-0.5 text-ink-2">
              {review.stage === 'practice' && review.state === 'open' && <button className="btn mr-2" onClick={() => actions.finishPractice(review)}>Finish extra practice</button>}
              Last time: {review.priorOutcome ? RESULT_LABEL[review.priorOutcome] : '—'}
              {review.mistake ? ` · “${review.mistake}”` : ''}
              {review.mistakeType ? ` (${review.mistakeType})` : ''}
            </p>
          </div>
        )}
      </header>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="xl:sticky xl:top-5 xl:col-start-2 xl:row-start-1"><FocusTimer key={task.id} task={task} /></div>
        <div key={task.id} className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-1">
          {mode === 'coding' && <CodingMode task={task} reviewId={reviewId} />}
          {mode === 'recall' && <RecallMode task={task} reviewId={reviewId} />}
          {mode === 'design' && <DesignMode task={task} />}
          {mode === 'project' && <ProjectMode task={task} />}
          {mode === 'lesson' && <LessonMode task={task} />}
        </div>
      </div>
    </div>
  )
}

function ResourceBar({ task }: { task: Task }) {
  const { states } = useApp()
  const v = viewTask(task, states[task.id])
  if (!v.url && !v.boundary) return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-rule bg-raised px-4 py-3">
      {v.url && (
        <ResourceLink url={v.url} primary>
          {v.actionLabel}
        </ResourceLink>
      )}
      {v.boundary?.range ? (
        <span className="text-sm">
          <span className="mono rounded-xs bg-sunk px-1.5 py-0.5">
            {v.boundary.range.startText} to {v.boundary.range.endText}
          </span>{' '}
          <span className="text-ink-3">{v.boundary.label}</span>
        </span>
      ) : v.boundary ? (
        <span className="text-sm text-ink-2">
          <span className="text-ink-3">Scope: </span>
          {v.boundary.label}
        </span>
      ) : null}
      {v.url && <CopyLink url={v.url} />}
    </div>
  )
}

function CodingMode({ task, reviewId }: { task: Task; reviewId?: string }) {
  const offline = CODING_EXERCISES.find((c) => c.id === task.id)
  const [reveal, setReveal] = useState(!reviewId)
  const { states } = useApp()
  const sol = states[task.id]?.solutionUrl
  return (
    <>
      {offline ? (
        <div className="rounded-md border border-rule bg-raised p-4">
          <p className="text-xs font-semibold text-ink-3">Offline exercise · no external link</p>
          <p className="mt-1">{offline.statement}</p>
          <ul className="mono mt-2 space-y-0.5 text-sm text-ink-2">
            {offline.examples.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <ResourceBar task={task} />
      )}
      <SavedText task={task} field="scratchpad" label="Scratchpad (stays in your browser account; never executed)" rows={10} placeholder={'// Sketch your solution here\nclass Solution {\n}'} />
      <div className="grid gap-4 md:grid-cols-2">
        <SavedText task={task} field="outline" label="Approach, complexity and edge cases" rows={6} placeholder={'Approach:\nTime: O(n)  Space: O(n)\nEdge cases: empty array, all equal…'} />
        <div className="space-y-4">
          {reveal ? (
            <SavedText task={task} field="solutionUrl" label="Saved solution URL" type="url" multiline={false} placeholder="https://github.com/…" />
          ) : (
            <div>
              <p className="label">Saved solution</p>
              <button className="btn" onClick={() => setReveal(true)}>
                <Eye size={14} aria-hidden /> {sol ? 'Reveal saved solution' : 'Show solution field'}
              </button>
              <p className="hint mt-1">Hidden during reviews so the retry is a fresh attempt.</p>
            </div>
          )}
          {reveal && reviewId && sol && (
            <button className="btn btn-ghost btn-sm" onClick={() => setReveal(false)}>
              <EyeOff size={13} aria-hidden /> Hide again
            </button>
          )}
          <DifficultyFeedback task={task} />
        </div>
      </div>
      <section className="rounded-md border border-rule bg-raised p-4" aria-label="Record outcome">
        <AttemptPanel task={task} reviewId={reviewId} />
      </section>
    </>
  )
}

function RecallMode({ task, reviewId }: { task: Task; reviewId?: string }) {
  const p = RECALL_PROMPTS.find((r) => r.id === task.id)
  const { actions } = useApp()
  const t = useTimerState()
  const [answer, setAnswer] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [checks, setChecks] = useState<Record<string, boolean>>({})
  const [saved, setSaved] = useState<string | null>(null)
  if (!p) return <LessonMode task={task} />
  const hit = Object.values(checks).filter(Boolean).length
  const result: AttemptResult = hit === p.rubric.length ? 'independent' : hit === 0 ? 'failed' : 'hint'
  return (
    <>
      <div className="rounded-md border border-rule bg-raised p-4">
        <p className="label">Prompt</p>
        <p className="text-[1.02rem]">{p.prompt}</p>
      </div>
      <div>
        <label className="label" htmlFor="recall-answer">
          Explain it from memory first
        </label>
        <textarea id="recall-answer" className="field" rows={7} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write your explanation before revealing the checklist." />
      </div>
      {!revealed ? (
        <button className="btn btn-primary" disabled={answer.trim().length < 20} onClick={() => setRevealed(true)}>
          <ListChecks size={15} aria-hidden /> Reveal the checklist
        </button>
      ) : (
        <section className="rounded-md border border-rule bg-raised p-4" aria-label="Answer rubric">
          <p className="label">Expected points: tick the ones your answer covered</p>
          <ul className="space-y-2">
            {p.rubric.map((r) => (
              <li key={r} className="flex items-start gap-3">
                <CheckBox checked={!!checks[r]} label={r} onChange={(v) => setChecks((c) => ({ ...c, [r]: v }))} />
                <span className="text-sm">{r}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-2">
            Source:{' '}
            <a className="link" href={p.source.url} target="_blank" rel="noopener noreferrer">
              {p.source.title}
            </a>
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule pt-3">
            <span className="text-sm">
              {hit} of {p.rubric.length} points → recorded as <strong>{RESULT_LABEL[result]}</strong>
            </span>
            <button
              className="btn btn-primary"
              onClick={async () => {
                await actions.saveFields(task.id, { notes: answer }, 'Saved recall answer')
                const out = await actions.recordAttempt(task.id, { result, kind: 'recall', rubric: Object.fromEntries(p.rubric.map((r, i) => [`p${i + 1}`, !!checks[r]])), elapsedSec: t?.taskId === task.id ? elapsed(t) : undefined, reviewId })
                if (out) setSaved(result === 'independent' ? 'Saved. All points covered.' : 'Saved. A retry is scheduled in two days.')
              }}
            >
              Save recall
            </button>
            <span role="status" className="text-sm text-ink-2">
              {saved}
            </span>
          </div>
        </section>
      )}
    </>
  )
}

const GENERIC_DESIGN_RUBRIC = {
  'Frontend system design': ['States requirements and scope', 'State ownership is clear with no duplicated state', 'API contract, pagination and error states defined', 'Accessibility: roles, keyboard and focus', 'Rendering performance considered', 'Race conditions handled'],
  'Backend system design': ['Requirements and estimates (average and peak)', 'Storage model with keys and indexes', 'Consistency and concurrency handled', 'Reliability: retries, idempotency, outbox', 'Names one trade-off and an alternative'],
}

function DesignMode({ task }: { task: Task }) {
  const prompt = DESIGN_PROMPTS.find((d) => d.id === task.id)
  const { actions, states } = useApp()
  const t = useTimerState()
  const rubric = prompt?.rubric ?? GENERIC_DESIGN_RUBRIC[task.topic as keyof typeof GENERIC_DESIGN_RUBRIC] ?? GENERIC_DESIGN_RUBRIC['Backend system design']
  const outlineSeed = (prompt?.outline ?? ['Requirements', 'Data model', 'API', 'Architecture', 'Trade-offs']).map((h) => `## ${h}\n`).join('\n')
  const [checks, setChecks] = useState<Record<number, boolean>>({})
  const [saved, setSaved] = useState<string | null>(null)
  const hasOutline = !!states[task.id]?.outline
  const hit = Object.values(checks).filter(Boolean).length
  return (
    <>
      {prompt ? (
        <div className="rounded-md border border-rule bg-raised p-4">
          <p className="label">Prompt · {prompt.minutes} min</p>
          <p>{prompt.prompt}</p>
          <p className="mt-2 text-sm text-ink-3">
            Reference framework:{' '}
            <a className="link" href={prompt.source.url} target="_blank" rel="noopener noreferrer">
              {prompt.source.title}
            </a>
          </p>
        </div>
      ) : (
        <ResourceBar task={task} />
      )}
      {!hasOutline && (
        <button className="btn btn-sm" onClick={() => actions.saveFields(task.id, { outline: outlineSeed }, 'Started outline')}>
          Start from a section outline
        </button>
      )}
      <SavedText task={task} field="outline" label="Design outline (editable)" rows={12} />
      <SavedText task={task} field="evidenceUrl" label="Diagram or image link" type="url" multiline={false} placeholder="https://excalidraw.com/… or an image URL" />
      <section className="rounded-md border border-rule bg-raised p-4" aria-label="Self-review rubric">
        <p className="label">Self-review rubric</p>
        <ul className="space-y-2">
          {rubric.map((r, i) => (
            <li key={r} className="flex items-start gap-3">
              <CheckBox checked={!!checks[i]} label={r} onChange={(v) => setChecks((c) => ({ ...c, [i]: v }))} />
              <span className="text-sm">{r}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule pt-3">
          <span className="text-sm tabular-nums">
            {hit} of {rubric.length} met
          </span>
          <button
            className="btn btn-primary"
            onClick={async () => {
              const out = await actions.recordAttempt(task.id, { result: hit === rubric.length ? 'independent' : 'hint', kind: 'design', rubric: Object.fromEntries(rubric.map((_, i) => [`r${i + 1}`, !!checks[i]])), elapsedSec: t?.taskId === task.id ? elapsed(t) : undefined })
              if (out) setSaved('Rubric saved. It appears in Reports for this topic.')
            }}
          >
            Save self-review
          </button>
          <span role="status" className="text-sm text-ink-2">
            {saved}
          </span>
        </div>
      </section>
    </>
  )
}

function ProjectMode({ task }: { task: Task }) {
  const ex = PROJECT_EXERCISES.find((p) => p.id === task.id)
  const { states, actions } = useApp()
  const s = states[task.id]
  const criteria = useMemo(() => ex?.criteria ?? [task.title.replace(/\n/g, ' ')], [ex, task.title])
  const checklist = s?.checklist ?? {}
  const met = criteria.filter((_, i) => checklist[`c${i}`]).length
  const done = s?.status === 'done'
  return (
    <>
      <div className="rounded-md border border-rule bg-raised p-4">
        <p className="label">Deliverable</p>
        <p>{ex ? ex.deliverable : task.title}</p>
        {task.origin === 'workbook' && <p className="mt-2 text-xs text-ink-3">Part of the purchase approval app. Use fictional purchase data.</p>}
      </div>
      <section className="rounded-md border border-rule bg-raised p-4" aria-label="Acceptance criteria">
        <p className="label">Acceptance criteria</p>
        <ul className="space-y-2">
          {criteria.map((c, i) => (
            <li key={i} className="flex items-start gap-3">
              <CheckBox
                checked={!!checklist[`c${i}`]}
                label={c}
                onChange={(v) => {
                  void actions.saveFields(task.id, { checklist: { ...checklist, [`c${i}`]: v } }, 'Updated checklist')
                  if (s?.status !== 'started' && s?.status !== 'done') void actions.setStatus(task.id, 'started')
                }}
              />
              <span className={cx('text-sm', checklist[`c${i}`] && 'text-ink-2')}>{c}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-rule pt-3">
          <span className="text-sm tabular-nums">
            {met} of {criteria.length} criteria met
          </span>
          <button className="btn btn-primary" disabled={met < criteria.length || done} onClick={() => actions.toggle(task.id, true)}>
            <Check size={14} aria-hidden /> {done ? 'Completed' : 'Mark complete'}
          </button>
          {!done && <span className="text-xs text-ink-3">Progress is saved; you can resume later.</span>}
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <SavedText task={task} field="notes" label="Notes" />
        <SavedText task={task} field="evidenceUrl" label="Commit or evidence URL (optional)" type="url" multiline={false} placeholder="https://github.com/you/repo/commit/…" />
      </div>
    </>
  )
}

function LessonMode({ task }: { task: Task }) {
  const { states, actions, journal, today } = useApp()
  const watched = journal.some(e => e.taskId === task.id && e.kind === 'watched' && e.localDate === today)
  const done = states[task.id]?.status === 'done'
  const v = viewTask(task, states[task.id])
  return (
    <>
      <ResourceBar task={task} />
      {v.boundary?.range && (
        <p className="text-sm text-ink-2">
          The video segment runs {Math.round(v.boundary.range.runtimeSec / 60)} min. The {task.minutes} min slot also covers setup, coding along and recall.
        </p>
      )}
      {(v.boundary?.range || v.host?.includes('youtube')) && <button className="btn" disabled={watched} onClick={() => actions.recordWatched(task.id)}>
        {watched ? 'Logged as watched today' : 'Log video as watched'}
      </button>}
      <SavedText task={task} field="notes" label="Lesson notes" rows={6} placeholder="Three things you can recall without the video" />
      <button className="btn btn-primary" disabled={done} onClick={() => actions.toggle(task.id, true)}>
        <Check size={14} aria-hidden /> {done ? 'Lesson complete' : 'Mark lesson complete'}
      </button>
      <p className="text-xs text-ink-3">{titleLines(task.title).head} · Opening the link or finishing the timer never completes a lesson.</p>
    </>
  )
}
