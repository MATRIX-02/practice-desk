import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronDown, Pause, Play, Square, Timer, Trash2 } from 'lucide-react'
import { useApp } from '../../data/AppData'
import { formatSeconds } from '../../domain/dates'
import type { Task } from '../../domain/types'
import { Dialog } from '../../ui/ui'
import { viewTask } from '../taskDisplay'
import { elapsed, sessionPath, useTick, useTimer, useTimerState } from '../timer'
import { FocusDial } from './FocusDial'

export function DayTimer({ tasks }: { tasks: Task[] }) {
  const { taskById, states } = useApp()
  const t = useTimerState()
  const [picked, setPicked] = useState<string>()
  const options = tasks.filter((task) => states[task.id]?.status !== 'done')
  const selected = options.find((task) => task.id === picked)
  const task = t ? taskById.get(t.taskId) : selected ?? options[0]
  if (!task) return null
  const label = (item: Task) => viewTask(item, states[item.id]).heading
  return (
    <FocusTimer task={task}>
      {t || options.length < 2 ? (
        <Link className="block truncate text-sm underline underline-offset-4" to={t ? sessionPath(t) : `/practice/${task.id}`} title={label(task)}>{label(task)}</Link>
      ) : (
        <label className="relative flex min-w-0 items-center">
          <select aria-label="Task to focus on" className="w-full cursor-pointer appearance-none truncate rounded-sm border border-instrument-rule bg-instrument-raised py-2 pr-8 pl-3 text-sm" value={task.id} onChange={(e) => setPicked(e.target.value)}>
            {options.map((item) => <option value={item.id} key={item.id}>{label(item)}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-3" />
        </label>
      )}
    </FocusTimer>
  )
}

export function FocusTimer({ task, children }: { task: Task; children?: React.ReactNode }) {
  const { actions } = useApp()
  const timer = useTimer()
  const t = useTimerState()
  const [preset, setPreset] = useState({ taskId: task.id, minutes: task.minutes })
  function setTarget(minutes: number) {
    setPreset({ taskId: task.id, minutes })
  }
  const [discardId, setDiscardId] = useState<number>()
  const [shortSession, setShortSession] = useState<string>()
  const running = !!t && t.startedAt !== null
  useTick(running && t.taskId === task.id)
  const seconds = elapsed(t)
  const max = Math.max(120, task.minutes)
  const goal = t?.goal ?? (preset.taskId === task.id ? preset.minutes : task.minutes)
  const finished = seconds >= goal * 60
  const presets = [...new Set([15, 25, task.minutes])].sort((a, b) => a - b)
  const [params] = useSearchParams()
  const toggle = () => {
    setShortSession(undefined)
    if (running) timer.pause(task.id)
    else timer.start(task.id, goal, params.get('review') ?? undefined)
  }
  async function stop() {
    const result = timer.stop(task.id)
    if (!result) return
    if (result.seconds < 30) {
      setShortSession(task.id)
      return
    }
    await actions.logSession(task.id, result.seconds, result.firstStart, Date.now())
  }
  if (t && t.taskId !== task.id) {
    return (
      <div className="inset space-y-4 p-4 text-sm">
        <p>Another timer is {running ? 'running' : 'paused'}. <Link className="link" to={sessionPath(t)}>Return to that task</Link></p>
        <ManualLog task={task} />
      </div>
    )
  }
  return (
    <section className="focus-panel" aria-label="Focus timer">
      <div className="focus-body">
        <FocusDial goal={goal} max={max} onGoal={(n) => setTarget(Math.max(5, Math.min(n, max)))} progress={t ? seconds / (goal * 60) : null}>
          <button className="dial-face" onClick={toggle} aria-label={running ? 'Pause' : t ? 'Resume' : 'Start timer'}>
            {t ? (
              <span role="timer" aria-label="Elapsed study time" className="dial-time" aria-live="off">{formatSeconds(Math.floor(seconds))}</span>
            ) : (
              <span className="dial-time">{goal}<small> min</small></span>
            )}
            <span className="flex items-center gap-1 font-sans text-xs font-semibold text-teal">
              {running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
              {running ? 'Pause' : t ? 'Resume' : 'Start timer'}
            </span>
          </button>
        </FocusDial>
        <div className="focus-controls">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold text-instrument-text"><Timer size={16} aria-hidden /> Focus timer</h2>
            {t && <span className="font-mono text-xs text-teal">{running ? 'Running' : 'Paused'}</span>}
          </div>
          {children}
          {!t ? (
            <>
              <div role="group" aria-label="Goal presets" className="flex flex-wrap gap-1.5">
                {presets.map((n) => (
                  <button key={n} className="ikey flex-1 justify-center whitespace-nowrap" aria-pressed={goal === n} onClick={() => setTarget(n)}>{n} min</button>
                ))}
              </div>
              <p className="text-xs text-instrument-muted">Turn the ring to set a goal.</p>
            </>
          ) : (
            <>
              <p className="font-mono text-xs text-instrument-muted">
                {goal} min goal · {finished ? <span className="text-amber">+{formatSeconds(seconds - goal * 60)} over</span> : `${formatSeconds(goal * 60 - seconds)} left`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="ikey flex-1 justify-center whitespace-nowrap" onClick={stop}><Square size={12} /> Stop &amp; log</button>
                <button className="ikey" aria-label="Discard timer" title="Discard timer" onClick={() => setDiscardId(t.firstStart)}><Trash2 size={14} /></button>
              </div>
              <p className="text-xs text-instrument-muted">Timers never mark a task done.</p>
            </>
          )}
          {shortSession === task.id && !t && <p role="status" className="text-xs">Under 30 seconds. No time logged.</p>}
          {!children && <ManualLog task={task} />}
        </div>
      </div>
      {t && discardId === t.firstStart && (
        <Dialog open title="Discard timer?" onClose={() => setDiscardId(undefined)} footer={
          <>
            <button className="btn" onClick={() => setDiscardId(undefined)}>Keep timer</button>
            <button className="btn btn-danger" onClick={() => { timer.stop(task.id); setDiscardId(undefined) }}>Discard</button>
          </>
        }>This session will end without logging the elapsed time.</Dialog>
      )}
    </section>
  )
}

export function ManualLog({ task }: { task: Task }) {
  const { actions } = useApp()
  const id = useId()
  const [manual, setManual] = useState('')
  return (
    <form className="flex flex-wrap items-center gap-2 text-xs" onSubmit={(e) => {
      e.preventDefault()
      if (Number(manual) >= 1 && Number(manual) <= 600) {
        void actions.logSession(task.id, Number(manual) * 60)
        setManual('')
      }
    }}>
      <label htmlFor={id}>Log minutes</label>
      <input id={id} inputMode="numeric" className="field w-16" value={manual} onChange={(e) => setManual(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />
      <button className="btn btn-sm" disabled={Number(manual) < 1 || Number(manual) > 600}>Log</button>
    </form>
  )
}
