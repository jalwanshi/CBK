import { readLocal, storeLocal, vaultOwner } from './localVault';
const allowed = new Set([
  'profiles',
  'vehicles',
  'customers',
  'routes',
  'bookings',
  'booking_vehicles',
  'payments',
  'bills',
  'expenses',
  'invoice_adjustments',
  'audit_logs',
  'bill_sequences',
  'receipt_sequences',
]);
const stableOrder: Record<string, string> = { receipt_sequences: 'fy', bill_sequences: 'fy' };
const inflight = new Map<string, Promise<Response>>();
export const dataTransport: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const table = url.pathname.split('/').pop()!;
  const owner = vaultOwner();
  const headers = new Headers(init?.headers);
  const method = init?.method ?? 'GET';
  if (method !== 'GET' || !owner || !allowed.has(table) || !url.pathname.includes('/rest/v1/'))
    return fetch(input, init);
  const key = 'read/' + url.pathname + url.search + headers.get('accept');
  const cached = async () => {
    const rec = await readLocal<{ body: string; time: number }>(key, owner).catch(() => null);
    if (!rec) throw new Error('No offline copy. Open this page online first.');
    window.dispatchEvent(new CustomEvent('safarbook:cached', { detail: rec.time }));
    return new Response(rec.body, { headers: { 'Content-Type': 'application/json' } });
  };
  if (!navigator.onLine) return cached();
  const load = async () => {
    const list =
      !headers.get('accept')?.includes('object') &&
      !url.searchParams.has('limit') &&
      !url.searchParams.has('offset') &&
      !headers.has('range');
    if (list) {
      const order = url.searchParams.get('order');
      const tie = stableOrder[table] || 'id';
      if (!order?.split(',').some((k) => k.split('.')[0] === tie))
        url.searchParams.set('order', (order ? order + ',' : '') + tie + '.asc');
    }
    let result: Response | undefined;
    let body = '';
    const rows: unknown[] = [];
    try {
      for (;;) {
        if (owner !== vaultOwner()) throw new Error('Account changed');
        if (list) {
          url.searchParams.set('limit', '500');
          url.searchParams.set('offset', String(rows.length));
        }
        result = await fetch(url, init);
        if (!result.ok) return result;
        if (!list) {
          body = await result.clone().text();
          break;
        }
        const batch = await result.json();
        if (!Array.isArray(batch)) throw new Error('Unexpected database response');
        rows.push(...batch);
        if (batch.length < 500) {
          body = JSON.stringify(rows);
          break;
        }
      }
    } catch (err) {
      if (!navigator.onLine && !init?.signal?.aborted) return cached();
      throw err;
    }
    if (owner !== vaultOwner()) throw new Error('Account changed');
    await storeLocal(key, { body, time: Date.now() }, owner).catch(() =>
      window.dispatchEvent(new Event('safarbook:storage-error')),
    );
    return list ? new Response(body, { headers: { 'Content-Type': 'application/json' } }) : result!;
  };
  if (init?.signal) return load();
  const tag = owner + key;
  const pending = inflight.get(tag) ?? load().finally(() => inflight.delete(tag));
  inflight.set(tag, pending);
  return (await pending).clone();
};
