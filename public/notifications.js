function destination(value) {
  try {
    const url = new URL(value || '/', self.location.origin);
    if (
      url.origin === self.location.origin &&
      /^\/(bookings(\/[\w-]+)?|bills|vehicles|settings|calendar)?$/.test(url.pathname)
    )
      return url.href;
  } catch {}
  return self.location.origin + '/';
}
self.addEventListener('push', (event) => {
  let p = {};
  try {
    p = event.data?.json() || {};
  } catch {}
  event.waitUntil(
    self.registration.showNotification('SafarBook', {
      body: String(p.body || 'Reminder').slice(0, 160),
      icon: '/brand/generated/icon-192.png',
      badge: '/brand/generated/icon-192.png',
      tag: p.tag,
      data: { url: destination(p.url) },
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = destination(event.notification.data?.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const match = windows.find((c) => c.url === url);
      if (match) return match.focus();
      return self.clients.openWindow(url);
    })(),
  );
});
