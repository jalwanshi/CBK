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
  const tr = (en, hi, mix) =>
    device.lang === 'hi' ? hi : device.lang === 'hinglish' ? mix : en;
  const clock = (stamp) => formatTimeIST(stamp).toUpperCase();
  function add(event, title, body, url, seconds = 86400, ttl = 1800) {
    result.push({
      event,
      seconds,
      ttl,
      message: { title, body, url, tag: event },
    });
  }
  if (device.test_key)
    add(
      'test/' + device.test_key,
      tr('🔔 Reminders are on', '🔔 रिमाइंडर चालू हैं', '🔔 Reminders on hain'),
      tr(
        'Your test notification arrived on this device.',
        'इस डिवाइस पर टेस्ट सूचना मिल गई।',
        'Is device par test notification aa gaya.',
      ),
      '/settings',
    );
  let today = 0,
    first = Infinity,
    late = 0,
    due = 0;
  for (const b of trips) {
    if (
      b.archived_at ||
      b.owner_id !== device.owner_id ||
      b.booking_status !== 'confirmed' ||
      b.status === 'cancelled'
    )
      continue;
    if (b.journey_status === 'not_started' && b.status === 'confirmed') {
      const start = Date.parse(b.start_at),
        wait = (start - now) / 60000;
      const n = device.minutes
        .filter((x) => wait > 0 && wait <= x)
        .sort((a, b) => a - b)[0];
      const same = toISTDateInput(b.start_at) === day;
      if (n) {
        const mins = Math.ceil(wait);
        const title =
          mins <= 15
            ? tr(
                '🚘 Departure in ' +
                  mins +
                  (mins === 1 ? ' minute' : ' minutes'),
                '🚘 ' + mins + ' मिनट में रवानगी',
                '🚘 ' + mins + ' min mein trip shuru',
              )
            : tr('🚘 Upcoming trip', '🚘 अगली यात्रा', '🚘 Agli trip');
        const when = same
          ? tr('Today', 'आज', 'Aaj')
          : tr('Tomorrow', 'कल', 'Kal');
        add(
          'trip/' + b.id + '/' + start + '/' + n,
          title,
          when +
            ' · ' +
            clock(b.start_at) +
            '\n' +
            tr(
              'Tap for pickup details.',
              'पिकअप की जानकारी देखें।',
              'Pickup details dekhein.',
            ),
          '/bookings/' + b.id,
          86400,
          Math.max(1, Math.min(mins <= 15 ? 60 : 300, Math.floor(wait * 60))),
        );
      }
      if (same && wait > 0) {
        today++;
        first = Math.min(first, start);
      }
    }
    if (!daily) continue;
    if (
      b.journey_status === 'in_progress' &&
      b.end_at &&
      Date.parse(b.end_at) < now
    )
      late++;
    const date =
      b.payment_due_date ||
      ((b.completed_at || b.end_at) &&
        toISTDateInput(b.completed_at || b.end_at));
    if (date && date <= day && bookingBalance(b) > 0) due++;
  }
  if (daily) {
    if (today)
      add(
        'today/' + day,
        tr(
          '📅 ' + today + (today === 1 ? ' trip today' : ' trips today'),
          '📅 आज की यात्राएँ · ' + today,
          '📅 Aaj ki trips · ' + today,
        ),
        tr('Next departure', 'अगली रवानगी', 'Agli trip') +
          ' · ' +
          clock(new Date(first)) +
          '\n' +
          tr(
            'View your schedule.',
            'आज का शेड्यूल देखें।',
            'Aaj ka schedule dekhein.',
          ),
        '/calendar',
        86400,
        Math.max(1, Math.min(1800, Math.floor((first - now) / 1000))),
      );
    if (late)
      add(
        'late/' + day,
        tr(
          '⏱ Trip status pending',
          '⏱ यात्रा की स्थिति जाँचें',
          '⏱ Trip status pending',
        ),
        tr(
          late === 1
            ? 'One trip is past its end time. Tap to review.'
            : late + ' trips are past their end time. Tap to review.',
          'तय समय बीत गया है। चालू यात्राएँ जाँचें।',
          'End time beet gaya hai. Ongoing trips dekhein.',
        ),
        '/bookings?status=ongoing',
      );
    if (due)
      add(
        'payments',
        tr('💳 Payment due', '💳 भुगतान बाकी है', '💳 Payment baaki hai'),
        tr(
          due===1?'View the balance for 1 booking.':'View balances for '+due+' bookings.',
          due+' बुकिंग की बकाया राशि देखें।',
          due+' booking'+(due===1?'':'s')+' ka balance dekhein.',
        ),
        '/bookings?status=pending',
        259200,
      );
    const docs = [];
    for (const v of vehicles) {
      if (!v.active || v.owner_id !== device.owner_id) continue;
      for (const [date, name] of [
        [v.insurance_expiry, tr('Insurance', 'बीमा', 'Insurance')],
        [v.puc_expiry, 'PUC'],
        [v.permit_expiry, tr('Permit', 'परमिट', 'Permit')],
      ]) {
        if (!date) continue;
        const days = (Date.parse(date) - Date.parse(day)) / 86400000;
        if (days <= 7) docs.push({ name, days });
      }
    }
    if (docs.length) {
      const { name, days } = docs.sort((a, b) => a.days - b.days)[0];
      const status =
        days < 0
          ? tr('expired', 'की अवधि खत्म', 'expire ho gaya')
          : days === 0
            ? tr('expires today', 'की आखिरी तारीख आज', 'aaj expire hoga')
            : tr(
                'expires in ' + days + (days === 1 ? ' day' : ' days'),
                days + ' दिन में समाप्त',
                days + ' din mein expire hoga',
              );
      add(
        'documents/' + day,
        '📄 ' + name + ' ' + status,
        tr(
          'Check renewal dates in Vehicles.',
          'गाड़ी के दस्तावेज़ और तारीखें देखें।',
          'Vehicles mein renewal dates dekhein.',
        ),
        '/vehicles',
      );
    }
  }
  return result;
}
