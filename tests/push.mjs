import assert from 'node:assert/strict';
import { events, allowed } from '../supabase/functions/reminders/events.js';
const now = Date.parse('2026-12-18T07:00:00+05:30');
const d = { owner_id: 'me', lang: 'hi', minutes: [720, 360, 180, 60, 15] };
const b = {
  owner_id: 'me',
  booking_status: 'confirmed',
  status: 'confirmed',
  journey_status: 'not_started',
  start_at: new Date(now + 60000).toISOString(),
  id: '1',
  customer_name: 'Secret',
  payments: [],
  fare_type: 'fixed',
  fixed_price: 4500,
};
for (const n of d.minutes) {
  const items = events(
    d,
    [{ ...b, start_at: new Date(now + 60000 * n).toISOString() }],
    [],
    now,
    false,
  );
  assert.equal(items.length, 1);
  assert.ok(items[0].event.endsWith('/' + n));
  assert.ok(!JSON.stringify(items).includes('Secret'));
}
for (const change of [
  { archived_at: '2026-12-15' },
  { status: 'cancelled' },
  { owner_id: 'other' },
  { journey_status: 'completed' },
  { start_at: new Date(now - 1).toISOString() },
])
  assert.equal(events(d, [{ ...b, ...change }], [], now, false).length, 0);
const late = {
  ...b,
  status: 'completed',
  journey_status: 'completed',
  end_at: new Date(now - 86400000).toISOString(),
};
assert.deepEqual(
  events(d, [late], [], now, true).map((e) => e.event),
  ['payments'],
);
assert.equal(
  events(d, [{ ...late, payments: [{ amount: 4500, type: 'final' }] }], [], now, true).length,
  0,
);
assert.equal(
  events(d, [], [{ active: true, owner_id: 'me', permit_expiry: '2026-12-19' }], now, true).length,
  1,
);
assert.ok(
  allowed('https://web.push.apple.com/x') && !allowed('https://fcm.googleapis.com.fake.test/x'),
);
console.log('Push timing, privacy, cancellation, balances and documents passed');

assert.equal(
  events(d, [{ ...late, status: 'confirmed', journey_status: 'not_started' }], [], now, true).some(
    (item) => item.event === 'payments',
  ),
  false,
);
