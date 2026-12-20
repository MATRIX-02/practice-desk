import { useState } from 'react'
import { BellRing, Check, Download, Share } from 'lucide-react'
import { useApp } from '../data/AppData'
import { notificationSupport, showNotification, usePwaStatus, isIOS } from '../pwa/pwa'
import { reminderBody, useReminderSettings } from '../pwa/useReminders'
import { requiredOn } from '../domain/schedule'

export function NotificationsSection() {
  const { schedule, states, reviews, today, tz } = useApp()
  const { settings, update, loaded } = useReminderSettings()
  const pwa = usePwaStatus()
  const [support, setSupport] = useState(notificationSupport)
  const [msg, setMsg] = useState<string | null>(null)
  const remaining = schedule ? requiredOn(schedule, today).filter((id) => states[id]?.status !== 'done').length : 0
  const due = reviews.filter((r) => r.state === 'open' && r.dueDate <= today).length

  async function enable(on: boolean) {
    if (!on) return update({ enabled: false })
    if (!support.api) return setMsg('This browser does not support notifications.')
    let perm = Notification.permission
    if (perm === 'default') perm = await Notification.requestPermission()
    setSupport(notificationSupport())
    if (perm !== 'granted') return setMsg('Notifications are blocked for this site. Allow them in your browser or phone settings, then try again.')
    await update({ enabled: true })
    setMsg(`Reminders on. You'll get one at ${settings.time} (${tz}) on days with unfinished work.`)
  }

  return (
    <section id="notifications" className="scroll-mt-20 border-b border-rule py-6" aria-labelledby="notif-h">
      <h2 id="notif-h" className="mb-1 text-[15px] font-semibold">
        App and reminders
      </h2>
      <p className="mb-4 max-w-prose text-[13px] text-ink-2">Install Practice Desk on your phone and get one daily reminder when tasks or reviews are waiting. These settings apply to this device only.</p>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <p className="label">Install</p>
          {pwa.standalone ? (
            <p className="flex items-center gap-2 text-[13px]">
              <Check size={14} aria-hidden /> Running as an installed app.
            </p>
          ) : pwa.canInstall ? (
            <button className="btn btn-primary" onClick={() => pwa.install()}>
              <Download size={14} aria-hidden /> Install Practice Desk
            </button>
          ) : isIOS() ? (
            <p className="text-[13px] text-ink-2">
              On iPhone or iPad: tap <Share size={13} className="inline align-[-2px]" aria-label="Share" /> Share in Safari, then <strong className="font-semibold text-ink">Add to Home Screen</strong>. Notifications on iOS work only from the installed app (iOS 16.4+).
            </p>
          ) : (
            <p className="text-[13px] text-ink-2">Use your browser's menu to install (Chrome: ⋮ → Install app / Add to Home screen). The install button appears here when the browser offers it.</p>
          )}
        </div>

        <div className="space-y-3">
          <p className="label">Daily reminder</p>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" className="size-4 accent-[var(--ink)]" disabled={!loaded} checked={settings.enabled} onChange={(e) => enable(e.target.checked)} />
            Remind me on days with unfinished work
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-[13px] text-ink-2" htmlFor="remind-time">
              At
            </label>
            <input id="remind-time" type="time" className="field w-32" value={settings.time} onChange={(e) => update({ time: e.target.value || '19:00' })} />
            <span className="text-[12.5px] text-ink-3">{tz}</span>
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" className="size-4 accent-[var(--ink)]" checked={settings.reviews} onChange={(e) => update({ reviews: e.target.checked })} />
            Include reviews that are due
          </label>
          <button
            className="btn"
            disabled={!support.api}
            onClick={async () => {
              if (Notification.permission === 'default') await Notification.requestPermission()
              setSupport(notificationSupport())
              const ok = await showNotification('Practice Desk', reminderBody(remaining, due, true) || 'Nothing left today. This is a test reminder.', import.meta.env.BASE_URL, 'pd-test')
              setMsg(ok ? 'Test reminder sent.' : 'Could not show a notification. Check that notifications are allowed for this site.')
            }}
          >
            <BellRing size={14} aria-hidden /> Send a test reminder
          </button>
          {msg && (
            <p role="status" className="text-[13px] text-ink">
              {msg}
            </p>
          )}
        </div>
      </div>

      <details className="mt-4 text-[12.5px] text-ink-3">
        <summary className="cursor-pointer">How reminders are delivered</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>While Practice Desk is open (even in a background tab), the reminder fires at your chosen time.</li>
          <li>
            On Android Chrome with the app installed, the browser may also wake the app in the background to check, but the browser decides how often.
            {support.periodicSync ? ' This browser supports it.' : ' This browser does not support it.'}
          </li>
          <li>No push server is used, so reminders can't arrive while the phone is idle and the app is fully closed. Adding Firebase Cloud Messaging with a scheduled function would make that reliable.</li>
          <li>Permission: {support.permission}. {support.iosNeedsInstall ? 'On iOS, install the app first.' : ''}</li>
        </ul>
      </details>
    </section>
  )
}
