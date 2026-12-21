import { gateway, type Order } from '../supabase/functions/paytm/gateway.ts';
import sdk from '../supabase/functions/paytm/checksum.ts';
import assert from 'node:assert/strict';
const key = 'test-only-key-01';
const order: Order = {
  order: 'SB' + 'a'.repeat(32),
  mid: 'STAGINGTEST123',
  amount: 250,
  state: 'pending',
  environment: 'stage',
  slug: 'test',
};
let mode = 'pending';
const writes: Record<string, unknown>[] = [];
async function stub(op: string, args: Record<string, unknown>) {
  if (op === 'finish') writes.push(args);
  return order;
}
const env = (k: string) =>
  k === 'PAYTM_SITE_URL'
    ? 'https://booking.example'
    : k === 'SUPABASE_URL'
      ? 'https://example.supabase.co'
      : key;
const provider: typeof fetch = async (input, init) => {
  const { body, head } = JSON.parse(String(init?.body));
  assert.ok(
    await sdk.verifySignature(JSON.stringify(body), key, head.signature),
  );
  const initCall = String(input).includes('initiateTransaction');
  if (initCall) {
    assert.equal(body.txnAmount.value, '250.00');
    assert.equal(
      body.callbackUrl,
      'https://example.supabase.co/functions/v1/paytm/callback',
    );
    assert.equal(body.enablePaymentMode[0].mode, 'UPI');
    assert.equal(body.websiteName, 'WEBSTAGING');
  }
  const result = initCall
    ? { resultInfo: { resultStatus: 'S' }, txnToken: 'mock' }
    : {
        resultInfo: {
          resultStatus:
            mode === 'pending'
              ? 'PENDING'
              : mode === 'fail'
                ? 'TXN_FAILURE'
                : 'TXN_SUCCESS',
        },
        orderId: mode === 'wrong' ? 'different' : order.order,
        txnAmount: '250.00',
        mid: order.mid,
        txnId: 'TEST1234',
        bankTxnId: '123456789012',
        paymentMode: 'UPI',
      };
  const signature = await sdk.generateSignature(
    mode === 'bad' ? 'other' : JSON.stringify(result),
    key,
  );
  return Response.json({ body: result, head: { signature } });
};
const handler = gateway(stub, env, provider);
const post = (body: object) =>
  handler(
    new Request('https://example.supabase.co/functions/v1/paytm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
const check = () => post({ op: 'check', order: order.order });
Deno.test(
  'Paytm checkout, status authentication, webhook and browser return',
  async () => {
    assert.equal(
      (await (await post({ op: 'start', token: crypto.randomUUID() })).json())
        .txnToken,
      'mock',
    );
    await check();
    mode = 'bad';
    assert.equal((await check()).status, 503);
    mode = 'wrong';
    assert.equal((await check()).status, 503);
    assert.equal(writes.length, 0);
    mode = 'success';
    const form = {
      ORDERID: order.order,
      MID: order.mid,
      STATUS: 'TXN_SUCCESS',
    };
    const cb = (path: string, signature: string) =>
      handler(
        new Request('https://example.supabase.co/functions/v1/paytm/' + path, {
          method: 'POST',
          body: new URLSearchParams({ ...form, CHECKSUMHASH: signature }),
        }),
      );
    assert.equal(
      (await cb('webhook', await sdk.generateSignature('invalid', key))).status,
      400,
    );
    assert.equal(writes.length, 0);
    const sig = await sdk.generateSignature(form, key);
    const back = await cb('callback', sig);
    assert.equal(back.status, 303);
    assert.equal(
      back.headers.get('location'),
      'https://booking.example/book/test#paytm=' + order.order,
    );
    assert.equal(writes[0].result, 'success');
    assert.equal(writes[0].amount, '250.00');
    assert.equal((await cb('webhook', sig)).status, 200);
    mode = 'fail';
    await check();
    assert.equal(writes.at(-1)?.result, 'failed');
  },
);
Deno.test('Interoperates with Node Paytm SDK 1.5.1 fixture', async () => {
  assert.equal(
    await sdk.verifySignature(
      '{"amount":"250.00"}',
      key,
      'ODYuhkRQ7nTf8r41NdsJcqR3r9d2RPa3HaDg/0d3BxIf/0qn2DINI/y9aZUVManvMpm4re8VXjm9PBYvCLgmXcngxPymHsGv3QaZvMPEfX4=',
    ),
    true,
  );
});
