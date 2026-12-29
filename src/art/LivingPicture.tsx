import { useEffect, useRef, useState } from 'react'
import { cx } from '../ui/ui'
import { bring, type Eye, type Living, type Smile } from './living'
import { useStill } from './motion'

const load = async (src: string) => {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export interface Picture { full: string; small: string; /** Where things move in the painting. */ map?: string; eyes?: readonly Eye[]; smile?: { src: string; at: Smile['at'] } }

/**
 * A painting that moves. The still painting shows first and stays when motion is off or the browser cannot draw it;
 * the living one takes its place without a jump. `at` says which part to keep when the box is a different shape.
 * A hunter's eyes follow the mouse. A higher `surge` sets the eyes alight and makes the hunter smile, once.
 */
export function LivingPicture({ picture, at = [0.5, 0.4], fire, surge = 0, eager = true, className }: { picture: Picture; at?: readonly [number, number]; /** 0 to 1. Colours come from `data-aura` on a parent. */ fire?: number; surge?: number; eager?: boolean; className?: string }) {
  const { full, small, map, eyes, smile } = picture
  const box = useRef<HTMLSpanElement>(null)
  const live = useRef<Living | null>(null)
  const [on, setOn] = useState(false)
  const still = useStill()
  const [ax, ay] = at

  useEffect(() => {
    const host = box.current
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    if (!host || !map || still || calm.matches) return
    let gone = false, frame = 0, seen = true, slow = 0, last = 0, scale = 1
    let ratio = 1
    let pointer: { x: number; y: number } | null = null
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    const narrow = matchMedia('(width < 48rem)').matches
    const fit = () => {
      const l = live.current, w = host.clientWidth, h = host.clientHeight
      if (!l || !w || !h) return
      const k = Math.min(devicePixelRatio || 1, narrow ? 1.75 : 2) * scale
      l.size(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)))
      // Cover the box, and keep the chosen part in view, as `object-fit: cover` does.
      const wide = Math.max(1, (h * ratio) / w), tall = Math.max(1, w / ratio / h)
      l.place([(1 - wide) * ax, (1 - tall) * ay, wide, tall])
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      // About 60 pictures a second is smooth; a faster screen gets no more, to spare the battery.
      if (now - last < 12) return
      // A machine that cannot keep up gets a softer picture, not a slower one.
      slow = now - last > 30 && now - last < 200 ? slow + 1 : Math.max(0, slow - 0.25)
      last = now
      if (slow > 24 && scale > 0.5) { scale *= 0.75; slow = 0; fit() }
      // Measured on every frame, so the eyes stay on the pointer while the page scrolls under it.
      const r = pointer && host.getBoundingClientRect()
      if (pointer && r?.width && r.height) live.current?.watch((pointer.x - r.left) / r.width, (pointer.y - r.top) / r.height)
      else live.current?.watch()
      live.current?.draw(now / 1000)
    }
    const play = () => {
      cancelAnimationFrame(frame)
      if (live.current && seen && !document.hidden) frame = requestAnimationFrame(loop)
    }
    const look = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer = { x: e.clientX, y: e.clientY }
      live.current?.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1)
    }
    const leave = () => void (pointer = null)
    const size = new ResizeObserver(fit)
    const near = new IntersectionObserver(([e]) => { seen = e.isIntersecting; play() })
    void Promise.all([load(narrow ? small : full), load(map), smile && load(smile.src)]).then(([art, where, mouth]) => {
      if (gone) return
      ratio = art.naturalWidth / art.naturalHeight
      live.current = bring(canvas, art, where, ratio, eyes ?? [], smile && mouth && { image: mouth, at: smile.at })
      if (!live.current) return
      const css = getComputedStyle(host)
      live.current.fire([css.getPropertyValue('--f0'), css.getPropertyValue('--f1'), css.getPropertyValue('--f2')], fire ?? 0)
      host.append(canvas)
      fit()
      live.current.draw(performance.now() / 1000)
      setOn(true)
      size.observe(host)
      near.observe(host)
    }).catch(() => { /* the still painting stays */ })
    document.addEventListener('visibilitychange', play)
    addEventListener('pointermove', look, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(frame); if (!gone) setOn(false) })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      size.disconnect()
      near.disconnect()
      document.removeEventListener('visibilitychange', play)
      removeEventListener('pointermove', look)
      document.documentElement.removeEventListener('pointerleave', leave)
      canvas.remove()
      live.current?.free()
      live.current = null
      setOn(false)
    }
  }, [full, small, map, eyes, smile, still, ax, ay])

  // The fire follows the day's work without starting the picture again.
  useEffect(() => {
    const host = box.current
    if (!host || !live.current) return
    const css = getComputedStyle(host)
    live.current.fire([css.getPropertyValue('--f0'), css.getPropertyValue('--f1'), css.getPropertyValue('--f2')], fire ?? 0)
  })
  useEffect(() => { if (surge) live.current?.surge() }, [surge])

  return (
    <span ref={box} className={cx('living', className)} data-live={on || undefined}>
      <picture>
        <source media="(width < 48rem)" srcSet={small} />
        <img src={full} alt="" draggable={false} decoding="async" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} style={{ objectPosition: `${ax * 100}% ${ay * 100}%` }} />
      </picture>
    </span>
  )
}
