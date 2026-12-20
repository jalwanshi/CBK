import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
process.env.VITE_GEOAPIFY_API_KEY = 'test-only';
const s = await createServer({cacheDir:'node_modules/.vite-map-check', server: { port: 5195 } });
await s.listen();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const issues = [];
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 145));
  });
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
    vehicles: [
      car,
      { ...car, id: 'v2', name: 'Swift', reg_number: 'UP 32 BB 9999' },
    ],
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
  for (const [i, path] of [
    '/',
    '/bookings',
    '/calendar',
    '/accounts',
    '/settings',
    '/bookings/b1',
    '/bookings/new',
  ].entries()) {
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
  await p.route('https://maps.geoapify.com/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#eee"/></svg>',
    }),
  );
  const stops = [
    { formatted: 'Ayodhya', lat: 26.8, lon: 82.2 },
    { formatted: 'Lucknow', lat: 26.85, lon: 80.95 },
  ];
  let calls = 0;
  await p.route('https://api.geoapify.com/**', (r) => {
    const u = new URL(r.request().url());
    const routing = u.pathname.endsWith('routing');
    if (routing) calls++;
    return r.fulfill({
      json: routing
        ? {
            features: [
              {
                geometry: {
                  type: 'MultiLineString',
                  coordinates: [
                    [
                      [82.2, 26.8],
                      [81.6, 26.7],
                      [80.95, 26.85],
                    ],
                  ],
                },
                properties: { distance: 125000, time: 6600 },
              },
            ],
          }
        : {
            results: stops.filter(
              (x) =>
                !u.searchParams.has('text') ||
                x.formatted === u.searchParams.get('text'),
            ),
          },
    });
  });
  const open = () => p.locator('.sb-map-entry').click();
  await open();
  const dialog = p.locator('dialog.geo');
  await dialog.waitFor();
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation({latitude:26.78,longitude:82.23});
  await p.locator('.geo-view [aria-label="My location"]').click();
  await p.getByText('26.780000,82.230000').waitFor();
  await p.locator('.geo-center').click();
  await p.locator('.geo-apply').click();
  await p.locator('.geo-tabs button').filter({ hasText: 'Via' }).click();
  await p.locator('.geo-query button[aria-label="Remove stop"]').click();
  await p.locator('.geo header button').click();
  await p.waitForTimeout(350);
  assert.equal(await p.locator('#r-pickup').inputValue(), '');
  await open();
  for (const [n, stop] of stops.entries()) {
    await p.locator('.geo-query input').fill(stop.formatted);
    await p.locator('.geo-find').click();
    await p.locator('.geo-results>button').first().click();
    if (!n) await p.locator('.geo-apply').click();
  }
  await p.getByText('125.0 km', { exact: true }).first().waitFor();
  for (const width of [320, 414, 850]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 896 });
    await p.waitForTimeout(150);
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('.geo-apply').click();
  await p.waitForTimeout(400);
  assert.equal(await p.locator('#d-entered').inputValue(), '125.0');
  assert.equal(calls, 1);
  await open()
  await dialog.waitFor()
  await p.waitForTimeout(150)
  await p.goBack()
  await dialog.waitFor({state:'hidden'})
  assert.equal(await p.locator('#r-drop').inputValue(),'Lucknow')
  await p.locator('#r-drop').fill('New drop')
  assert.equal(await p.locator('#d-entered').inputValue(),'')
  await open()
  for(let n=0;n<2;n++){
   await p.locator('.geo-query button[aria-label="Saved & recent"]').click()
   await p.locator('.geo-results>button').filter({hasText:stops[n].formatted}).first().click()
   if(!n)await p.locator('.geo-apply').click()
  }
  await p.locator('.geo-apply').click()
  await p.waitForTimeout(350)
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
  assert.equal(
    input.bookingRow.pricing_snapshot.route_map.points[1].lon,
    80.95,
  );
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
  console.log('Booking and account isolation verified');
  assert.deepEqual(issues, []);
} finally {
  await b.close();
  await s.close();
}
