/* Service worker: shows reminder notifications and opens the app when one is tapped. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// the app asks a newly installed worker to take over right away when the user taps "Update now"
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'PisaPal', {
    body: d.body || 'Tap to log your spending.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: d.tag || 'reminder',          // a newer reminder replaces an older one instead of stacking
    renotify: true,
    data: { url: d.url || '/' },
    actions: [{ action: 'add', title: 'Add expense' }],
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.action === 'add' ? '/?add=expense' : (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
    if (open) { await open.focus(); return open.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
