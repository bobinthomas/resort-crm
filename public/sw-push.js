/* eslint-disable no-undef */
self.addEventListener('push', function (event) {
  let payload = { title: 'ResortFlow', body: '', url: '/' }
  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() }
    }
  } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(payload.title || 'ResortFlow', {
      body: payload.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: payload.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', function (event) {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const c = clientList[i]
        if (c.url && 'focus' in c) return c.focus()
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url.startsWith('http') ? url : self.location.origin + url)
      }
    })
  )
})
