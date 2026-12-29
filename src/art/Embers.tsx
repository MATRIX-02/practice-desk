import { useEffect, useRef } from 'react'
import { useStill } from './motion'

interface Ember { x: number; y: number; size: number; turn: number; spin: number; up: number; sway: number; age: number; life: number; hot: boolean }

const make = (w: number, h: number, anywhere: boolean): Ember => ({
  x: Math.random() * w,
  y: anywhere ? Math.random() * h : h + 10,
  size: 2 + Math.random() ** 3 * 9,
  turn: Math.random() * 6.3,
  spin: (Math.random() - 0.5) * 1.6,
  up: 16 + Math.random() * 46,
  sway: Math.random() * 6.3,
  age: 0,
  life: 5 + Math.random() * 7,
  hot: Math.random() < 0.3,
})

/**
 * Sparks drifting up through a picture, as cut shards. They take their colour from the streak's fire
 * (`data-aura` on a parent), so a longer streak changes the air around the hunter.
 */
export function Embers({ count = 26 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const still = useStill()
  useEffect(() => {
    const canvas = ref.current, g = canvas?.getContext('2d')
    if (!canvas || !g) return
    const moves = !still && !matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, k = 1, frame = 0, last = 0, seen = true
    let list: Ember[] = []
    const draw = () => {
      const look = getComputedStyle(canvas)
      const body = look.getPropertyValue('--f1').trim() || '#6fd2ff', core = look.getPropertyValue('--f2').trim() || '#e9fbff'
      g.setTransform(k, 0, 0, k, 0, 0)
      g.clearRect(0, 0, w, h)
      for (const e of list) {
        g.save()
        g.translate(e.x, e.y)
        g.rotate(e.turn)
        g.globalAlpha = Math.min(1, e.age * 1.5 + (moves ? 0 : 1), (e.life - e.age) * 0.8)
        g.fillStyle = e.hot ? core : body
        g.shadowColor = body
        g.shadowBlur = e.size * 2.4 * k
        g.beginPath()
        g.moveTo(-e.size, 0)
        g.lineTo(0, -e.size * 0.34)
        g.lineTo(e.size * 1.15, 0)
        g.lineTo(0, e.size * 0.34)
        g.fill()
        g.restore()
      }
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < 30) return
      const dt = Math.min(0.06, (now - last) / 1000)
      last = now
      list = list.map((e) => {
        const n = { ...e, age: e.age + dt, y: e.y - e.up * dt, x: e.x + Math.sin(e.age * 0.9 + e.sway) * 12 * dt, turn: e.turn + e.spin * dt }
        return n.age > n.life || n.y < -12 ? make(w, h, false) : n
      })
      draw()
    }
    const play = () => {
      cancelAnimationFrame(frame)
      if (moves && seen && !document.hidden) frame = requestAnimationFrame(loop)
    }
    const size = new ResizeObserver(([e]) => {
      w = e.contentRect.width
      h = e.contentRect.height
      k = Math.min(devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(w * k))
      canvas.height = Math.max(1, Math.round(h * k))
      list = Array.from({ length: Math.round(count * Math.min(1, w / 500)) }, () => make(w, h, true))
      draw()
    })
    const near = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting
      play()
    })
    size.observe(canvas)
    near.observe(canvas)
    document.addEventListener('visibilitychange', play)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      near.disconnect()
      document.removeEventListener('visibilitychange', play)
    }
  }, [still, count])
  return <canvas ref={ref} className="embers" aria-hidden />
}
