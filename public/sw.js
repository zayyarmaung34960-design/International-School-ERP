/* International School ERP — Hardened Service Worker for Background Status-Bar Notifications */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'International School ERP',
    body: 'အသိပေးချက်အသစ် ရောက်ရှိပါသည်',
    url: '/'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        title: parsed?.notification?.title || parsed?.data?.title || parsed?.title || payload.title,
        body: parsed?.notification?.body || parsed?.data?.body || parsed?.body || payload.body,
        url: parsed?.data?.url || parsed?.fcmOptions?.link || '/'
      };
    }
  } catch {
    try {
      const txt = event.data?.text();
      if (txt) payload.body = txt;
    } catch {}
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: 'school-erp-' + Date.now(),
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: payload.url || '/' }
    }).catch(() => {})
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    }).catch(() => {})
  );
});
