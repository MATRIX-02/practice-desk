import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../data/AppData'
import { localDateKey } from '../domain/dates'
import { requiredOn } from '../domain/schedule'
import { DEFAULT_REMINDER, kvGet, kvSet, registerPeriodicSync, showNotification, type ReminderSettings, type ReminderState } from './pwa'

const KEY = 'reminder'

export function reminderBody(remaining: number, reviewsDue: number, includeReviews: boolean): string {
  const parts = [remaining ? `${remaining} task${remaining === 1 ? '' : 's'} left today` : null, includeReviews && reviewsDue ? `${reviewsDue} review${reviewsDue === 1 ? '' : 's'} due` : null].filter(Boolean)
  return parts.join(' · ')
}

/** Per-device reminder settings (permission is per device, so they are not synced). */
export function useReminderSettings() {
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDER)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    kvGet<ReminderState>(KEY).then((s) => {
      if (s) setSettings({ enabled: s.enabled, time: s.time, reviews: s.reviews })
      setLoaded(true)
    })
  }, [])
  const update = async (patch: Partial<ReminderSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    const prev = (await kvGet<ReminderState>(KEY)) ?? ({} as ReminderState)
    await kvSet(KEY, { ...prev, ...next })
    window.dispatchEvent(new Event('pd:reminder-settings'))
  }
  return { settings, update, loaded }
}

/**
 * Keeps the reminder summary current for the service worker and fires today's reminder at the
 * chosen time while the app is open. Never fires twice on the same local date.
 */
export function useReminders() {
  const { schedule, states, reviews, today, tz } = useApp()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    window.addEventListener('pd:reminder-settings', bump)
    return () => window.removeEventListener('pd:reminder-settings', bump)
  }, [])

  const summary = useMemo(() => {
    const req = schedule ? requiredOn(schedule, today) : []
    const remaining = req.filter((id) => states[id]?.status !== 'done').length
    const reviewsDue = reviews.filter((r) => r.state === 'open' && r.dueDate <= today).length
    return { remaining, reviewsDue }
  }, [schedule, states, reviews, today])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    ;(async () => {
      const prev = await kvGet<ReminderState>(KEY)
      const s: ReminderState = { ...DEFAULT_REMINDER, ...(prev ?? {}), tz, summaryDate: today, ...summary }
      await kvSet(KEY, s)
      if (!s.enabled || cancelled) return
      void registerPeriodicSync()
      const fire = async () => {
        const latest = (await kvGet<ReminderState>(KEY)) ?? s
        const date = localDateKey(Date.now(), tz)
        if (latest.lastShown === date) return
        const body = reminderBody(latest.remaining, latest.reviewsDue, latest.reviews)
        if (!body) return
        if (await showNotification('Practice Desk', body, import.meta.env.BASE_URL, 'pd-daily')) await kvSet(KEY, { ...latest, lastShown: date })
      }
      // Milliseconds until HH:MM today in the profile's time zone.
      const nowParts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date())
      const [h, m, sec] = nowParts.split(':').map(Number)
      const [th, tm] = s.time.split(':').map(Number)
      const delta = (th * 3600 + tm * 60 - (h * 3600 + m * 60 + sec)) * 1000
      if (delta <= 0) void fire()
      else if (delta < 24 * 3600 * 1000) timer = setTimeout(fire, delta)
    })()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [summary, today, tz, version])
}
