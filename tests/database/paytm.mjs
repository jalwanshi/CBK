export async function gatewayCases({
  db,
  one,
  assert,
  info,
  guest,
  hold,
  reject,
}) {
  await db.exec(
    "reset role; insert into sb51.pg_merchants values(auth.uid(),'Merchant000001','live',false); set role authenticated",
  );
  const desk = async (op, args = {}) =>
    (await one('select paytm_desk($1,$2) j', [op, args])).j;
  assert.equal((await desk('list')).enabled, false);
  await desk('toggle', { suffix: '0001', environment: 'live', enabled: true });
  await db.exec('set role anon');
  assert.equal((await guest('site', { slug: info.slug })).paytm, 'live');
  const rpc = async (op, args) =>
    (await one('select paytm_edge($1,$2) x', [op, args])).x;
  await reject(() => rpc('start', {}));
  const start = async (index, environment = 'live') => {
    const date = (i) =>
      new Date(Date.now() + 86400000 * (235 + index + i)).toISOString();
    const args = {
      ...info,
      phone: '971234567' + index,
      start: date(0),
      end: date(1),
      channel: 'paytm',
      environment,
    };
    const { token } = await hold(args);
    await reject(() => guest('submit', { token, utr: '987654321012' }));
    await reject(() => guest('release', { token }));
    await db.exec('set role service_role');
    const order = await rpc('start', { token });
    await reject(() => rpc('start', { token }));
    return {
      args,
      token,
      payload: {
        order: order.order,
        mid: order.mid,
        environment,
        mode: 'UPI',
        currency: 'INR',
        amount: '250.00',
        refunded: 'no',
        result: 'success',
        txn: 'T' + index,
        bank: '12345678901' + index,
      },
    };
  };
  await db.exec('savepoint before_paytm');
  const a = await start(1);
  await db.exec(
    'reset role;create or replace function auth.uid() returns uuid language sql as $$select null::uuid$$;set role service_role',
  );
  const res = await rpc('finish', a.payload);
  if (res.state !== 'paid') {
    await db.exec('reset role');
    console.log(await one('select note from sb51.pg_orders'));
  }
  assert.equal(res.state, 'paid');
  assert.equal((await rpc('finish', a.payload)).state, 'paid');
  await db.exec('set role anon');
  const status = await guest('status', { token: a.token });
  assert.equal(status.state, 'confirmed');
  assert.equal(status.gateway.state, 'paid');
  const receipt = (await one('select read_receipt_v9($1) x', [status.receipt]))
    .x;
  assert.equal(receipt.online.gateway, 'paytm');
  assert.equal(receipt.online.advance, 250);
  await db.exec('reset role');
  assert.equal(
    (
      await one(
        "select count(*)::int n from public.payments where reference='123456789011'",
      )
    ).n,
    1,
  );
  await db.exec('rollback to before_paytm');
  const b = await start(2);
  await db.exec(
    "reset role;update sb51.requests set until_at=now() where quote->>'gateway'='paytm';set role service_role",
  );
  assert.equal((await rpc('finish', b.payload)).state, 'review');
  await db.exec('set role authenticated');
  assert.equal(
    (await desk('refund', { order: b.payload.order, reference: 'RFD10001' }))
      .orders[0].state,
    'refunded',
  );
  const c = await start(3);
  assert.equal(
    (await rpc('finish', { ...c.payload, amount: '249.99' })).state,
    'review',
  );
  const d = await start(4);
  assert.equal(
    (await rpc('finish', { ...d.payload, txn: c.payload.txn })).state,
    'review',
  );
  const e = await start(5);
  assert.equal(
    (await rpc('finish', { ...e.payload, result: 'failed' })).state,
    'failed',
  );
  await db.exec(
    "reset role;update sb51.pg_merchants set environment='stage';set role anon",
  );
  const f = await start(6, 'stage');
  assert.equal((await rpc('finish', f.payload)).state, 'test');
  await db.exec('reset role');
  assert.equal(
    (
      await one(
        "select count(*)::int n from public.bookings where note like 'Paytm%'",
      )
    ).n,
    0,
  );
  await db.exec('rollback to before_paytm;set role anon');
  console.log('Gateway checks passed');
}
