import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
const s = await createServer({ server: { port: 5191 } });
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
  await p.addInitScript(() => localStorage.setItem('sb.setup.v1.owner1', 'done'));
  let invoiceRequests = 0;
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
    receipt_link_v9: 'fixture-link',
    read_receipt_v9: {...booking, brand:profile.business_name,car:car.name, payments:[],fixed_price:4500},
    portal_v51: {state:"approved",original:"approved",admin:false,pin:false,disabled:[],messages:[],minimum:0},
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
    if (tab === 'get_or_create_bill_for_booking' || tab === 'finalize_and_print_bill')
      invoiceRequests++;
    let data = tables[tab] ?? [];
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
  for (const [i, path] of [
    '/',
    '/bookings',
    '/calendar',
    '/accounts',
    '/settings',
    '/bookings/b1',
    '/bookings/new',
  ].entries()) {
    await p.goto('http://localhost:5191' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(310);
    console.log(
      path,
      (await p.innerText('body')).slice(0, 135).replaceAll('\n', ' '),
      await p.evaluate(() => document.querySelector('main')?.scrollWidth),
    );
    assert.ok((await p.innerText('body')).length > 10);
    assert.equal(new URL(p.url()).pathname, path);
  }
  p.setDefaultTimeout(4500);
  const next = async () => {
    await p.getByRole('button', { name: 'Next', exact: true }).click();
    await p.waitForTimeout(325);
  };
  await next();
  await p.locator('#s-journey-date').fill('2028-03-15');
  await next();
  await p.locator('#r-pickup').fill('Ayodhya');
  await p.locator('#r-drop').fill('Lucknow');
  await p.locator('#d-entered').fill('125');
  await next();
  await next();
  await next();
  console.log((await p.innerText('body')).slice(-280));
  await p
    .getByRole('button', { name: /Confirm Booking/i })
    .last()
    .click();
  await p.waitForTimeout(600);
  console.log((await p.innerText('body')).slice(-350));
  assert.ok((await p.innerText('body')).includes('BK-2028-0001'));
  assert.equal(input.bookingRow.start_at, '2028-03-15T00:00:00+05:30');
  assert.equal(input.bookingRow.estimated_km, 250);
  assert.equal(input.bookingRow.pickup, 'Ayodhya');
  assert.equal(invoiceRequests, 0, 'Confirmation must never request an invoice');
  const url=await p.locator('a[href*="/receipt/fixture-link"]').first().getAttribute('href',{timeout:5000})
  assert.equal(url,'http://localhost:5191/receipt/fixture-link')
  assert.ok(decodeURIComponent(await p.locator('a[href*="wa.me"]').first().getAttribute('href')).includes(url))
  const cache = await p.evaluate(async () => {
    const vault = await import('/src/lib/localVault.ts');
    await vault.storeLocal('test', { name: 'Fixture' });
    const a = await vault.readLocal('test');
    vault.setVaultOwner('another');
    const other = await vault.readLocal('test');
    vault.setVaultOwner('owner1');
    return [a, other];
  });
  assert.deepEqual(cache, [{ name: 'Fixture' }, null]);
  await p.goto(url,{waitUntil:'networkidle'})
  await p.getByText('Akhilesh Tour & Travels',{exact:true}).waitFor({timeout:5000})
  console.log('Booking, public receipt, WhatsApp and account isolation verified');
  assert.deepEqual(issues, []);
} finally {
  await b.close();
  await s.close();
}
