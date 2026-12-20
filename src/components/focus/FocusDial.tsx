import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motionEnabled } from '../../ui/motion'
import type { createDial } from './dialScene'

type Dial = NonNullable<ReturnType<typeof createDial>>

function Bezel({ fraction, dragging }: { fraction: number; dragging: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [dial, setDial] = useState<Dial | null>(null)
  useEffect(() => {
    const node = canvas.current!
    let disposed = false
    let scene: Dial | null = null
    const lost = () => setDial(null)
    node.addEventListener('webglcontextlost', lost)
    import('./dialScene').then(({ createDial }) => {
      if (disposed) return
      scene = createDial(node)
      setDial(scene)
    }).catch(lost) // Offline, or a browser without WebGL. Keep the SVG scale.
    return () => {
      disposed = true
      node.removeEventListener('webglcontextlost', lost)
      scene?.dispose()
    }
  }, [])
  useEffect(() => {
    dial?.set(fraction, !dragging && motionEnabled())
  }, [dial, fraction, dragging])

  return (
    <>
      {!dial && (
        <svg aria-hidden viewBox="-104 -104 208 208" className="absolute inset-0">
          <circle r="94" fill="#222" stroke="#555" strokeWidth="10" />
          <circle r="61" fill="#141415" stroke="#444" strokeWidth="3" />
          {Array.from({ length: 61 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 5 - 150})`} stroke={i < fraction * 60 ? '#57dfcd' : '#999'} strokeWidth="2" d={i % 5 ? 'M0 -81v7' : 'M0 -81v14'} />
          ))}
          <path transform={`rotate(${fraction * 300 - 150})`} stroke="#ffc146" strokeWidth="5" d="M0 -98v16" />
        </svg>
      )}
      <canvas aria-hidden ref={canvas} className="absolute inset-0 size-full" hidden={!dial} />
    </>
  )
}

export function FocusDial({ goal, max, onGoal, progress, children }: {
  goal: number
  max: number
  onGoal: (minutes: number) => void
  progress: number | null
  children: ReactNode
}) {
  const hint = useId()
  const [dragging, setDragging] = useState(false)
  const adjustable = progress === null
  const fraction = adjustable ? goal / max : Math.min(1, progress)
  function turn(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2
    const y = e.clientY - rect.top - rect.height / 2
    if (Math.hypot(x, y) < rect.width / 5) return
    const angle = Math.atan2(x, -y) * 180 / Math.PI
    if (Math.abs(angle) > 160) return
    onGoal(Math.round((angle + 150) / 300 * max / 5) * 5)
  }
  return (
    <div className="focus-dial">
      <Bezel fraction={fraction} dragging={dragging} />
      {adjustable && (
        <div
          role="slider" tabIndex={0} aria-label="Focus goal" aria-describedby={hint}
          aria-valuemin={5} aria-valuemax={max} aria-valuenow={goal} aria-valuetext={`${goal} minutes`}
          className="absolute inset-0 cursor-grab touch-none rounded-full active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            setDragging(true)
            turn(e)
          }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) turn(e) }}
          onLostPointerCapture={() => setDragging(false)}
          onKeyDown={(e) => {
            const keys: Record<string, number> = { ArrowRight: goal + 5, ArrowUp: goal + 5, ArrowLeft: goal - 5, ArrowDown: goal - 5, Home: 5, End: max }
            if (e.key in keys) {
              e.preventDefault()
              onGoal(keys[e.key])
            }
          }}
        >
          <span id={hint} className="sr-only">Turn the ring or use the arrow keys to adjust by five minutes.</span>
        </div>
      )}
      {children}
    </div>
  )
}
