import { bookingBalance } from './customerBalance.js';
import { toISTDateInput, formatTimeIST } from './format.js';
export function allowed(endpoint) {
  const url = new URL(endpoint);
  return (
    url.protocol === 'https:' &&
    !url.port &&
    !url.username &&
    !url.password &&
    /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
      url.hostname,
    )
  );
}
export function events(device, trips, vehicles, now, daily) {
  const result = [],
    day = toISTDateInput(new Date(now));
  const tr = (en, hi, mix) => (device.lang === 'hi' ? hi : device.lang === 'hinglish' ? mix : en);
  function add(event, body, url = '/', seconds = 86400, ttl = 1800) {
    result.push({ event, seconds, ttl, message: { title: 'SafarBook', body, url, tag: event } });
  }
  if (device.test_key)
    add(
      'test/' + device.test_key,
      tr('Background alerts connected', 'बैकग्राउंड सूचनाएँ चालू हैं', 'Background alerts chalu hain'),
      '/settings',
    );
  let today = 0,
    late = false,
    due = false;
  for (const b of trips) {
    if (
      b.archived_at ||
      b.owner_id !== device.owner_id ||
      b.booking_status !== 'confirmed' ||
      b.status === 'cancelled'
    )
      continue;
    if (b.journey_status === 'not_started' && b.status === 'confirmed') {
      const wait = (Date.parse(b.start_at) - now) / 60000;
      const n = device.minutes.filter((x) => wait > 0 && wait <= x).sort((a, b) => a - b)[0];
      if (n)
        add(
          'trip/' + b.id + '/' + Date.parse(b.start_at) + '/' + n,
          tr('Trip at ', 'यात्रा का समय ', 'Trip ka time ') + formatTimeIST(b.start_at),
          '/bookings/' + b.id,
          86400,
          Math.max(1, Math.min(300, Math.floor(wait * 60))),
        );
      if (toISTDateInput(b.start_at) === day) today++;
    }
    if (!daily) continue;
    if (b.journey_status === 'in_progress' && b.end_at && Date.parse(b.end_at) < now) late = true;
    const date =
      b.payment_due_date ||
      ((b.completed_at || b.end_at) && toISTDateInput(b.completed_at || b.end_at));
    if (date && date <= day && bookingBalance(b) > 0) due = true;
  }
  if (daily) {
    if (today)
      add(
        'today/' + day,
        tr('Scheduled today', 'आज की यात्राएँ', 'Aaj ki trips') + ' · ' + today,
        '/calendar',
      );
    if (late)
      add(
        'late/' + day,
        tr('Check trips awaiting completion', 'अधूरी यात्राएँ देखें', 'Pending trips check karein'),
        '/bookings?status=ongoing',
      );
    if (due)
      add(
        'payments',
        tr('Review outstanding payments', 'बकाया भुगतान देखें', 'Baaki payments dekhein'),
        '/bookings?status=pending',
        259200,
      );
    const cutoff = toISTDateInput(new Date(now + 7 * 86400000));
    if (
      vehicles.some(
        (v) =>
          v.owner_id === device.owner_id &&
          v.active &&
          [v.puc_expiry, v.permit_expiry, v.insurance_expiry].some((x) => x && x <= cutoff),
      )
    )
      add(
        'documents/' + day,
        tr(
          'Review vehicle document expiry',
          'वाहन के दस्तावेज़ जाँचें',
          'Gaadi ke documents check karein',
        ),
        '/vehicles',
      );
  }
  return result;
}
