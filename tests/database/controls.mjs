// Run against the isolated database initialized by upgrade.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
export async function controls(db, one, first, old, ids) {
  await db.exec(`reset role;
 create function auth.jwt() returns jsonb language sql as $$
 select jsonb_build_object('session_id','local-session','amr',jsonb_build_array(jsonb_build_object(
 'method','oauth','timestamp',extract(epoch from now()) - coalesce(nullif(current_setting('test.age',true),''),'0')::int))) $$;`);
  const sql = fs.readFileSync('supabase/migrations/005_owner_controls.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  await db.exec('set role authenticated');
  const exec = async (id, action = 'preview', rev = null, why = null, token = null, ref = null) =>
    (
      await one('select booking_controls_v5($1,$2,$3,$4,$5,$6) r', [
        id,
        action,
        rev,
        why,
        token,
        ref,
      ])
    ).r;
  await assert.rejects(exec('00000000-0000-0000-0000-000000000000'), /unavailable/);
  await assert.rejects(one('delete from bookings where id=$1', [old.id]), /permission/);
  const test = await one(
    `insert into bookings(vehicle_id,customer_id,start_at,end_at,pickup,fare_type,fixed_price,booking_number)
 values($1,$2,'2029-01-01','2029-01-02','Test','fixed',4500,'TEST-101') returning *`,
    [ids[0], old.customer_id],
  );
  await one(
    `select record_payment_transaction($1,'{"amount":500,"category":"adjustable_advance","idempotency_key":"test-owner-500"}')`,
    [test.id],
  );
  await one(
    "insert into expenses(booking_id,vehicle_id,type,amount,recoverable_from_customer) values($1,$2,'other',300,true)",
    [test.id, ids[0]],
  );
  await one(`select get_or_create_bill_for_booking($1,'{"owner":{}}',4500)`, [test.id]);
  const totals = async () =>
    await one(
      'select (select sum(amount) from payments) paid, (select sum(amount) from expenses) costs',
    );
  const previous = await totals();
  const archived = await exec(test.id, 'archive');
  assert.equal(archived.result, 'archive');
  let v = await exec(test.id);
  assert.ok(v.booking.archived_at);
  assert.equal(v.booking.status, 'confirmed');
  assert.equal(v.payments.length, 1);
  assert.equal(v.expenses.length, 1);
  assert.equal(v.bills.length, 1);
  assert.equal(v.blocked, null);
  assert.ok(v.fresh);
  assert.deepEqual(await totals(), previous);
  const competing = () =>
    one(
      "insert into bookings(vehicle_id,customer_id,start_at,end_at,pickup,fare_type,fixed_price) values($1,$2,'2029-01-01','2029-01-02','Example','fixed',4500) returning id",
      [ids[0], old.customer_id],
    );
  await assert.rejects(competing(), { code: '23P01' });
  await exec(test.id, 'restore');
  await assert.rejects(exec(test.id, 'prepare', v.revision, 'test'), /changed/);
  await db.exec("set test.age='700'");
  v = await exec(test.id);
  assert.ok(!v.booking.archived_at);
  assert.equal(v.fresh, false);
  await assert.rejects(exec(test.id, 'prepare', v.revision, 'test'), /Reauthenticate/);
  await db.exec("set test.age='0'");
  await assert.rejects(exec(test.id, 'delete', v.revision, null, null, v.reference), /expired/);
  const prep = async (p) => (await exec(test.id, 'prepare', p.revision, 'test')).token;
  let tok = await prep(v);
  await assert.rejects(exec(test.id, 'delete', v.revision, null, tok, 'WRONG'), /Wrong booking/);
  await one("insert into expenses(booking_id,vehicle_id,type,amount) values($1,$2,'other',20)", [
    test.id,
    ids[0],
  ]);
  await assert.rejects(exec(test.id, 'delete', v.revision, null, tok, v.reference), /changed/);
  v = await exec(test.id);
  tok = await prep(v);
  const withTrip = await totals();
  await db.exec(`reset role;create function fail_removal() returns trigger language plpgsql as $$ begin raise exception 'test failure';end $$;
  create trigger artificial_failure before delete on bookings for each row execute function fail_removal();set role authenticated;`);
  await assert.rejects(exec(test.id, 'delete', v.revision, null, tok, v.reference), /test failure/);
  assert.equal((await exec(test.id)).revision, v.revision);
  assert.deepEqual(await totals(), withTrip);
  await db.exec(
    'reset role;drop trigger artificial_failure on bookings;drop function fail_removal();set role authenticated;',
  );
  const prior = (await one('select export_owner_v4() s')).s;
  assert.equal(
    (await exec(test.id, 'delete', v.revision, null, tok, v.reference)).result,
    'delete',
  );
  await assert.rejects(exec(test.id, 'delete', v.revision, null, tok, v.reference), /unavailable/);
  for (const table of ['bookings', 'payments', 'expenses', 'booking_vehicles', 'bills']) {
    assert.equal(
      (
        await one(
          'select count(*) n from ' +
            table +
            ' where ' +
            (table === 'bookings' ? 'id' : 'booking_id') +
            '=$1',
          [test.id],
        )
      ).n,
      0,
    );
  }
  await assert.rejects(
    one('select restore_owner_v4($1)', [JSON.stringify(prior)]),
    /permanently deleted/,
  );
  assert.equal(
    (
      await one(
        "select count(*) n from audit_logs where entity_id=$1 and action='permanent_delete'",
        [test.id],
      )
    ).n,
    1,
  );
  const after = await totals();
  assert.equal(Number(withTrip.paid) - Number(after.paid), 500);
  assert.equal(Number(withTrip.costs) - Number(after.costs), 320);
  const second = await competing();
  await one(
    `select record_payment_transaction($1,'{"amount":500,"category":"adjustable_advance","idempotency_key":"retained-500"}')`,
    [second.id],
  );
  await one(
    `select cancel_booking_with_settlement($1,'{"retained_advance":200,"refund_amount":300,"refund_status":"due","cancel_reason":"Test"}')`,
    [second.id],
  );
  const cancellation = await exec(second.id);
  assert.equal(cancellation.blocked, 'pending');
  assert.equal(cancellation.booking.status, 'cancelled');
  assert.equal(Number(cancellation.booking.retained_advance), 200);
  assert.equal(cancellation.payments.length, 1);
  await competing();
  const bill = await one('select * from bills where booking_id=$1', [first.id]);
  await one("update bills set status='finalized',finalized_at=now() where id=$1", [bill.id]);
  v = await exec(first.id);
  assert.equal(v.blocked, 'issued');
  await assert.rejects(exec(first.id, 'prepare', v.revision, 'mistake'), /Protected/);
  await one(
    "insert into invoice_adjustments(booking_id,invoice_id,adjustment_type,amount,reason) values($1,$2,'credit_note',100,'Test')",
    [first.id, bill.id],
  );
  await one("update bills set status='cancelled' where id=$1", [bill.id]);
  await assert.rejects(one('delete from bills where id=$1', [bill.id]), /protected/);
  await exec(first.id, 'archive');
  await exec(first.id, 'restore');
  v = await exec(first.id);
  assert.equal(v.adjustments.length, 1);
  assert.equal(v.blocked, 'issued');
  await db.exec(
    "reset role; create or replace function auth.uid() returns uuid language sql as $$select '12345678-0000-0000-0000-000000000002'::uuid$$; set role authenticated;",
  );
  for (const op of ['preview', 'archive', 'restore', 'prepare', 'delete'])
    await assert.rejects(exec(first.id, op), /unavailable/);
  console.log(
    'Archive, verification, financial cleanup, stale previews, backup replay, invoices and tenant isolation passed',
  );
}
