import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import fs from 'node:fs';
const db = new PGlite({ extensions: { btree_gist, pgcrypto } });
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
  step = 'control';
  await db.exec(`reset role;create role service_role; alter table auth.users add email text, add email_confirmed_at timestamptz,add created_at timestamptz default now(),add last_sign_in_at timestamptz;
update auth.users set email='ankitnishad703@gmail.com',email_confirmed_at=now();
create table auth.identities as select id user_id,'google' provider,jsonb_build_object('email',email,'email_verified',true) identity_data from auth.users;
create or replace function auth.uid() returns uuid language sql as $$select coalesce(current_setting('test.uid',true),'12345678-0000-0000-0000-000000000001')::uuid$$;`);
  for (const n of [
    '006_background_push',
    '008_owner_reset',
    '009_booking_receipt',
    '010_control',
    '011_admin_directory','012_admin_activity','013_connect','014_map_checkout','015_paytm',
  ]) {
    step = n;
    await db.exec(fs.readFileSync('supabase/migrations/' + n + '.sql', 'utf8'));
  }
  await db.exec('set role authenticated');
  const portal = async (op, args = {}) => (await one('select portal_v51($1,$2) x', [op, args])).x;
  assert.equal((await portal('me')).admin, true);
  assert.equal((await portal('dashboard')).people.length, 1);
  if(process.env.CONNECT_TEST) await (await import('./connect.mjs')).testConnect(db,one,assert);
  assert.equal(await portal('change_pin', { value: '3579' }), true);
  assert.equal((await portal('pin', { value: '0000' })).locked, false);
  assert.equal(await portal('pin', { value: '3579' }), true);
  const link = (await run('select receipt_link_v9($1) t')).t;
  await db.exec('set role anon');
  assert.ok((await one('select read_receipt_v9($1) r', [link])).r.car);
  await assert.rejects(portal('dashboard'));
  await db.exec('set role authenticated');
  step = 'purge';
  await run(
    "insert into expenses(vehicle_id,booking_id,type,amount) select vehicle_id,id,'diesel',200 from bookings where id=$1 returning id",
  );
  await db.exec("set test.age='500'");
  await assert.rejects(run("select owner_cleanup_v8('prepare_trip',$1) t"), /RELOGIN/);
  await db.exec("set test.age='0'");
  const target = (await run("select owner_cleanup_v8('prepare_trip',$1) t")).t;
  console.log(target.counts);
  const purge = (phrase) =>
    run("select owner_cleanup_v8('trip',$1,$2,$3,true) t", target.ticket, phrase);
  await assert.rejects(purge(target.phrase), /INVALID/);
  await db.exec(
    "reset role;update reset_control_v8 set prepared=now()-interval '30 seconds';set role authenticated",
  );
  await assert.rejects(purge('bad'), /INVALID/);
  assert.equal((await purge(target.phrase)).t.done, true);
  await assert.rejects(purge(target.phrase));
  assert.equal((await run('select count(*) n from bookings where id=$1')).n, 0);
  assert.equal((await one('select read_receipt_v9($1) r', [link])).r, null);
  step = 'new user';
  const uid = '12345678-0000-0000-0000-000000000002';
  await db.exec(
    "reset role;insert into auth.users(id) values('" +
      uid +
      "'); set test.uid='" +
      uid +
      "'; set role authenticated",
  );
  assert.equal((await portal('me')).state, 'new');
  await assert.rejects(portal('dashboard'), /Admin only/);
  await assert.rejects(db.exec("insert into vehicles(name,reg_number) values('Hi','XX')"));
  await db.exec(
    "insert into profiles(id) values(auth.uid());reset role;insert into storage.objects values('proof51',public.proof_path_v51());set role authenticated",
  );
  assert.equal(await portal('apply', { value: 'Ertiga', kind: 'Owner' }), true);
  await db.exec("set test.uid='12345678-0000-0000-0000-000000000001'");
  await portal('status', { id: uid, value: 'approved' });
  await db.exec(
    "set test.uid='" + uid + "';insert into vehicles(name,reg_number) values('Hi','XX')",
  );
  step = 'restrictions';
  const main = '12345678-0000-0000-0000-000000000001';
  const as = (id) => db.exec("set test.uid='" + id + "'");
  await as(main);
  await portal('features', { id: uid, disabled: ['vehicles'] });
  await as(uid);
  await assert.rejects(
    db.exec("insert into vehicles(name,reg_number) values('Hi','XYZ')"),
    /Restricted/,
  );
  await as(main);
  await portal('status', { id: uid, value: 'suspended', reason: 'check' });
  await as(uid);
  assert.equal((await portal('me')).state, 'suspended');
  assert.equal((await one('select count(*) n from vehicles')).n, 0);
  await as(main);
  await portal('status', { id: uid, value: 'approved' });
  await portal('notice', { value: 'Announcement' });
  await assert.rejects(db.exec('select public.notice_jobs_v51()'));
  await db.exec('set role service_role');
  assert.ok((await one('select public.notice_jobs_v51() n')).n.length >= 2);
  await db.exec('set role authenticated');
  await portal('settings', { value: 'Manual', maintenance: true, minimum: 0, disabled: [] });
  await as(uid);
  assert.equal((await portal('me')).state, 'maintenance');
  await as(main);
  await portal('settings', { value: 'Manual', maintenance: false, minimum: 0, disabled: [] });
  await portal('limits', { id: uid, cars: 1, trips: 0 });
  await portal('features', { id: uid, disabled: [] });
  await as(uid);
  await assert.rejects(
    db.exec("insert into vehicles(name,reg_number) values('Another','TEST2')"),
    /limit/,
  );
  await as(main);
  step = 'pin limit';
  for (let i = 0; i < 5; i++) await portal('pin', { value: '0000' });
  assert.equal((await portal('pin', { value: '3579' })).locked, true);
  step = 'reset';
  const reset = (await one("select owner_cleanup_v8('prepare_reset') t")).t;
  await db.exec(
    "reset role;update reset_control_v8 set prepared=now()-interval '30 seconds';set role authenticated",
  );
  assert.equal(
    (await one("select owner_cleanup_v8('reset',null,$1,$2,true) t", [reset.ticket, reset.phrase]))
      .t.done,
    true,
  );
  assert.equal((await one('select count(*) n from vehicles')).n, 0);
  await as(uid);
  assert.equal((await one('select count(*) n from vehicles')).n, 1);
  console.log('V5.1 checks passed');
} catch (e) {
  console.error(step, e.message, e.where, e.position, e.detail);
  process.exitCode = 1;
}
await db.close();
