import assert from 'node:assert/strict';
import fs from 'node:fs';
export async function push(db, one) {
  await db.exec(
    'reset role; create role service_role; insert into auth.users values(auth.uid()) on conflict do nothing',
  );
  const migration = fs.readFileSync('supabase/migrations/006_background_push.sql', 'utf8');
  for (let i = 0; i < 2; i++) await db.exec(migration);
  await db.exec('set role authenticated');
  const sub = JSON.stringify({
    endpoint: 'https://fcm.googleapis.com/test',
    keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) },
  });
  const rpc = async (a) =>
    (await one("select device_push($1,$2::jsonb,array[15],'en') s", [a, sub])).s;
  assert.equal((await rpc('enable')).pending, true);
  assert.equal((await rpc('enable')).enabled, true);
  await assert.rejects(one('select * from push_devices'), /permission denied/);
  await assert.rejects(one("select claim_push(gen_random_uuid(),'abc',60)"), /permission denied/);
  await db.exec('reset role; set role service_role');
  const claim = "select claim_push((select id from push_devices),'abc',60) as ok";
  await db.exec('reset role');
  assert.equal((await one(claim)).ok, true);
  assert.equal((await one(claim)).ok, false);
  await db.exec(
    "create or replace function auth.uid() returns uuid language sql as $$select '12345678-0000-0000-0000-000000000001'::uuid$$; set role authenticated",
  );
  assert.equal((await rpc('status')).enabled, false);
  await assert.rejects(rpc('enable'), /Re-register/);
  await rpc('remove');
  await db.exec('reset role');
  assert.equal((await one('select count(*) n from push_devices')).n, 1);
  console.log('Push access, isolation, retry and deduplication passed');
}
