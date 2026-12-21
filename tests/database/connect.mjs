export async function testConnect(db, one, assert) {
  await db.exec(
    "begin; update profiles set business_name='Travel',phone='9999999999',upi_id='demo@bank';insert into vehicles(name,reg_number,base_price,per_km_rate) values('Online','TEST99',2000,10)",
  );
  const car = (await one("select id from vehicles where name='Online'")).id;
  const api =
    (who) =>
    async (op, args = {}) =>
      (await one('select connect_' + who + '($1,$2) x', [op, args])).x;
  const owner = api('owner'),
    guest = api('guest');
  const route = { from: 'Ayodhya', to: 'Lucknow', km: 150 },
    terms = 'Call before cancelling';
  const { site } = await owner('save', { routes: [route], terms, cars: [car] });
  const info = {
    slug: site.slug,
    brand: 'Travel',
    terms,
    route,
    start: '2030-01-01T00:00Z',
    end: '2030-01-02T00:00Z',
    type: 'round_trip',
    total: 5000,
    car,
    pickup: 'Station',
    destination: 'Airport',
    name: 'Example',
    phone: '9000000000',
    agree: true,
  };
  info.start = new Date(Date.now() + 86400000 * 220).toISOString();
  info.end = new Date(Date.now() + 86400000 * 221).toISOString();
  const reject = async (fn) => {
    await db.exec('savepoint bad');
    await assert.rejects(fn());
    await db.exec('rollback to bad');
  };
  await db.exec('set role anon');
  await reject(() => owner('list'));
  assert.equal((await guest('cars', info))[0].available, true);
  await reject(() => guest('hold', { ...info, total: 1 }));
  await reject(() => guest('hold', info));
  await reject(() => one('select connect_map_hold($1)', [info]));
  const cal = await guest('calendar', {
    slug: site.slug,
    month: info.start.slice(0, 7) + '-01',
    days: 0,
    pickup: '09:00',
    drop: '18:00',
  });
  assert.ok(cal.length >= 28 && cal.some((d) => d.count === 1));
  const hold = async (args) => {
    await db.exec('set role service_role');
    const result = (
      await one('select connect_map_hold($1) x', [
        {
          ...args,
          meters: 150000,
          seconds: 7900,
          previewKm: 150,
          points: [
            { lat: 26.8, lon: 82, label: 'A' },
            { lat: 26.8, lon: 81, label: 'B' },
          ],
        },
      ])
    ).x;
    await db.exec('set role anon');
    return result;
  };
  await reject(() => hold({ ...info, total: 1 }));
  await (await import('./paytm.mjs')).gatewayCases({db,one,assert,info,guest,hold,reject});
  const { token } = await hold(info);
  await db.exec('set role authenticated');
  assert.equal((await owner('list')).requests.length, 0);
  await db.exec('set role anon');
  assert.equal((await guest('cars', info))[0].available, false);
  const status = await guest('status', { token });
  assert.equal(status.quote.advance, 250);
  assert.equal(status.quote.due, 4750);
  await reject(() => guest('submit', { token, utr: '111111111111' }));
  const utr = '123456789012';
  await guest('submit', { token, utr });
  await db.exec('set role authenticated');
  await reject(() => owner('confirm', { token, utr }));
  const pending = (await owner('list')).requests[0];
  await reject(() =>
    owner('confirm', {
      token: pending.token,
      utr,
      credit: false,
      matched: true,
    }),
  );
  assert.notEqual(pending.token, token);
  assert.ok(
    !pending.phone &&
      !pending.rider &&
      !pending.pickup &&
      !pending.quote.route_map,
  );
  await reject(() => guest('status', { token: pending.token }));
  const result = await owner('confirm', {
    token: pending.token,
    utr,
    credit: true,
    matched: true,
  });
  const req = result.requests[0];
  assert.equal(req.state, 'confirmed');
  assert.equal(req.phone, info.phone);
  assert.equal(req.rider, info.name);
  assert.equal(
    Number(
      (await one("select amount from payments where reference='123456789012'"))
        .amount,
    ),
    250,
  );
  assert.equal(
    (await one('select read_receipt_v9($1) r', [req.receipt])).r.online.advance,
    250,
  );
  await reject(() =>
    owner('confirm', {
      token: pending.token,
      utr,
      credit: true,
      matched: true,
    }),
  );
  assert.equal((await guest('cars', info))[0].available, false);
  const other = await hold({
    ...info,
    start: info.end,
    end: new Date(Date.parse(info.end) + 86400000).toISOString(),
    type: 'one_way',
    total: 3500,
  });
  assert.equal((await guest('status', other)).quote.advance, 175);
  await reject(() => guest('submit', { ...other, utr }));
  assert.equal((await guest('status', { token })).invoice, null);
  await db.exec('set role authenticated');
  const id = req.booking;
  await reject(() =>
    one("select * from get_or_create_bill_for_booking($1,'{}',5000)", [id]),
  );
  const act = (action, details) =>
    one('select trip_action_v4($1,$2,$3,$4)', [
      id,
      action,
      JSON.stringify(details),
      crypto.randomUUID(),
    ]);
  await act('start', {
    started_at: new Date(Date.now() - 60000).toISOString(),
  });
  await act('settle', {
    final_approved_fare: 5000,
    actual_return_at: (await one('select now() ts')).ts.toISOString(),
    create_bill: true,
    bill_snapshot: { amounts: { total: 5000 } },
    bill_total: 5000,
  });
  const issued = await one(
    'select i.* from bookings b join bills x on x.booking_id=b.id cross join lateral issue_invoice_v7(x.id,x.updated_at,5000,b.updated_at) i where b.id=$1',
    [id],
  );
  assert.equal((await guest('status', { token })).invoice.id, issued.id);
  const resultBill = (
    await one('select get_public_bill($1,$2) b', [
      issued.id,
      issued.public_token,
    ])
  ).b;
  assert.equal(resultBill.payments.length, 1);
  assert.equal(resultBill.payments[0].reference, 'UTR ••••9012');
  assert.equal(
    resultBill.bill.total_amount - resultBill.payments[0].amount,
    4750,
  );
  await db.exec('rollback');
  console.log('Connect checks passed');
}
