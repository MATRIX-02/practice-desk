import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Crosshair, Maximize2, Waves } from 'lucide-react'
import { useApp } from '../../data/AppData'
import { titleLines } from '../../domain/curriculum'
import { addDays, formatDate, mondayOf, weekday } from '../../domain/dates'
import { planWeek, requiredOn } from '../../domain/schedule'
import { dayProgress, STATUS_LABEL } from '../../domain/status'
import { TerrainScene, webglAvailable, type TerrainDay } from './terrainScene'

/** Saltmere-style interactive view of the plan: rotate the terrain, trace weeks, send a wave. */
export default function StudyTerrain() {
  const { schedule, states, plan, today, reviews, taskById } = useApp()
  const navigate = useNavigate()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<TerrainScene | null>(null)
  const [hover, setHover] = useState<{ day: TerrainDay; x: number; y: number } | null>(null)
  const [week, setWeek] = useState(0)
  const [waveMsg, setWaveMsg] = useState<string | null>(null)
  const [supported] = useState(webglAvailable)

  const { days, weeks } = useMemo(() => {
    if (!schedule || !plan) return { days: [] as TerrainDay[], weeks: 1 }
    const dueTasks = new Set(reviews.filter((r) => r.state === 'open' && r.dueDate <= today).map((r) => r.taskId))
    const dates = [...new Set([...schedule.byDate.keys(), ...schedule.frozen.keys()])].sort()
    const out: TerrainDay[] = []
    for (const date of dates) {
      const req = requiredOn(schedule, date)
      if (!req.length) continue
      const p = dayProgress(req, states)
      const w = planWeek(plan, date) - 1
      if (w < 0) continue
      out.push({
        date,
        week: w,
        col: (weekday(date) + 6) % 7,
        done: p.done,
        total: p.total,
        status: p.status,
        late: date < today && p.status !== 'done',
        isToday: date === today,
        reviewDue: req.some((id) => dueTasks.has(id)) || [...(schedule.byDate.get(date) ?? [])].some((id) => dueTasks.has(id)),
      })
    }
    const lastWeek = out.reduce((m, d) => Math.max(m, d.week), 0)
    return { days: out, weeks: lastWeek + 1 }
  }, [schedule, plan, states, reviews, today])

  useEffect(() => {
    if (!supported || !canvasRef.current) return
    const s = new TerrainScene(canvasRef.current, {
      onHover: (day, x, y) => setHover(day ? { day, x, y } : null),
      onPick: (day) => navigate(day.date === today ? '/' : `/day/${day.date}`),
      onWeekChange: setWeek,
    })
    sceneRef.current = s
    return () => {
      s.dispose()
      sceneRef.current = null
    }
  }, [supported, navigate, today])

  useEffect(() => {
    sceneRef.current?.setData(days, weeks)
  }, [days, weeks])

  const weekDays = days.filter((d) => d.week === week)
  const weekDone = weekDays.reduce((s, d) => s + d.done, 0)
  const weekTotal = weekDays.reduce((s, d) => s + d.total, 0)
  const weekMonday = plan ? addDays(mondayOf(plan.startDate), week * 7) : today
  const focus = useMemo(() => {
    if (!schedule) return []
    const f = new Set<string>()
    for (const d of weekDays) for (const id of schedule.byDate.get(d.date) ?? []) {
      const t = taskById.get(id)
      if (t?.weekFocus) f.add(t.weekFocus)
    }
    return [...f]
  }, [weekDays, schedule, taskById])
  const dueCount = days.filter((d) => d.reviewDue).length
  const doneDays = days.filter((d) => d.status === 'done').length

  if (!supported) {
    return (
      <p className="mt-5 text-[13px] text-ink-2">
        The 3D terrain needs WebGL, which this browser has turned off. The Weeks and Calendar views show the same information.
      </p>
    )
  }

  const hoverTasks = hover && schedule ? (schedule.byDate.get(hover.day.date) ?? []).map((id) => titleLines(taskById.get(id)?.title ?? id).head) : []

  return (
    <div className="mt-5">
      <div className="relative overflow-hidden rounded-md border border-rule-strong bg-paper">
        <canvas
          ref={canvasRef}
          className="block h-[420px] w-full touch-none outline-none sm:h-[540px]"
          tabIndex={0}
          role="img"
          aria-label={`3D terrain of your plan: ${weeks} weeks, ${days.length} study days, ${doneDays} complete, ${dueCount} with reviews due. Drag or use arrow keys to rotate. Use the controls below the map, or the Weeks view, for the same information as a list.`}
          onKeyDown={(e) => {
            const s = sceneRef.current
            if (!s) return
            const step = 0.12
            if (e.key === 'ArrowLeft') s.rotateBy(-step, 0)
            else if (e.key === 'ArrowRight') s.rotateBy(step, 0)
            else if (e.key === 'ArrowUp') s.rotateBy(0, -step * 0.6)
            else if (e.key === 'ArrowDown') s.rotateBy(0, step * 0.6)
            else return
            e.preventDefault()
          }}
        />

        {/* Week readout */}
        <div className="pointer-events-none absolute top-3 left-3 w-[min(17rem,calc(100%-1.5rem))] rounded-md border border-rule-strong bg-raised/95 p-3 shadow-[var(--lift-1)]">
          <p className="font-mono text-[11px] text-ink-3">
            Week {week + 1} of {weeks} · {formatDate(weekMonday, 'weekday')} – {formatDate(addDays(weekMonday, 6), 'weekday')}
          </p>
          <p className="mt-1 text-[13.5px] leading-snug font-semibold">{focus.join(' · ') || 'Rest week'}</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="display text-[1.75rem] leading-none">{weekTotal ? Math.round((weekDone / weekTotal) * 100) : 0}%</span>
            <span className="font-mono text-[11px] text-ink-3">
              {weekDone} / {weekTotal} tasks
            </span>
          </div>
        </div>

        {/* Legend */}
        <ul className="pointer-events-none absolute top-3 right-3 hidden space-y-1 rounded-md border border-rule-strong bg-raised/95 px-3 py-2 font-mono text-[11px] text-ink-2 sm:block">
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px] bg-ink" /> Done
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px] bg-amber" /> Revisit / review due
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px] border border-rule-strong bg-raised" /> To do
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="led led-teal" /> Today
          </li>
        </ul>

        {/* Hover card */}
        {hover && (
          <div className="pointer-events-none absolute z-10 w-60 rounded-md border border-rule-strong bg-raised p-2.5 text-[12.5px] shadow-[var(--lift-2)]" style={{ left: Math.min(hover.x + 14, (canvasRef.current?.clientWidth ?? 600) - 250), top: Math.max(8, hover.y - 10) }}>
            <p className="font-semibold">{formatDate(hover.day.date, 'weekday')}</p>
            <p className="font-mono text-[11px] text-ink-3">
              {STATUS_LABEL[hover.day.status]} · {hover.day.done} of {hover.day.total}
              {hover.day.late ? ' · missed' : ''}
              {hover.day.reviewDue ? ' · review due' : ''}
            </p>
            <ul className="mt-1 space-y-0.5 text-ink-2">
              {hoverTasks.slice(0, 3).map((t, i) => (
                <li key={i} className="truncate">
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-ink-3">Click to open the day</p>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-[16rem] flex-1 items-center gap-3">
          <label htmlFor="terrain-week" className="font-mono text-[11.5px] whitespace-nowrap text-ink-2">
            Trace week
          </label>
          <input
            id="terrain-week"
            type="range"
            min={1}
            max={weeks}
            value={week + 1}
            onChange={(e) => sceneRef.current?.focusWeek(Number(e.target.value) - 1)}
            className="h-1.5 flex-1 cursor-pointer accent-[var(--ink)]"
            aria-valuetext={`Week ${week + 1}: ${focus.join(', ') || 'rest'}`}
          />
          <span className="mono w-14 text-right text-[12px]">
            {week + 1}/{weeks}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn btn-primary"
            onClick={() => {
              const n = sceneRef.current?.sendWave() ?? 0
              setWaveMsg(n ? `The wave lit ${n} day${n === 1 ? '' : 's'} with reviews due.` : 'No reviews are due. The wave found nothing to light.')
            }}
          >
            <Waves size={14} aria-hidden /> Send a wave
          </button>
          <button className="btn" onClick={() => sceneRef.current?.focusWeek(days.find((d) => d.isToday)?.week ?? week)}>
            <Crosshair size={14} aria-hidden /> Today
          </button>
          <button className="btn" onClick={() => sceneRef.current?.overview()}>
            <Maximize2 size={14} aria-hidden /> Whole plan
          </button>
        </div>
      </div>
      <p role="status" className="mt-2 min-h-5 text-[12.5px] text-ink-2">
        {waveMsg ?? 'Drag to rotate, scroll or pinch to zoom, and click a column to open that day. Taller, darker columns are finished days.'}
      </p>
    </div>
  )
}
