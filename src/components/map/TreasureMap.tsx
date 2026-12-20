import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useApp } from '../../data/AppData'
import { titleLines } from '../../domain/curriculum'
import { formatDate, mondayOf } from '../../domain/dates'
import { planWeek } from '../../domain/schedule'
import { STATUS_LABEL } from '../../domain/status'
import { SHORT_TOPIC } from '../../domain/topics'
import type { DateKey, Task, TaskStatus } from '../../domain/types'

// Treasure map of the plan: weeks are islands laid out in a snake, days are stops on one dotted
// trail from the start flag to the chest. It shows the same data and honours the same filters as
// the Weeks list; selecting an island opens that week's full list below the map.

export interface MapDay {
  date: DateKey
  ids: string[]
  required: string[]
  status: TaskStatus
  done: number
  total: number
}

const TOPIC_COLOR: Record<string, string> = {
  Java: '#e07a3f',
  'Data structures and algorithms': '#4f7cc9',
  'React and TypeScript': '#2fa9bd',
  'Spring Boot and backend': '#5a9e43',
  'SQL and databases': '#8e6cc9',
  Testing: '#b8921c',
  'DevOps and cloud': '#2f9e8a',
  'Agentic AI': '#cf5b8f',
  'Low-level design': '#879236',
  'Web fundamentals': '#4f9fd6',
  'Frontend system design': '#d9804f',
  'Backend system design': '#7a64d6',
  'Interview preparation': '#c0603f',
}
const colorOf = (t: string) => TOPIC_COLOR[t] ?? '#8a7a5c'

const CELL_H = 236
const MIN_CELL_W = 250

function hash(n: number) {
  const s = Math.sin(n * 91.345 + 7.13) * 43758.5453
  return s - Math.floor(s)
}

