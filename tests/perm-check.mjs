import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
process.env.VITE_VAPID_PUBLIC_KEY='BAAA'
const s = await createServer({ cacheDir:'node_modules/.perms',  server: { port: 5265 } });
await s.listen();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const issues = [];
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 145));
  });
  const user = { id: 'owner1', email: 'test@example.com', app_metadata: {}, user_metadata: {} };
  await p.addInitScript(
    (user) =>
      localStorage.setItem(
        'sb-example-auth-token',
        JSON.stringify({
          access_token: 'sample',
          refresh_token: 'sample',
          expires_at: Date.now() / 1000 + 5400,
          user,
          token_type: 'bearer',
        }),
      ),
    user,
  );
  const car = {
    name: 'Ertiga',
    reg_number: 'UP 45 AA 9999',
    id: 'v1',
    color: '#ffb500',
    active: true,
    per_km_rate: 12,
    base_price: 1500,
    seats: 7,
    fuel_type: 'diesel',
  };
  const customer = { name: 'Rohan Singh', phone: '9000000000', address: 'Lucknow', id: 'c1' };
  const profile = {
    id: user.id,
    business_name: 'Akhilesh Tour & Travels',
    full_name: 'Owner',
    phone: customer.phone,
    allow_multi_vehicle: true,
  };
  const booking = {
    id: 'b1',
    customer_id: customer.id,
    customer,
    vehicle_id: car.id,
    vehicle: car,
    booking_vehicles: [],
    booking_number: 'BK-2026-0001',
    booking_status: 'confirmed',
    journey_status: 'not_started',
    start_at: '2027-01-12T00:00:00+05:30',
    end_at: '2027-01-13T00:00:00+05:30',
    created_at: new Date().toISOString(),
    booking_date: '2026-12-17',
    pickup: 'Ayodhya',
    drop_place: 'Lucknow',
    trip_type: 'one_way',
    status: 'confirmed',
    fare_type: 'fixed',
    fixed_price: 3000,
    estimated_km: 140,
    payments: [
      {
        id: 'p1',
        amount: 500,
        mode: 'cash',
        paid_on: '2026-12-17',
        allocation: 'fare',
        category: 'adjustable_advance',
      },
    ],
  };
  let input;
  const tables = {
    profiles: [profile],
    bookings: [booking],
    vehicles: [car, { ...car, id: 'v2', name: 'Swift', reg_number: 'UP 32 BB 9999' }],
    customers: [customer],
    app_schema_version: 4,
    export_owner_v4: {
      profiles: [profile],
      vehicles: [car],
      customers: [customer],
      bookings: [booking],
      expenses: [],
      bills: [],
      bill_sequences: [],
      receipt_sequences: [],
      invoice_adjustments: [],
      audit_logs: [],
      payments: [],
      booking_vehicles: [],
      routes: [],
    },
    user,
    save_trip_v4: { booking, customer },
  };
  await p.route('https://**/*', (r) => {
    const url = new URL(r.request().url());
    const tab = url.pathname.split('/').pop();
    let data = tables[tab] ?? []; if(tab==='device_push'){const action=r.request().postDataJSON().p_action;calls.push(action);data={enabled:action!=='remove',pending:true}}
    if (r.request().headers().accept?.includes('object') && Array.isArray(data))
      data = data[0] ?? null;
    if (tab === 'save_trip_v4') {
      input = r.request().postDataJSON().p_input;
      data = {
        booking: { ...booking, ...input.bookingRow, id: 'booked', booking_number: 'BK-2028-0001' },
        customer,
      };
    }
    return r.fulfill({ json: data, headers: { 'access-control-allow-origin': '*' } });
  });
  const calls=[]
  p.setDefaultTimeout(7500)
  await p.addInitScript(()=>{
    let grant=localStorage.getItem('browser')||'default'
    window.log=[]
    Object.defineProperty(window,'Notification',{value:{get permission(){return grant},requestPermission:async()=>{window.log.push('popup');return grant=localStorage.getItem('decision')||'granted'}}})
    Object.defineProperty(window,'PushManager',{value:{}})
    let sub=null
    Object.defineProperty(navigator.serviceWorker,'getRegistration',{value:async()=>({active:true,pushManager:{getSubscription:async()=>sub,subscribe:async()=>{window.log.push('subscribe');return sub={toJSON:()=>({endpoint:'https://example.invalid/test'}),unsubscribe:async()=>{sub=null}}}}})})
    Object.defineProperty(navigator.permissions,'query',{value:async()=>({state:'prompt'})})
    Object.defineProperty(navigator.geolocation,'getCurrentPosition',{value:(ok,no)=>{window.log.push('gps');localStorage.getItem('decision')==='denied'?no({code:1}):ok({coords:{}})}})
  })
  const page='http://localhost:5265/'
  const setup=p.getByTestId('device-permissions')
  const bell=p.locator('[data-permission=bell] button')
  const gps=p.locator('[data-permission=mapPin] button')
  const skip=p.getByRole('button',{name:'Skip',exact:true})
  await p.goto(page)
  await setup.waitFor()
  for(const [width,height] of [[320,568],[375,667],[414,896],[1024,900]]){
   await p.setViewportSize({width,height})
   await p.waitForTimeout(280)
   assert.ok(await setup.evaluate(x=>x.clientWidth>=x.scrollWidth))
   if(width===375)await p.screenshot({path:'../perm.png'})
  }
  assert.deepEqual(await p.evaluate(()=>window.log),[])
  await skip.click()
  await p.locator('.week-strip').waitFor()
  await p.reload()
  await p.locator('.week-strip').waitFor()
  assert.equal(await setup.count(),0)
  assert.deepEqual(await p.evaluate(()=>window.log),[])
  console.log('No automatic system prompts, skip, reload and layout passed')
  await p.evaluate(()=>{localStorage.removeItem('sb.setup.v1.owner1');localStorage.setItem('decision','denied')})
  await p.reload()
  await bell.click()
  await gps.click()
  assert.equal(await p.getByText('Blocked in device settings').count(),2)
  await skip.click()
  await p.locator('.week-strip').waitFor()
  console.log('Both declined and home accessible')
  await p.evaluate(()=>{localStorage.removeItem('sb.setup.v1.owner1');localStorage.removeItem('decision')})
  await p.reload()
  await gps.click()
  await bell.click()
  await p.getByText(/Test queued/).waitFor()
  assert.deepEqual(await p.evaluate(()=>window.log),['gps','popup','subscribe'])
  assert.ok(calls.includes('enable'))
  await p.getByRole('button',{name:'Continue',exact:true}).click()
  await p.locator('.week-strip').waitFor()
  await p.evaluate(async()=>{const mod=await import('/src/lib/webPush.ts');await mod.stopPush();await mod.syncPush('en')})
  assert.equal(calls.filter(x=>x==='enable').length,2)
  await p.evaluate(async()=>{const mod=await import('/src/lib/webPush.ts');await mod.managePush('remove','en');await mod.syncPush('hi')})
  assert.equal(calls.filter(x=>x==='enable').length,2)
  assert.deepEqual(issues,[])
  console.log('Consent, push registration, logout, restore, explicit disable passed',calls)
}finally{await b.close();await s.close()}
