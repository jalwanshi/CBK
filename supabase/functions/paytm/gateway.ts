import checksum from './checksum.ts';

export type Order = {
  order: string;
  mid: string;
  slug: string;
  amount: number;
  environment: 'live' | 'stage';
  state: string;
  skip?: boolean;
};
type Json = Record<string, unknown>;
type DB = (op: string, args: Json) => Promise<Order>;
type Config = (name: string) => string;
const orderPattern = /^SB[a-f0-9]{32}$/;
const host = (o: Order) =>
  o.environment === 'stage'
    ? 'https://securestage.paytmpayments.com'
    : 'https://secure.paytmpayments.com';
const validId = (s: string) => /^[a-zA-Z0-9_-]{1,80}$/.test(s);
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};
const json = (body: unknown, status = 200) =>
  Response.json(body, { headers, status });
const reject = () =>
  json(
    { error: 'Unable to verify payment. Check status before paying again.' },
    400,
  );

export function gateway(db: DB, env: Config, send: typeof fetch = fetch) {
  function settings(o: Order) {
    if (
      !['live', 'stage'].includes(o.environment) ||
      !orderPattern.test(o.order) ||
      !/^[A-Za-z0-9]{6,30}$/.test(o.mid)
    )
      throw Error('Invalid order');
    const key = env('SB_PAYTM_' + o.environment.toUpperCase() + '_' + o.mid);
    if (!key || new TextEncoder().encode(key).length !== 16)
      throw Error('Merchant not configured');
    return key;
  }
  function origin() {
    const u = new URL(env('PAYTM_SITE_URL'));
    if (u.protocol !== 'https:' || u.username || u.password)
      throw Error('HTTPS required');
    return u.origin;
  }
  async function post(o: Order, path: string, body: Json) {
    const key = settings(o);
    const signature = await checksum.generateSignature(
      JSON.stringify(body),
      key,
    );
    const response = await send(host(o) + path, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body, head: { signature } }),
      signal: AbortSignal.timeout(8500),
    });
    if (!response.ok) throw Error('Provider unavailable');
    const reply = await response.json();
    if (
      !reply?.body ||
      !reply.head?.signature ||
      !(await checksum.verifySignature(
        JSON.stringify(reply.body),
        key,
        reply.head.signature,
      ))
    )
      throw Error('Unverified response');
    return reply.body;
  }
  async function check(o: Order) {
    if (o.skip) return o.state;
    const b = await post(o, '/v3/order/status', {
      mid: o.mid,
      orderId: o.order,
    });
    if (b.mid !== o.mid || b.orderId !== o.order)
      throw Error('Unmatched order');
    const base = { order: o.order, mid: o.mid, environment: o.environment };
    if (b.resultInfo?.resultStatus === 'TXN_FAILURE') {
      return (await db('finish', { ...base, result: 'failed' })).state;
    }
    if (b.resultInfo?.resultStatus !== 'TXN_SUCCESS') return 'pending';
    if (typeof b.txnId !== 'string' || !validId(b.txnId))
      throw Error('Missing transaction');
    // This API may omit currency on INR-only orders. Initiation always specifies INR.
    const amount = String(b.txnAmount);
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) throw Error('Missing amount');
    return (
      await db('finish', {
        ...base,
        result: 'success',
        txn: b.txnId,
        amount,
        mode: b.paymentMode,
        currency: b.currency ?? 'INR',
        refunded: Number(b.refundAmt ?? 0) === 0 ? 'no' : 'yes',
        bank:
          typeof b.bankTxnId === 'string' &&
          validId(b.bankTxnId) &&
          b.bankTxnId.toUpperCase() !== 'NULL'
            ? b.bankTxnId
            : '',
      })
    ).state;
  }
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers });
    if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
    const action = new URL(req.url).pathname.split('/').pop();
    try {
      if (Number(req.headers.get('Content-Length')) > 32768) return reject();
      if (action === 'callback' || action === 'webhook') {
        const fields: Record<string, string> = {};
        for (const [k, v] of (await req.formData()).entries()) {
          if (typeof v !== 'string' || k in fields || !/^\w+$/.test(k))
            return reject();
          fields[k] = v;
        }
        const order = fields.ORDERID;
        if (!orderPattern.test(order) || !fields.CHECKSUMHASH) return reject();
        const o = await db('check', { order, callback: 'yes' });
        // Terminal retries need no settlement, but always authenticate the callback.
        if (
          o.mid !== fields.MID ||
          !(await checksum.verifySignature(
            { ...fields },
            settings(o),
            fields.CHECKSUMHASH,
          ))
        )
          return reject();
        if (action === 'webhook') {
          await check(o);
          return json({ ok: true });
        }
        // Never put the private tracking token in a provider callback or redirect.
        const url = origin() + '/book/' + o.slug + '#paytm=' + order;
        try {
          await check(o);
        } catch {
          /* guest refresh and reconciliation retry the signed status query */
        }
        return new Response(null, {
          status: 303,
          headers: { ...headers, Location: url },
        });
      }
      const raw = await req.text();
      if (raw.length > 500) return reject();
      const input = JSON.parse(raw);
      if (input.op === 'check' && orderPattern.test(input.order)) {
        const o = await db('check', { order: input.order });
        await check(o);
        return json({ ok: true });
      }
      if (
        input.op !== 'start' ||
        typeof input.token !== 'string' ||
        !/^[0-9a-f-]{36}$/.test(input.token)
      )
        return reject();
      origin();
      settings(await db('prepare', { token: input.token }));
      const o = await db('start', { token: input.token });
      const query = '?mid=' + o.mid + '&orderId=' + o.order;
      const b = await post(o, '/theia/api/v1/initiateTransaction' + query, {
        requestType: 'Payment',
        mid: o.mid,
        websiteName: o.environment === 'live' ? 'DEFAULT' : 'WEBSTAGING',
        orderId: o.order,
        txnAmount: { value: Number(o.amount).toFixed(2), currency: 'INR' },
        userInfo: { custId: o.order },
        enablePaymentMode: [{ mode: 'UPI' }],
        callbackUrl: env('SUPABASE_URL') + '/functions/v1/paytm/callback',
      });
      if (b.resultInfo?.resultStatus !== 'S' || !b.txnToken) {
        if (b.resultInfo?.resultStatus === 'F')
          await db('finish', {
            order: o.order,
            mid: o.mid,
            environment: o.environment,
            result: 'failed',
          });
        return reject();
      }
      return json({
        order: o.order,
        mid: o.mid,
        txnToken: b.txnToken,
        environment: o.environment,
      });
    } catch {
      return json(
        {
          error:
            'Payment status unavailable. Do not pay again. Refresh status or contact the operator.',
        },
        503,
      );
    }
  };
}
