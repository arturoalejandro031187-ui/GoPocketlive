/* Service worker mínimo: solo push + clic. Sin cache de rutas. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'GoPocket Live', body: event.data ? String(event.data.text()) : '' };
  }
  const title = data.title || 'GoPocket Live';
  const url = typeof data.url === 'string' ? data.url : '/dashboard';
  const options = {
    body: data.body || '',
    data: { url },
    icon: '/icon.svg',
    badge: '/icon.svg',
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let url = (event.notification.data && event.notification.data.url) || '/dashboard';
  try {
    url = new URL(url, self.location.origin).href;
  } catch {
    url = self.location.origin + '/dashboard';
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (!client.url || !('focus' in client)) continue;
        if (typeof client.navigate === 'function') {
          return client
            .navigate(url)
            .then(() => client.focus())
            .catch(() => (self.clients.openWindow ? self.clients.openWindow(url) : undefined));
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
