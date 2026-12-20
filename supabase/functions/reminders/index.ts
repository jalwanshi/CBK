import webpush from 'npm:web-push@3.6.7';
import { events, allowed } from './events.js';
const env = (key: string) => {
  const val = Deno.env.get(key);
  if (!val) throw Error('Missing configuration');
  return val;
};
const secret = env('REMINDER_KEY');
const vapidDetails = {
  subject: env('VAPID_CONTACT'),
  publicKey: env('VAPID_PUBLIC'),
  privateKey: env('VAPID_PRIVATE'),
};
const key = env('SUPABASE_SERVICE_ROLE_KEY');
async function db(path: string, method = 'GET', body?: unknown) {
  const r = await fetch(env('SUPABASE_URL') + '/rest/v1/' + path, {
    method,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw Error('DB ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
Deno.serve(async (req) => {
  if (req.method !== 'POST' || secret.length < 32 || req.headers.get('x-reminder-key') !== secret)
    return new Response('Denied', { status: 403 });
  const now = Date.now(),
    ist = new Date(now + 19800000),
    daily = ist.getUTCHours() === 7 && ist.getUTCMinutes() < 10;
  let sent = 0,
    failed = 0;
  try {
    const devices = await db('push_devices?select=*&order=id');
    if (daily) await db('push_receipts?until_at=lt.' + new Date(now).toISOString(), 'DELETE');
    for (const d of devices) {
      try {
        const device = 'push_devices?id=eq.' + d.id;
        if (!allowed(d.endpoint)) {
          await db(device, 'DELETE');
          continue;
        }
        const filter =
          'owner_id=eq.' + d.owner_id + '&archived_at=is.null&booking_status=eq.confirmed';
        const path = daily
          ? 'bookings?select=*,payments(*)&' + filter
          : 'bookings?select=id,owner_id,start_at,status,booking_status,journey_status&' +
            filter +
            '&journey_status=eq.not_started&start_at=gt.' +
            new Date(now).toISOString() +
            '&start_at=lte.' +
            new Date(now + 43200000).toISOString();
        const trips = [];
        for (let offset = 0; ; offset += 500) {
          const rows = await db(path + '&order=id&limit=500&offset=' + offset);
          trips.push(...rows);
          if (rows.length < 500) break;
        }
        const vehicles = daily
          ? await db(
              'vehicles?select=owner_id,active,insurance_expiry,puc_expiry,permit_expiry&owner_id=eq.' +
                d.owner_id,
            )
          : [];
        for (const item of events(d, trips, vehicles, now, daily)) {
          const details = webpush.generateRequestDetails(
            { endpoint: d.endpoint, keys: d.keys },
            JSON.stringify(item.message),
            { vapidDetails, TTL: item.ttl, urgency: 'high' },
          );
          if (
            !(await db('rpc/claim_push', 'POST', {
              p_device: d.id,
              p_event: item.event,
              p_seconds: item.seconds,
            }))
          )
            continue;
          let accepted = false;
          try {
            const r = await fetch(d.endpoint, {
              method: 'POST',
              headers: details.headers,
              body: details.body,
              redirect: 'error',
              signal: AbortSignal.timeout(7000),
            });
            await r.body?.cancel();
            if (r.status === 404 || r.status === 410) {
              await db(device, 'DELETE');
              break;
            }
            if (!r.ok) throw Error('Push rejected');
            accepted = true;
            sent++;
            const test = item.event.startsWith('test/');
            await db(device + (test ? '&test_key=eq.' + d.test_key : ''), 'PATCH', {
              last_ok: new Date().toISOString(),
              ...(test ? { test_key: null } : {}),
            });
          } catch {
            failed++;
            if (!accepted)
              await db(
                'push_receipts?device=eq.' + d.id + '&event=eq.' + encodeURIComponent(item.event),
                'DELETE',
              );
          }
        }
      } catch {
        failed++;
      }
    }
  } catch {
    failed++;
  }
  return Response.json({ sent, failed }, { status: failed ? 502 : 200 });
});
