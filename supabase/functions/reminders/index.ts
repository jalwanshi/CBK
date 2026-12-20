import webpush from 'npm:web-push@3.6.7';
import { events, allowed } from './events.js';
const env = (key: string) => {
  const val = Deno.env.get(key)?.trim();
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
const api = env('SUPABASE_URL').replace(/\/+$/, '') + '/rest/v1/';
class SafeError extends Error {}
type Device = {
  id: string;
  owner_id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  test_key: string | null;
  lang: string;
  minutes: number[];
};
type Row = Record<string, unknown>;

async function db(path: string, method = 'GET', body?: unknown) {
  const r = await fetch(api + path, {
    method,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) {
    const code = await r
      .json()
      .then((x) => x?.code)
      .catch(() => null);
    const table = path.split('?')[0];
    throw new SafeError(
      table +
        '_' +
        r.status +
        (/^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(code) ? '_' + code : ''),
    );
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// Read all pages before delivery, since expired subscriptions can be deleted.
async function allRows<T>(path: string): Promise<T[]> {
  const result: T[] = [];
  const limit = 500;
  for (let offset = 0; ; offset += limit) {
    const page = await db(
      path + '&order=id&limit=' + limit + '&offset=' + offset,
    );
    if (!Array.isArray(page)) throw new SafeError('invalid_rows');
    result.push(...page);
    if (page.length < limit) return result;
  }
}

Deno.serve(async (req: Request) => {
  if (
    req.method !== 'POST' ||
    secret.length < 32 ||
    req.headers.get('x-reminder-key') !== secret
  )
    return new Response('Denied', { status: 403 });
  const now = Date.now(),
    ist = new Date(now + 19800000),
    daily = ist.getUTCHours() === 7 && ist.getUTCMinutes() < 10;
  const errors: Record<string, number> = {};
  let stage = 'devices';
  let sent = 0,
    failed = 0,
    expired = 0;
  function report(e: unknown) {
    failed++;
    const reason =
      e instanceof SafeError
        ? e.message
        : e instanceof Error && e.name === 'TimeoutError'
          ? 'timeout'
          : 'error';
    const code = stage + '_' + reason;
    errors[code] = (errors[code] || 0) + 1;
  }

  try {
    const devices = await allRows<Device>('push_devices?select=*');
    if (daily) {
      stage = 'cleanup';
      try {
        await db(
          'push_receipts?until_at=lt.' + new Date(now).toISOString(),
          'DELETE',
        );
      } catch (e) {
        report(e);
      }
    }
    type Notice = {
      online?: boolean;
      id: string;
      owner: string | null;
      message: string;
      review: boolean;
    };
    let notices: Notice[] = [];
    try {
      stage = 'announcements';
      notices = (await db('rpc/notice_jobs_v51', 'POST', {})) || [];
      notices.push(...((await db('rpc/connect_notices', 'POST', {})) || []));
    } catch (e) {
      report(e);
    }
    for (const d of devices) {
      try {
        const device = 'push_devices?id=eq.' + d.id;
        stage = 'endpoint';
        if (!allowed(d.endpoint)) {
          report(new SafeError('unsupported'));
          continue;
        }
        async function deliver(items: ReturnType<typeof events>) {
          for (const item of items) {
            let claimed = false,
              accepted = false;
            try {
              stage = 'prepare';
              const details = webpush.generateRequestDetails(
                { endpoint: d.endpoint, keys: d.keys },
                JSON.stringify(item.message),
                { vapidDetails, TTL: item.ttl, urgency: 'high' },
              );
              stage = 'claim';
              if (
                !(await db('rpc/claim_push', 'POST', {
                  p_device: d.id,
                  p_event: item.event,
                  p_seconds: item.seconds,
                }))
              )
                continue;
              claimed = true;
              stage = 'provider';
              const headers = new Headers(details.headers);
              headers.delete('content-length');
              const r = await fetch(d.endpoint, {
                method: 'POST',
                headers,
                body: details.body,
                redirect: 'error',
                signal: AbortSignal.timeout(7000),
              });
              await r.body?.cancel().catch(() => {});
              if (r.status === 404 || r.status === 410) {
                stage = 'expire';
                await db(device, 'DELETE');
                expired++;
                return false;
              }
              if (!r.ok) throw new SafeError(String(r.status));
              accepted = true;
              stage = 'save';
              sent++;
              const test = item.event.startsWith('test/');
              await db(
                device + (test ? '&test_key=eq.' + d.test_key : ''),
                'PATCH',
                {
                  last_ok: new Date().toISOString(),
                  ...(test ? { test_key: null } : {}),
                },
              );
            } catch (e) {
              report(e);
              if (claimed && !accepted) {
                stage = 'retry';
                try {
                  await db(
                    'push_receipts?device=eq.' +
                      d.id +
                      '&event=eq.' +
                      encodeURIComponent(item.event),
                    'DELETE',
                  );
                } catch (releaseError) {
                  report(releaseError);
                }
              }
            }
          }
          return true;
        }
        stage = 'test';
        if (d.test_key && !(await deliver(events(d, [], [], now, false))))
          continue;
        stage = 'announcements';
        const batch = notices
          .filter((n) => !n.owner || n.owner === d.owner_id)
          .map((n) => ({
            event: 'notice/' + n.id,
            seconds: 86400,
            ttl: 3600,
            message: {
              title: n.online
                ? 'Verify online booking'
                : n.review
                  ? 'Business review'
                  : 'SafarBook update',
              body: n.message,
              url: n.online ? '/online' : n.review ? '/admin' : '/settings',
              tag: 'notice/' + n.id,
            },
          }));
        if (batch.length && !(await deliver(batch))) continue;
        stage = 'read';
        const filter =
          'owner_id=eq.' +
          d.owner_id +
          '&archived_at=is.null&booking_status=eq.confirmed';
        const path = daily
          ? 'bookings?select=*,payments(*)&' + filter
          : 'bookings?select=id,owner_id,start_at,status,booking_status,journey_status,archived_at&' +
            filter +
            '&journey_status=eq.not_started&start_at=gt.' +
            new Date(now).toISOString() +
            '&start_at=lte.' +
            new Date(now + 43200000).toISOString();
        const trips = await allRows<Row>(path);
        const vehicles = daily
          ? await allRows<Row>(
              'vehicles?select=owner_id,active,insurance_expiry,puc_expiry,permit_expiry&owner_id=eq.' +
                d.owner_id,
            )
          : [];
        stage = 'events';
        await deliver(
          events({ ...d, test_key: null }, trips, vehicles, now, daily),
        );
      } catch (e) {
        report(e);
      }
    }
  } catch (e) {
    report(e);
  }
  const summary = { version: 3, sent, failed, expired, errors };
  if (failed) console.error(JSON.stringify(summary));
  return Response.json(summary, { status: failed ? 502 : 200 });
});
