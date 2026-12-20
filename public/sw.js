/* Practice Desk service worker: offline app shell, notification clicks and best-effort
   background reminders (Periodic Background Sync, Android Chrome with the app installed).
   No push server is used. Firebase/Google requests are never intercepted. */
const VERSION = 'pd-v3'
// "/" locally, "/practice-desk/" on GitHub Pages: derived from where the worker is registered.
const BASE = new URL(self.registration.scope).pathname
const SHELL = `${VERSION}-shell`
const RUNTIME = `${VERSION}-runtime`

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      try {
        const res = await fetch(BASE + 'precache-manifest.json', { cache: 'no-store' })
        if (res.ok) {
          const files = await res.json()
          await cache.addAll(files)
        }
      } catch {
        /* development or offline install: runtime caching still applies */
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(BASE)) return
  const path = url.pathname.slice(BASE.length - 1) // keeps a leading "/"
  if (path.startsWith('/@') || path.startsWith('/src/') || path.startsWith('/node_modules/')) return // dev server

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req)
          const cache = await caches.open(SHELL)
          if (res.ok) cache.put(BASE + 'index.html', res.clone())
          return res
        } catch {
          return (await caches.match(BASE + 'index.html', { ignoreVary: true })) || (await caches.match(BASE, { ignoreVary: true })) || Response.error()
        }
      })(),
    )
    return
  }
  if (path.startsWith('/assets/') || path.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(RUNTIME).then((c) => c.put(req, res.clone()))
            return res
          }),
      ),
    )
    return
  }
  if (path.startsWith('/curriculum/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME)
        const hit = await caches.match(req, { ignoreVary: true })
        const net = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone())
            return res
          })
          .catch(() => hit || Response.error())
        return hit || net
      })(),
    )
  }
})

self.addEventListener('message', (event) => {
  const d = event.data || {}
  if (d.type === 'SHOW') {
    event.waitUntil(showReminder(d.title, d.body, d.url, d.tag))
  }
})

function showReminder(title, body, url, tag) {
  return self.registration.showNotification(title, {
    body,
    tag: tag || 'pd-reminder',
    renotify: false,
    icon: BASE + 'icons/icon-192.png',
    badge: BASE + 'icons/icon-192.png',
    data: { url: url || BASE },
  })
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || BASE
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const c of all) {
        if ('focus' in c) {
          await c.focus()
          if ('navigate' in c) await c.navigate(url)
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})

// ---------- Background reminder (best effort) ----------
function idbGet(key) {
  return new Promise((resolve) => {
    const open = indexedDB.open('practice-desk', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => resolve(undefined)
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readonly')
      const r = tx.objectStore('kv').get(key)
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => resolve(undefined)
    }
  })
}
function idbSet(key, value) {
  return new Promise((resolve) => {
    const open = indexedDB.open('practice-desk', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => resolve()
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    }
  })
}
function localParts(tz) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
  const g = (t) => parts.find((p) => p.type === t).value
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}

async function backgroundCheck() {
  const s = await idbGet('reminder')
  if (!s || !s.enabled) return
  const now = localParts(s.tz || 'UTC')
  if (now.time < s.time) return
  if (s.lastShown === now.date) return
  // The summary is from the last time the app was open; only trust it for that same day.
  const fresh = s.summaryDate === now.date
  const body = fresh
    ? [s.remaining ? `${s.remaining} task${s.remaining === 1 ? '' : 's'} left today` : null, s.reviews && s.reviewsDue ? `${s.reviewsDue} review${s.reviewsDue === 1 ? '' : 's'} due` : null].filter(Boolean).join(' · ')
    : 'Open Practice Desk to see today’s plan.'
  if (fresh && !body) return
  await showReminder('Practice Desk', body, BASE, 'pd-daily')
  await idbSet('reminder', { ...s, lastShown: now.date })
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'pd-daily') event.waitUntil(backgroundCheck())
})
