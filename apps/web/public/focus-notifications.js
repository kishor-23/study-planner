self.addEventListener('push', event => {
  let timer
  try { timer = event.data?.json()?.timer } catch { return }
  if (typeof timer !== 'string') return
  event.waitUntil(self.registration.showNotification('Focus timer complete', {
    body: 'Your study session is finished.',
    icon: '/icon-192.png',
    tag: 'focus-' + timer,
    data: { focusTimer: true },
  }))
})

self.addEventListener('notificationclick', event => {
  if (!event.notification.data?.focusTimer) return
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (windows.length) await windows[0].focus()
    else await self.clients.openWindow('/#dashboard')
  })())
})
