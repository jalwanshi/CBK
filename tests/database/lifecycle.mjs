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
  const route_map = {
    points: [
      { label: 'B', lat: 26.7, lon: 82.1 },
      { label: 'C', lat: 26.9, lon: 81.1 },
    ],
    meters: 125000,
    seconds: 6600,
  };
  const input = {
    bookingRow: {
      ...old,
      booking_date: '2026-12-18',
      status: 'confirmed',
      pickup: 'B',
      pricing_snapshot: { route_map },
    },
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
  await db.exec(`reset role;
 create function auth.jwt() returns jsonb language sql as $$
 select jsonb_build_object('session_id','local-session','amr',jsonb_build_array(jsonb_build_object(
 'method','oauth','timestamp',extract(epoch from now()) - coalesce(nullif(current_setting('test.age',true),''),'0')::int))) $$;`);
  const sql = fs.readFileSync('supabase/migrations/005_owner_controls.sql', 'utf8');
  await db.exec(sql);
  await db.exec(sql);
  await db.exec('set role authenticated');
  const id = first.id;
  const run = (sql, ...args) => one(sql, [id, ...args]);
  const act = (name, data = {}) =>
    run('select trip_action_v4($1,$2,$3,$4)', name, JSON.stringify(data), crypto.randomUUID());
  const preview = async () => (await run('select booking_controls_v5($1) v')).v;
  const draft = () =>
    run(`select * from get_or_create_bill_for_booking($1,'{"amounts":{"total":2000}}',2000)`);
  const print = (bid) => one('select * from finalize_and_print_bill($1)', [bid]);
  step = 'reproduce v4 early print';
  const early = await draft();
  await print(early.id);
  await print(early.id);
  step = 'migration';
  const migration = fs.readFileSync('supabase/migrations/007_trip_lifecycle.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  await db.exec('set role authenticated');
  step = 'new v5 booking, no auto-invoice';
  const created = await save({
    ...input,
    bookingRow: { ...input.bookingRow, start_at: '2031-02-10', end_at: '2031-02-11' },
    idempotencyKey: 'new-007',
    initialPayments: [],
  });
  assert.equal(created.journey_status, 'not_started');
  assert.equal((await one('select count(*) n from bills where booking_id=$1', [created.id])).n, 0);
  assert.equal(
    (await one('select get_public_bill($1,$2) result', [early.id, early.public_token])).result,
    null,
  );
  step = 'legacy invoice correction';
  const prev = await preview();
  assert.equal(prev.bills[0].print_count, 2);
  const voidBill = (num) =>
    run(
      "select void_early_invoice_v7($1,$2,$3,'Premature print',$4)",
      early.id,
      num,
      prev.revision,
    );
  await assert.rejects(voidBill('wrong'), /number/);
  await db.exec("set test.age='900'");
  await assert.rejects(voidBill(early.bill_number), /Sign in/);
  await db.exec("set test.age='0'");
  await voidBill(early.bill_number);
  const after = await preview();
  assert.equal(after.bills[0].status, 'cancelled');
  assert.equal(after.bills[0].link_revoked, true);
  assert.equal(after.blocked, 'issued');
  assert.equal(after.payments.length, 1);
  step = 'lifecycle';
  await assert.rejects(draft(), /Complete journey/);
  await assert.rejects(act('settle', { final_approved_fare: 2000 }), /Start the journey/);
  await assert.rejects(run("select booking_controls_v5($1,'archive')"), /archiving/);
  await assert.rejects(act('start', { started_at: '2099-01-01' }), /actual start/);
  await act('start', { started_at: new Date(Date.now() - 60000).toISOString() });
  await assert.rejects(draft(), /Complete journey/);
  await assert.rejects(
    act('settle', { actual_return_at: '2000-01-01', final_approved_fare: 2000 }),
    /Start the journey/,
  );
  await act('settle', {
    final_approved_fare: 2000,
    actual_return_at: new Date().toISOString(),
    create_bill: true,
    bill_snapshot: { amounts: { total: 2000 } },
    bill_total: 2000,
  });
  const bill = await draft();
  assert.notEqual(bill.bill_number, early.bill_number);
  await assert.rejects(print(bill.id), /Issue invoice/);
  const issue = (amount) =>
    run(
      'select i.* from bookings b cross join lateral issue_invoice_v7($2,(select updated_at from bills where id=$2),$3,b.updated_at) i where b.id=$1',
      bill.id,
      amount,
    );
  await assert.rejects(issue(2050), /amount/);
  const issued = await issue(2000);
  assert.equal(issued.status, 'finalized');
  assert.equal(issued.print_count, 0);
  assert.equal(issued.first_printed_at, null);
  assert.ok(
    (await one('select get_public_bill($1,$2) result', [issued.id, issued.public_token])).result,
  );
  assert.equal((await print(bill.id)).print_count, 1);
  await assert.rejects(
    act('cancel', { retained_advance: 500, cancel_reason: 'test' }),
    /Closed trip/,
  );
  await run("select booking_controls_v5($1,'archive')");
  console.log('Lifecycle 007 passed');
} catch (e) {
  console.error(step, e.message, e.where);
  process.exitCode = 1;
}
await db.close();
