import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
process.env.VITE_GEOAPIFY_API_KEY = '';
const s = await createServer({ cacheDir: 'node_modules/.vite-map-check', server: { port: 5195 } });
await s.listen();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const issues = [];
try {
  const p = await b.newPage({ viewport: { width: 375, height: 667 } });
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 145));
  });
  await p.addInitScript(() => localStorage.setItem('sb.setup.v1.owner1', 'done'));
  const user = {
    id: 'owner1',
    email: 'test@example.com',
    app_metadata: {},
    user_metadata: {},
  };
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
  const customer = {
    name: 'Rohan Singh',
    phone: '9000000000',
    address: 'Lucknow',
    id: 'c1',
  };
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
    let data = tables[tab] ?? [];
    if (r.request().headers().accept?.includes('object') && Array.isArray(data))
      data = data[0] ?? null;
    if (tab === 'save_trip_v4') {
      input = r.request().postDataJSON().p_input;
      data = {
        booking: {
          ...booking,
          ...input.bookingRow,
          id: 'booked',
          booking_number: 'BK-2028-0001',
        },
        customer,
      };
    }
    return r.fulfill({
      json: data,
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  for (const path of ['/bookings/new']) {
    await p.goto('http://localhost:5195' + path, { waitUntil: 'networkidle' });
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
  const entry = p.locator('.sb-map-entry');
  await entry.waitFor();
  console.log(await entry.boundingBox(), await entry.innerText());
  if (process.env.CAPTURE) await p.screenshot({ path: '../' + process.env.CAPTURE + '.png' });
  assert.ok((await entry.getAttribute('title')).includes('VITE_GEOAPIFY_API_KEY'));
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [414, 896],
    [840, 1000],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(200);
    assert.ok(
      await entry.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          r.left >= 0 &&
          r.right <= innerWidth &&
          e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
        );
      }),
      String(width),
    );
  }
  console.log('Map button visible without key');
} finally {
  await b.close();
  await s.close();
}
