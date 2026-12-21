import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
const s = await createServer({ server: { port: 5197 } });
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
  await p.addInitScript(() =>
    localStorage.setItem('sb.setup.v1.owner1', 'done'),
  );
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
    portal_v51: {
      state: 'approved',
      original: 'approved',
      admin: false,
      pin: false,
      disabled: [],
      messages: [],
      minimum: 0,
    },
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
    if (
      tab === 'admin_directory_v52' &&
      r.request().postDataJSON().op === 'dashboard'
    )
      return r.fulfill({ json: dashboard });
    if (
      tab === 'get_or_create_bill_for_booking' ||
      tab === 'finalize_and_print_bill'
    )
      invoiceRequests++;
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
  const dashboard = {
    config: {
      registration: 'Manual',
      disabled: [],
      minimum: 0,
      maintenance: false,
    },
    feed: [],
    tickets: [],
    stats: { Bookings: 4, Completed: 2, Running: 1, Vehicles: 2 },
    people: [
      {
        id: 'a',
        business: 'Awadh Travels',
        city: 'Ayodhya',
        state: 'pending',
        created: new Date(),
      },
      {
        id: 'b',
        business: 'Sharma Cabs',
        city: 'Lucknow',
        state: 'approved',
        created: new Date(),
      },
    ],
  };
  const visit = async (path) => {
    await p.goto('http://localhost:5197/' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(420);
    console.log(path, (await p.locator('body').innerText()).slice(0, 180));
  };
  p.setDefaultTimeout(10000);
  p.setDefaultNavigationTimeout(45000);
  tables.portal_v51.admin = true;
  tables.connect_owner = {
    site: { slug: 'test', routes: [], cars: [], live: false, terms: '' },
    fleet: [{ id: 'v', name: 'Ertiga', rate: 10, base: 2000 }],
    requests: [],
    brand: profile.business_name,
    phone: customer.phone,
    upi: 'demo@bank',
  };
  tables.routes = [
    {
      id: 'r1',
      from_place: 'Ayodhya',
      to_place: 'Lucknow',
      one_way_price: 3500,
      round_trip_price: 5000,
    },
  ];
  await p.addInitScript(() => localStorage.setItem('safarbook:theme', 'dark'));
  const paths = [
    'admin',
    'more',
    'vehicles',
    'routes',
    'customers',
    'settings',
    'accounts',
    'bills',
    'calendar',
    'bookings',
    'bookings/new',
    'bookings/b1',
    'profile',
    'online',
    '',
  ];
  for (const path of paths) {
    await p.goto('http://localhost:5197/' + path, {
      waitUntil: 'domcontentloaded',
    });
    await p.waitForTimeout(path ? 780 : 1100);
    for (const width of [390, 320, 768, 1366]) {
      await p.setViewportSize({ width, height: 844 });
      await p.waitForTimeout(100);
      if (width === 390 && ['vehicles', 'routes', 'customers'].includes(path)) {
        const q = p.locator('.directory52 input');
        await q.fill('zzzzz');
        assert.match(await p.locator('.directory52 output').innerText(), /^0/);
        await q.fill(
          path === 'routes' ? 'luck' : path === 'vehicles' ? 'ertiga' : 'rohan',
        );
        assert.match(await p.locator('.directory52 output').innerText(), /^1/);
        await q.fill('');
        await p.waitForTimeout(300);
        if (path === 'routes') {
          await p
            .getByRole('button', { name: 'Delete', exact: true })
            .first()
            .click();
          await p.getByRole('button', { name: 'Cancel', exact: true }).click();
          await p.waitForTimeout(400);
        }
      }
      if (path === 'settings' && width === 390) {
        await p.locator('.jump52 button').nth(2).click();
        assert.equal(
          await p.evaluate(() => document.activeElement.id),
          'pref-display',
        );
        await p.locator('.jump52 button').first().scrollIntoViewIfNeeded();
      }
      const info = await p.evaluate(() => [
        document.body.innerText.slice(0, 55),
        ...Array.from(
          document.querySelectorAll(
            'html, .sb-page, [data-testid=page-content]',
          ),
        ).map((e) => e.scrollWidth - e.clientWidth),
      ]);
      assert.ok(
        info.slice(1).every((v) => v <= 1),
        path + ' ' + width + ' ' + info,
      );
      console.log(path, width, ...info);
      if (process.env.SCREENSHOTS && [390, 1366].includes(width))
        await p.screenshot({
          path: '/tmp/dark' + width + '-' + path.replace('/', '_') + '.png',
        });
    }
  }
  assert.deepEqual(issues, []);
} finally {
  await b.close();
  await s.close();
}
