import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'

export function motionEnabled() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Keep the elements mounted and interactive while changing their presentation.
export function useReveal<T extends HTMLElement>(trigger: string | boolean, staggerSelector?: string) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || !trigger || !motionEnabled()) return
    const targets = staggerSelector ? Array.from(root.querySelectorAll(staggerSelector)).slice(0, 8) : root
    if (Array.isArray(targets) && !targets.length) return
    const ctx = gsap.context(() => {
      gsap.from(targets, { y: 7, opacity: 0.35, duration: 0.24, stagger: 0.035, ease: 'power2.out', clearProps: 'opacity,transform' })
    })
    return () => ctx.revert()
  }, [trigger, staggerSelector])
  return ref
}

// Slide the raised selection from the previous control, leaving text and focus stationary.
export function useSelection<T extends HTMLElement>(active: string) {
  const ref = useRef<T>(null)
  const previous = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const selected = ref.current?.querySelector<HTMLElement>('[aria-current=page], [aria-selected=true]')
    const from = previous.current
    previous.current = selected ?? null
    if (!selected || !from?.isConnected || from === selected || !motionEnabled()) return
    const dx = from.offsetLeft - selected.offsetLeft
    const dy = from.offsetTop - selected.offsetTop
    const ctx = gsap.context(() => {
      gsap.fromTo(selected, { '--slide-x': dx + 'px', '--slide-y': dy + 'px' }, {
        '--slide-x': '0px', '--slide-y': '0px', duration: 0.28, ease: 'power3.out',
      })
    })
    return () => ctx.revert()
  }, [active])
  return ref
}
