// PWA plumbing: service-worker registration, install prompt, and per-device reminder settings
// shared with the service worker through IndexedDB. No push server is involved.
import { useEffect, useSyncExternalStore } from 'react'

export interface ReminderSettings {
  enabled: boolean
  time: string // HH:MM in the profile's time zone
  reviews: boolean
}
export interface ReminderState extends ReminderSettings {
  tz: string
  summaryDate: string
  remaining: number
  reviewsDue: number
  lastShown?: string
}

export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, time: '19:00', reviews: true }

// ---------- IndexedDB key-value (same DB/store as public/sw.js) ----------
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('practice-desk', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
}
export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const d = await db()
    return await new Promise((resolve) => {
      const r = d.transaction('kv', 'readonly').objectStore('kv').get(key)
      r.onsuccess = () => resolve(r.result as T)
      r.onerror = () => resolve(undefined)
    })
  } catch {
    return undefined
  }
}
export async function kvSet(key: string, value: unknown): Promise<void> {
  try {
    const d = await db()
    await new Promise<void>((resolve) => {
      const tx = d.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    /* storage unavailable */
  }
}
export async function kvDelete(key: string): Promise<void> {
  try {
    const d = await db()
    d.transaction('kv', 'readwrite').objectStore('kv').delete(key)
  } catch {
    /* ignore */
  }
}

// ---------- Service worker ----------
let registration: ServiceWorkerRegistration | null = null
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  // Development uses the Vite server directly; set VITE_SW_DEV=true to exercise the worker there.
  if (!import.meta.env.PROD && import.meta.env.VITE_SW_DEV !== 'true') return
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((r) => {
        registration = r
        emit()
      })
      .catch(() => {
        /* unsupported or blocked; the app works without it */
      })
  })
}
export async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (registration) return registration
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

// ---------- Install prompt ----------
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
}
export function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function usePwaStatus() {
  const snap = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => `${!!deferred}|${isStandalone()}|${!!registration}`,
    () => 'false|false|false',
  )
  const [canInstall, standalone] = snap.split('|').map((x) => x === 'true')
  return {
    canInstall,
    standalone,
    async install() {
      if (!deferred) return false
      await deferred.prompt()
      const choice = await deferred.userChoice
      deferred = null
      emit()
      return choice.outcome === 'accepted'
    },
  }
}

// ---------- Notifications ----------
export function notificationSupport() {
  const hasApi = typeof window !== 'undefined' && 'Notification' in window
  return {
    api: hasApi,
    permission: hasApi ? Notification.permission : ('denied' as NotificationPermission),
    sw: 'serviceWorker' in navigator,
    periodicSync: 'serviceWorker' in navigator && 'periodicSync' in ServiceWorkerRegistration.prototype,
    iosNeedsInstall: isIOS() && !isStandalone(),
  }
}

const ICON = `${import.meta.env.BASE_URL}icons/icon-192.png`

export async function showNotification(title: string, body: string, url = import.meta.env.BASE_URL, tag = 'pd-reminder'): Promise<boolean> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  const reg = await getRegistration()
  try {
    if (reg) {
      await reg.showNotification(title, { body, tag, icon: ICON, badge: ICON, data: { url } })
    } else {
      const n = new Notification(title, { body, tag, icon: ICON })
      n.onclick = () => {
        window.focus()
        window.location.assign(url)
      }
    }
    return true
  } catch {
    return false
  }
}

/** Ask the browser to wake the worker roughly daily. Best effort: Chromium only, installed apps only. */
export async function registerPeriodicSync(): Promise<boolean> {
  const reg = await getRegistration()
  const ps = (reg as unknown as { periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } } | null)?.periodicSync
  if (!ps) return false
  try {
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName })
    if (status.state !== 'granted') return false
    await ps.register('pd-daily', { minInterval: 12 * 60 * 60 * 1000 })
    return true
  } catch {
    return false
  }
}

export function useServiceWorkerRegistration() {
  useEffect(() => {
    registerServiceWorker()
  }, [])
}