/** Smooth path through points (Catmull-Rom → cubic Bézier). */
function smooth(points: [number, number][], closed = false): string {
  if (points.length < 2) return ''
  const p = closed ? [points[points.length - 1], ...points, points[0], points[1]] : [points[0], ...points, points[points.length - 1]]
  let d = `M${p[1][0].toFixed(1)},${p[1][1].toFixed(1)}`
  for (let i = 1; i < p.length - 2; i++) {
    const [x0, y0] = p[i - 1]
    const [x1, y1] = p[i]
    const [x2, y2] = p[i + 1]
    const [x3, y3] = p[i + 2]
    d += ` C${(x1 + (x2 - x0) / 6).toFixed(1)},${(y1 + (y2 - y0) / 6).toFixed(1)} ${(x2 - (x3 - x1) / 6).toFixed(1)},${(y2 - (y3 - y1) / 6).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
  }
  return closed ? d + ' Z' : d
}

export function TreasureMap({ days, visible, filtered, matchTask, renderWeek }: { days: MapDay[]; visible: Set<DateKey>; filtered: boolean; matchTask: ((t: Task) => boolean) | null; renderWeek: (monday: DateKey, days: MapDay[]) => ReactNode }) {
  const { plan, taskById, states, today } = useApp()
  const navigate = useNavigate()
  const wrap = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1000)
  const [hover, setHover] = useState<{ day: MapDay; x: number; y: number } | null>(null)
  const [selected, setSelected] = useState<DateKey | null>(null)
  const dark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const weeks = useMemo(() => {
    const m = new Map<DateKey, MapDay[]>()
    for (const d of days) {
      const k = mondayOf(d.date)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(d)
    }
    return [...m.entries()].map(([monday, list]) => {
      const count = new Map<string, number>()
      let focus = ''
      for (const d of list)
        for (const id of d.required) {
          const t = taskById.get(id)
          if (!t) continue
          if (!focus && t.weekFocus) focus = t.weekFocus
          if (t.topic !== 'Data structures and algorithms') count.set(t.topic, (count.get(t.topic) ?? 0) + 1)
        }
      const topic = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Data structures and algorithms'
      const req = list.flatMap((d) => d.required)
      return { monday, list, topic, focus, n: plan ? planWeek(plan, monday) : 0, done: req.filter((id) => states[id]?.status === 'done').length, total: req.length }
    })
  }, [days, taskById, states, plan])

  const cols = Math.max(1, Math.min(6, Math.floor(width / MIN_CELL_W)))
  const cellW = width / cols
  const rows = Math.ceil(weeks.length / cols)
  const height = rows * CELL_H + 40

  // Positions: islands in a snake; days along a wave inside each island, flowing with the snake.
  const layout = useMemo(() => {
    const nodes: { day: MapDay; x: number; y: number; week: number }[] = []
    const islands = weeks.map((w, i) => {
      const r = Math.floor(i / cols)
      const c0 = i % cols
      const c = r % 2 === 0 ? c0 : cols - 1 - c0
      const cx = c * cellW + cellW / 2
      const cy = 20 + r * CELL_H + CELL_H / 2
      const ltr = r % 2 === 0
      const n = w.list.length
      w.list.forEach((d, k) => {
        const t = n === 1 ? 0.5 : k / (n - 1)
        const x = cx + (ltr ? 1 : -1) * (t - 0.5) * (cellW - 70)
        const y = cy + 22 + Math.sin(t * Math.PI * 2 + i * 0.9) * 26
        nodes.push({ day: d, x, y, week: i })
      })
      const blob: [number, number][] = []
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2
        const jitter = 0.86 + hash(i * 13 + k) * 0.2
        blob.push([cx + Math.cos(a) * (cellW / 2 - 12) * jitter, cy + 8 + Math.sin(a) * (CELL_H / 2 - 18) * jitter])
      }
      return { ...w, cx, cy, path: smooth(blob, true), index: i }
    })
    return { nodes, islands }
  }, [weeks, cols, cellW])

  const trail = smooth(layout.nodes.map((n) => [n.x, n.y] as [number, number]))
  const thisMonday = mondayOf(today)

  // Open on the current week (or the first week) and bring it into view once.
  const scrolled = useRef(false)
  useEffect(() => {
    if (scrolled.current || !weeks.length) return
    scrolled.current = true
    const cur = weeks.find((w) => w.monday === thisMonday) ?? weeks[0]
    setSelected(cur.monday)
    requestAnimationFrame(() => {
      const box = scroller.current
      const el = document.getElementById('map-week-' + cur.monday) as unknown as SVGGraphicsElement | null
      if (box && el) box.scrollTop = Math.max(0, el.getBBox().y - 20)
    })
  }, [weeks, thisMonday])

  const ink = dark ? '#d8c7a2' : '#5b4630'
  const paper = dark ? '#26221c' : '#f4ead2'
  const late = (d: MapDay) => d.date < today && d.status !== 'done'
  const sel = weeks.find((w) => w.monday === selected)
  const listRef = useRef<HTMLDivElement>(null)
  const pick = (monday: DateKey) => {
    setSelected(monday)
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }))
  }

  return (
    <div className="mt-3">
      <div ref={scroller} className="relative overflow-x-hidden overflow-y-auto overscroll-contain rounded-md border border-rule-strong" style={{ background: paper, maxHeight: 'max(440px, calc(100dvh - 300px))' }}>
      <div ref={wrap} className="relative">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Treasure map of ${weeks.length} weeks and ${days.length} study days. ${days.filter((d) => d.status === 'done').length} days complete. Choose a week below the map for the full list.`} className="block">
          <defs>
            <pattern id="map-grain" width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.6" fill={ink} opacity="0.06" />
            </pattern>
          </defs>
          <rect width={width} height={height} fill="url(#map-grain)" />

          {/* Islands */}
          {layout.islands.map((w) => {
            const isSel = w.monday === selected
            const anyVisible = w.list.some((d) => visible.has(d.date))
            const col = colorOf(w.topic)
            return (
              <g
                key={w.monday}
                id={'map-week-' + w.monday}
                role="button"
                tabIndex={0}
                aria-label={`Week ${w.n}: ${w.focus || 'study week'}, ${w.done} of ${w.total} tasks done. Show this week's days.`}
                aria-pressed={isSel}
                className="cursor-pointer outline-none [&:focus-visible>path:first-child]:stroke-[3]"
                opacity={filtered && !anyVisible ? 0.35 : 1}
                onClick={() => pick(w.monday)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(w.monday))}
              >
                <path d={w.path} fill={col} fillOpacity={dark ? 0.2 : 0.16} stroke={isSel || w.monday === thisMonday ? ink : col} strokeOpacity={isSel ? 0.9 : 0.55} strokeWidth={isSel ? 2.5 : 1.5} strokeDasharray={isSel ? undefined : '5 4'} />
                <text x={w.cx} y={w.cy - CELL_H / 2 + 46} textAnchor="middle" fill={ink} style={{ font: '300 26px var(--font-display)' }}>
                  Week {w.n}
                </text>
                <text x={w.cx} y={w.cy - CELL_H / 2 + 66} textAnchor="middle" fill={ink} opacity="0.8" style={{ font: '500 12px var(--font-sans)' }}>
                  {w.focus.length > 30 ? w.focus.slice(0, 29) + '…' : w.focus}
                </text>
                <text x={w.cx} y={w.cy - CELL_H / 2 + 83} textAnchor="middle" fill={ink} opacity="0.7" style={{ font: '500 11px var(--font-mono)' }}>
                  {w.done}/{w.total} · {SHORT_TOPIC[w.topic] ?? w.topic}
                </text>
                {w.monday === thisMonday && (
                  <g transform={`translate(${w.cx + 46}, ${w.cy - CELL_H / 2 + 26})`}>
                    <rect x="0" y="0" width="58" height="18" rx="2" fill="var(--amber)" />
                    <text x="29" y="13" textAnchor="middle" fill="var(--on-amber)" style={{ font: '600 10.5px var(--font-mono)' }}>
                      This week
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* The trail */}
          <path d={trail} fill="none" stroke={ink} strokeWidth="2.2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.65" />

          {/* Start flag and the chest */}
          {layout.nodes.length > 0 && (
            <>
              <g transform={`translate(${layout.nodes[0].x - 4}, ${layout.nodes[0].y - 40})`} aria-hidden>
                <line x1="0" y1="0" x2="0" y2="32" stroke={ink} strokeWidth="2" />
                <path d="M0,0 L18,6 L0,12 Z" fill="var(--danger)" />
                <text x="8" y="-6" textAnchor="middle" fill={ink} style={{ font: '600 11px var(--font-mono)' }}>
                  Start
                </text>
              </g>
              <Chest x={layout.nodes[layout.nodes.length - 1].x} y={layout.nodes[layout.nodes.length - 1].y} ink={ink} />
            </>
          )}

          {/* Day stops */}
          {layout.nodes.map(({ day: d, x, y }) => {
            const isToday = d.date === today
            const dim = filtered && !visible.has(d.date)
            const missed = late(d)
            return (
              <g
                key={d.date}
                transform={`translate(${x}, ${y})`}
                opacity={dim ? 0.2 : 1}
                className="cursor-pointer"
                onMouseEnter={() => setHover({ day: d, x, y })}
                onMouseLeave={() => setHover(null)}
                onClick={() => navigate(d.date === today ? '/' : `/day/${d.date}`)}
                aria-hidden
              >
                <circle r="14" fill="transparent" />
                {isToday && <circle r="15" fill="none" stroke="var(--teal)" strokeWidth="3" className="map-pulse" />}
                {d.status === 'done' ? (
                  <>
                    <circle r="9" fill={ink} />
                    <path d="M-4,0 L-1,3 L4.5,-3.5" fill="none" stroke={paper} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                ) : d.status === 'revisit' ? (
                  <>
                    <circle r="9" fill="var(--amber)" stroke={ink} strokeWidth="1.5" />
                    <text y="4" textAnchor="middle" fill="var(--on-amber)" style={{ font: '700 11px var(--font-mono)' }}>
                      R
                    </text>
                  </>
                ) : (
                  <>
                    <circle r="9" fill={paper} stroke={ink} strokeWidth="1.8" />
                    {d.status === 'started' && <path d="M0,-9 A9,9 0 0 1 0,9 Z" fill={ink} />}
                    {missed && <path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke="var(--danger)" strokeWidth="2.4" strokeLinecap="round" />}
                  </>
                )}
                {isToday && (
                  <text y="-20" textAnchor="middle" fill={ink} style={{ font: '600 11px var(--font-mono)' }}>
                    You are here
                  </text>
                )}
              </g>
            )
          })}

          <Compass x={width - 52} y={52} ink={ink} />
        </svg>

        {hover && (
          <div className="pointer-events-none absolute z-10 w-64 rounded-md border border-rule-strong bg-raised p-2.5 text-[12.5px] shadow-[var(--lift-2)]" style={{ left: Math.min(hover.x + 16, width - 270), top: Math.max(8, hover.y - 20) }}>
            <p className="font-semibold">{formatDate(hover.day.date, 'weekday')}{hover.day.date === today ? ' · today' : ''}</p>
            <p className="font-mono text-[11px] text-ink-3">
              {STATUS_LABEL[hover.day.status]} · {hover.day.done} of {hover.day.total}
              {late(hover.day) ? ' · missed' : ''}
            </p>
            <ul className="mt-1 space-y-0.5 text-ink-2">
              {(matchTask ? hover.day.ids.filter((id) => { const t = taskById.get(id); return t ? matchTask(t) : false }) : hover.day.required.filter((id) => states[id]?.status !== 'done'))
                .slice(0, 4)
                .map((id) => {
                  const t = taskById.get(id)
                  return (
                    <li key={id} className="flex items-center gap-1.5 truncate">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: colorOf(t?.topic ?? '') }} aria-hidden />
                      <span className="truncate">{titleLines(t?.title ?? id).head}</span>
                    </li>
                  )
                })}
            </ul>
            <p className="mt-1 text-[11px] text-ink-3">{hover.day.status === 'done' ? 'All done' : 'Click to open the day'}</p>
          </div>
        )}
      </div>
      </div>

      <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2" aria-label="Legend">
        <li className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="6" fill={ink} /></svg> Done</li>
        <li className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="6" fill={paper} stroke={ink} strokeWidth="1.5" /><path d="M0,-6 A6,6 0 0 1 0,6 Z" fill={ink} /></svg> Started</li>
        <li className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="6" fill="var(--amber)" /></svg> Revisit</li>
        <li className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="6" fill={paper} stroke={ink} strokeWidth="1.5" /><path d="M-3.5,-3.5 L3.5,3.5 M3.5,-3.5 L-3.5,3.5" stroke="var(--danger)" strokeWidth="1.8" /></svg> Missed</li>
        <li className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden><circle r="6" fill={paper} stroke={ink} strokeWidth="1.5" /></svg> To do</li>
        <li className="text-ink-3">Hover a stop for its tasks, click to open it. Click an island for the week's full list.</li>
      </ul>

      {sel && (
        <div ref={listRef} className="mt-4 scroll-mb-24">
          <ol>{renderWeek(sel.monday, filtered ? sel.list.filter((d) => visible.has(d.date)) : sel.list)}</ol>
        </div>
      )}
    </div>
  )
}

function Chest({ x, y, ink }: { x: number; y: number; ink: string }) {
  return (
    <g transform={`translate(${x + 18}, ${y - 34})`} aria-hidden>
      <rect x="0" y="10" width="30" height="18" rx="2" fill="#a8743d" stroke={ink} strokeWidth="1.5" />
      <path d="M0,10 Q15,-4 30,10 Z" fill="#c48a4a" stroke={ink} strokeWidth="1.5" />
      <rect x="12" y="13" width="6" height="7" rx="1" fill="var(--amber)" stroke={ink} strokeWidth="1" />
      <text x="15" y="42" textAnchor="middle" fill={ink} style={{ font: '600 11px var(--font-mono)' }}>
        Finish
      </text>
    </g>
  )
}

function Compass({ x, y, ink }: { x: number; y: number; ink: string }) {
  return (
    <g transform={`translate(${x}, ${y})`} opacity="0.55" aria-hidden>
      <circle r="26" fill="none" stroke={ink} strokeWidth="1" />
      <circle r="20" fill="none" stroke={ink} strokeWidth="0.6" strokeDasharray="2 3" />
      <path d="M0,-24 L5,0 L0,24 L-5,0 Z" fill={ink} />
      <path d="M-24,0 L0,4 L24,0 L0,-4 Z" fill={ink} opacity="0.5" />
      <text y="-30" textAnchor="middle" fill={ink} style={{ font: '600 10px var(--font-mono)' }}>
        N
      </text>
    </g>
  )
}
