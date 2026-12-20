import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import fs from 'node:fs';
const db = new PGlite({ extensions: { btree_gist } });
const q = async (sql) => console.log((await db.query(sql)).rows);
let step = 'stubs';
try {
  await db.exec(`create schema auth; create role authenticated; create role anon;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select '12345678-0000-0000-0000-000000000001'::uuid $$;
insert into auth.users values(auth.uid()); grant usage on schema auth to authenticated;
create schema storage; create table storage.buckets(id text primary key,name text, public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;`);
  for (let f of [
    'schema',
    'migrations/002_v2',
    'migrations/003_booking_module_v3',
    'migrations/004_reliability',
  ]) {
    step = f;
    await db.exec(fs.readFileSync('supabase/' + f + '.sql', 'utf8'));
    console.log(f, 'ok');
    if (f.endsWith('v2')) {
      step = 'legacy data';
      await db.exec(`insert into profiles(id) values(auth.uid()); insert into vehicles(name,reg_number) values('CAR','TEST01'),('CAR2','TEST02'); insert into customers(name) values ('Example');
insert into bookings(vehicle_id,customer_id,start_at,end_at,pickup,fare_type,fixed_price,created_at) select v.id,c.id,'2027-02-12','2027-02-14','A','fixed',3000,'2026-06-01' from vehicles v,customers c where v.name='CAR';`);
    }
  }
  step = 'read-only diagnostics';
  await db.exec(fs.readFileSync('supabase/check_before_upgrade.sql', 'utf8'));
  step = 'counter';
  await db.exec('set role authenticated');
  await q(
    "select created_at, booking_date,booking_number,allocate_booking_number('2026-12-17') as new_number from bookings",
  );
  step = 'payment';
  await q(
    `select amount, receipt_number from record_payment_transaction((select id from bookings),'{"amount":500,"category":"adjustable_advance","idempotency_key":"ab"}')`,
  );
  step = 'bill';
  await q(
    `select bill_number,status from get_or_create_bill_for_booking((select id from bookings),'{"owner":{"bank_details":"test"}}',3000)`,
  );
  step = 'cancellation';
  await q(
    `select cancel_booking_with_settlement((select id from bookings),'{"refund_amount":500,"refund_status":"refunded","refund_method":"cash","cancel_reason":"Test"}') is not null as ok`,
  );
  await q(
    `select status,refund_amount,(select sum(amount) from payments where category='refund') as ledger_refund from bookings`,
  );
  await q(
    `select get_public_bill(id,public_token)->'bill'->'snapshot' as publicsnapshot from bills`,
  );
  const { default: assert } = await import('node:assert/strict');
  const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  const old = await one('select * from bookings');
  assert.equal(old.refund_amount, '500.00');
  assert.equal(old.booking_date.toISOString().slice(0, 10), '2026-06-01');
  assert.equal(
    (
      await one(
        "select get_public_bill(id,public_token)#>>'{bill,snapshot,owner,bank_details}' as secret from bills",
      )
    ).secret,
    null,
  );
  const ids = (await db.query('select id from vehicles order by name')).rows.map((x) => x.id);
  const route_map={points:[{label:'B',lat:26.7,lon:82.1},{label:'C',lat:26.9,lon:81.1}],meters:125000,seconds:6600};
  const input = {
    bookingRow: { ...old, booking_date: '2026-12-18', status: 'confirmed', pickup: 'B', pricing_snapshot:{route_map} },
    vehicleIds: ids,
    idempotencyKey: 'key-1',
    initialPayments: [
      {
        amount: 500,
        category: 'adjustable_advance',
        allocation: 'fare',
        mode: 'cash',
        paidOn: '2026-12-17',
      },
    ],
  };
  const save = async (input) =>
    (await one('select save_trip_v4($1) as result', [JSON.stringify(input)])).result.booking;
  step = 'atomic save';
  const first = await save(input);
  assert.deepEqual(first.pricing_snapshot.route_map, route_map);
  assert.notEqual(first.booking_number, old.booking_number);
  assert.equal((await save(input)).id, first.id);
  assert.equal((await one('select count(*) n from payments where booking_id=$1', [first.id])).n, 1);
  step = 'conflicts';
  await assert.rejects(
    save({
      ...input,
      bookingRow: { ...input.bookingRow, vehicle_id: ids[1] },
      vehicleIds: [ids[1]],
      idempotencyKey: 'key-2',
    }),
    { code: '23P01' },
  );
  await assert.rejects(
    db.exec(
      "insert into bookings(vehicle_id,customer_id,start_at,end_at,pickup,fare_type) select v.id,c.id,'2027-02-12','2027-02-14','C','fixed' from vehicles v,customers c where v.name='CAR2'",
    ),
    { code: '23P01' },
  );
  step = 'reschedule';
  const edit = {
    ...input,
    editId: first.id,
    initialPayments: [],
    bookingRow: { ...first, start_at: '2027-04-10', end_at: '2027-04-12' },
  };
  await save(edit);
  assert.equal(
    (
      await one(
        "select count(*) n from booking_vehicles where booking_id=$1 and assigned_start_at='2027-04-10'",
        [first.id],
      )
    ).n,
    2,
  );
  await save({ ...edit, vehicleIds: [ids[0]] });
  assert.equal(
    (await one('select count(*) n from booking_vehicles where booking_id=$1', [first.id])).n,
    1,
  );
  step = 'payment rollback';
  await assert.rejects(
    save({
      ...input,
      idempotencyKey: 'new',
      customerLookupData: { newCustomer: { name: 'rollback' } },
      initialPayments: [{ amount: 200, category: 'adjustable_advance', mode: 'bad' }],
    }),
    { code: '23514' },
  );
  assert.equal((await one('select count(*) n from customers')).n, 1);
  assert.equal((await one('select count(*) n from bookings')).n, 2);
  const orig = await one('select * from payments where booking_id=$1', [first.id]);
  const reverse = (k) =>
    one('select record_payment_transaction($1,$2)', [
      first.id,
      JSON.stringify({
        category: 'reversal',
        amount: -500,
        allocation: 'fare',
        original_transaction_id: orig.id,
        idempotency_key: k,
      }),
    ]);
  await reverse('r1');
  await assert.rejects(reverse('r2'), /already reversed/);
  step = 'actions';
  const act = (action, data, key) =>
    one('select trip_action_v4($1,$2,$3,$4)', [first.id, action, JSON.stringify(data), key]);
  await act(
    'reschedule',
    { start_at: '2027-05-01', end_at: '2027-05-02', return_time_known: true },
    'move',
  );
  await act('start', { started_at: '2027-05-01T12:00:00+05:30', start_odo: 120 }, 'start');
  await act('start', { started_at: '2027-05-01T12:00:00+05:30', start_odo: 120 }, 'start');
  for (let i = 0; i < 2; i++)
    await one(
      "insert into expenses(vehicle_id,booking_id,type,amount,submission_key,recoverable_from_customer) values($1,$2,'other',200,'e1',true) on conflict(owner_id,submission_key) do nothing",
      [ids[0], first.id],
    );
  assert.equal(
    (await one('select other_charge from bookings where id=$1', [first.id])).other_charge,
    '200.00',
  );
  await act(
    'settle',
    {
      final_approved_fare: 3000,
      new_payments: [{ category: 'completion', amount: 3200, idempotency_key: 's1' }],
      create_bill: true,
      bill_total: 3200,
      bill_snapshot: { amounts: { total: 3200 }, trip: {} },
    },
    'close',
  );
  assert.equal(
    (await one('select status from bookings where id=$1', [first.id])).status,
    'completed',
  );
  const invoice = await one('select * from bills where booking_id=$1', [first.id]);
  await one('select manage_bill_link_v4($1,true)', [invoice.id]);
  assert.equal(
    (await one('select get_public_bill($1,$2) s', [invoice.id, invoice.public_token])).s,
    null,
  );
  await assert.rejects(one('delete from bookings where id=$1', [first.id]), /financial records/);
  step = 'backup';
  const snap = (await one('select export_owner_v4() s')).s;
  assert.equal(snap.bookings.length, 2);
  await one('select restore_owner_v4($1)', [JSON.stringify(snap)]);
  assert.equal((await one('select count(*) n from bookings')).n, 2);
  step='owner controls'; await (await import('./controls.mjs')).controls(db,one,first,old,ids);
  step='background push'; await (await import('./push.mjs')).push(db,one);
  console.log('Database checks passed');
} catch (e) {
  console.error(step, e.message, e.detail, e.where, e.position, e.hint);
  process.exitCode = 1;
}
await db.close();
