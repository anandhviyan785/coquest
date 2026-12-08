/* CoQuest service worker. It shows practice reminders (including push reminders sent while CoQuest is
   closed) and opens the app when one is tapped. It does not cache anything and never touches network requests. */
const ICON = '/apple-touch-icon.png'
const BADGE = '/favicon.png'
const TAG = 'coquest-reminder'
const FALLBACK = { title: 'coquest', body: 'A quick lesson is waiting for you. You have got this!', url: '/learn' }
const MAX_TITLE = 80
const MAX_BODY = 200

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

/** Reads the push message, keeping only plain text and an in-app link. */
const readPush = (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }
  const title = typeof data.title === 'string' && data.title ? data.title.slice(0, MAX_TITLE) : FALLBACK.title
  const body = typeof data.body === 'string' && data.body ? data.body.slice(0, MAX_BODY) : FALLBACK.body
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : FALLBACK.url
  return { title, body, url }
}

self.addEventListener('push', (event) => {
  const { title, body, url } = readPush(event)
  // The same tag as in-app reminders, so a push and a tab reminder never stack up as two notifications.
  event.waitUntil(self.registration.showNotification(title, { body, icon: ICON, badge: BADGE, tag: TAG, data: { url } }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows[0]
      if (!open) return self.clients.openWindow(url)
      // navigate() only works on pages this worker controls; otherwise just bring CoQuest to the front.
      return open.focus().then((client) => client.navigate(url).catch(() => client))
    }),
  )
})
