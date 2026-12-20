function destination(value) {
  try {
    const url = new URL(value || '/', self.location.origin);
    if (
      url.origin === self.location.origin &&
      /^\/(bookings(\/[\w-]+)?|bills|vehicles|settings|calendar|online|admin)?$/.test(
        url.pathname,
      )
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
  // Older senders used the app name as the title for every event.
  const category = String(p?.tag || '').split('/')[0];
  const fallback = {
    trip: '🚘 Upcoming trip',
    payments: '💳 Payment reminder',
    documents: '📄 Vehicle documents',
    today: '📅 Today’s schedule',
    late: '⏱ Trip update',
    test: '🔔 Test notification',
  };
  const subject = typeof p?.title === 'string' ? p.title.trim() : '';
  const title =
    subject && subject !== 'SafarBook'
      ? subject.slice(0, 85)
      : Object.hasOwn(fallback, category)
        ? fallback[category]
        : '🔔 Reminder';
  event.waitUntil(
    self.registration.showNotification(title, {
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
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const match = windows.find((c) => c.url === url);
      if (match) return match.focus();
      return self.clients.openWindow(url);
    })(),
  );
});
