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
    if (tab === 'portal_v51' && r.request().postDataJSON().op === 'dashboard')
      return r.fulfill({ json: dashboard });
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
  const dashboard = {
    config: { registration: 'Manual', disabled: [], minimum: 0, maintenance: false },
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
      { id: 'b', business: 'Sharma Cabs', city: 'Lucknow', state: 'approved', created: new Date() },
    ],
  };
  const visit = async (path) => {
    await p.goto('http://localhost:5197/' + path, { waitUntil: 'networkidle' });
    await p.waitForTimeout(420);
    console.log(path, (await p.locator('body').innerText()).slice(0, 180));
  };
  p.setDefaultTimeout(10000);p.setDefaultNavigationTimeout(45000);
  tables.portal_v51.admin = true;
  await visit('admin');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.getByText('Awadh Travels').first().click();
  await p.getByText('Approve', { exact: true }).waitFor();
  tables.portal_v51.admin = false;
  tables.portal_v51.pin = true;
  await visit('');
  await p.getByText('Unlock SafarBook').waitFor();
  tables.portal_v51.pin = false;
  tables.portal_v51.state = 'pending';
  tables.portal_v51.original = 'pending';
  tables.portal_v51.code = 'aaaa1234';
  await visit('');
  await p.getByText('Under review', { exact: true }).waitFor();
  tables.portal_v51.state = 'approved';
  tables.portal_v51.original = 'approved';
  const trip = '12345678-0000-4000-a000-000000000007';
  booking.id = trip;
  booking.owner_id = user.id;
  booking.status = 'completed';
  booking.journey_status = 'completed';
  tables.booking_controls_v5 = {
    booking,
    reference: booking.booking_number,
    bills: [],
    expenses: [],
    adjustments: [],
    payments: booking.payments,
    fresh: true,
    revision: 'test',
  };
  tables.owner_cleanup_v8 = {
    owner: user.id,
    ticket: 'abc',
    counts: { payments: 1 },
    phrase: 'ERASE DEMO',
    wait: 20,
  };
  await p.evaluate(
    (booking) =>
      sessionStorage.setItem(
        'sb.review.v51',
        JSON.stringify({ owner: 'owner1', booking, time: Date.now() }),
      ),
    trip,
  );
  await visit('');
  await p.getByText('ERASE DEMO', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => sessionStorage.getItem('sb.review.v51')), null);
  assert.equal(await p.locator('button.destroy').isDisabled(), true);
  tables.owner_cleanup_v8.phrase = 'RESET DEMO';
  await p.evaluate(() =>
    sessionStorage.setItem('sb.review.v51', JSON.stringify({ owner: 'owner1', time: Date.now() })),
  );
  await visit('');
  await p.getByText('RESET DEMO', { exact: true }).waitFor();
  await visit('admin');
  assert.equal(await p.getByText('Admin overview').count(), 0);
  const l = await b.newPage({ viewport: { width: 414, height: 896 } });
  await l.goto('http://localhost:5197/login', { waitUntil: 'networkidle' });
  await l.waitForTimeout(500);
  await l.getByRole('button', { name: /Google/ }).waitFor();
  await l.close();
  assert.deepEqual(issues, []);
  console.log('Admin, MPIN, verification, resume and route isolation passed');
} finally {
  await b.close();
  await s.close();
}
