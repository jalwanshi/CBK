import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-browser';
const s = await createServer({ server: { port: 5251 } });
await s.listen();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const issues = [];
try {
  const p = await b.newPage({ deviceScaleFactor: 2, viewport: { width: 414, height: 896 } });
  p.on('pageerror', (e) => issues.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 145));
  });
  await p.addInitScript(() => localStorage.setItem('sb.setup.v1.owner1', 'done'));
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
        transaction_status: 'completed',
        receipt_number: 'RCP-0001',
      },
    ],
  };
  let input;
  booking.owner_id = user.id;
  let blocked = null,
    fresh = true;
  const history = [];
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
    if (tab === 'void_early_invoice_v7') {
      const req = r.request().postDataJSON();
      assert.equal(req.p_number, 'ATT-2026-0001');
      assert.equal(req.p_reason, 'Early print');
      assert.equal(req.p_revision, 'revision');
      data = 'invoice1';
      blocked = null;
    }
    if (tab === 'booking_controls_v5') {
      const req = r.request().postDataJSON();
      const action = req.p_action;
      assert.equal(req.p_booking, booking.id);
      if (booking.status === 'completed') history.push(action);
      if (action === 'preview')
        data = {
          booking,
          payments: booking.payments,
          expenses: [],
          bills: blocked
            ? [
                {
                  id: 'invoice1',
                  invoice_kind: 'final',
                  bill_number: 'ATT-2026-0001',
                  status: 'finalized',
                  total_amount: 3000,
                },
              ]
            : [],
          adjustments: [],
          revision: 'revision',
          fresh,
          blocked,
          reference: booking.booking_number,
        };
      else if (action === 'prepare') {
        assert.equal(req.p_revision, 'revision');
        assert.equal(req.p_reason, 'test');
        data = { token: 'one-use' };
      } else {
        if (action === 'delete') {
          assert.equal(req.p_token, 'one-use');
          assert.equal(req.p_reference, booking.booking_number);
          tables.bookings = [];
        } else booking.archived_at = action === 'archive' ? new Date().toISOString() : null;
        data = { result: action, id: booking.id };
      }
    }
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

  p.setDefaultTimeout(7000);
  const panel = p.locator('.owner-controls');
  const menu = async () => {
    await p.locator('.trip-inner button').first().click();
    await p.getByText('Manage booking', { exact: true }).last().click();
    await panel.waitFor();
  };
  const open = async () => {
    await p.goto('http://localhost:5251/bookings', { waitUntil: 'networkidle' });
    await menu();
  };
  const snap = async (n) => {
    if (process.env.SB_SCREEN_DIR) {
      await p.waitForTimeout(450);
      await p.screenshot({ path: process.env.SB_SCREEN_DIR + '/owner-' + n + '.png' });
    }
  };
  await open();
  assert.equal(await panel.locator('button:has-text("Archive booking")').count(), 0);
  blocked = 'issued';
  await panel.getByText('Review invoices', { exact: true }).click();
  const inputs = panel.getByRole('textbox');
  await inputs.first().fill('Early print');
  await inputs.last().fill('wrong');
  assert.equal(await panel.locator('.commit').isDisabled(), true);
  await inputs.last().fill('ATT-2026-0001');
  await panel.locator('.commit').click();
  await panel.waitFor({ state: 'hidden' });
  assert.equal(blocked, null);
  booking.status = 'completed';
  booking.journey_status = 'completed';
  await open();
  await snap('choices');
  await panel.locator('button:has-text("Archive booking")').click();
  await panel.locator('.commit').click();
  await panel.waitFor({ state: 'hidden' });
  await p.locator('.trip-inner').waitFor({ state: 'hidden' });
  await p
    .getByRole('button', { name: /^Archived/ })
    .first()
    .click();
  await menu();
  await panel.locator('button:has-text("Restore")').click();
  await panel.locator('.commit').click();
  await panel.waitFor({ state: 'hidden' });
  await p.locator('.trip-inner').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => !window.history.state?.safarbookSheet);
  assert.equal(booking.archived_at, null);
  blocked = 'issued';
  await open();
  await panel.locator('.risk').click();
  await panel.locator('[role=alert]').waitFor();
  assert.match(await panel.innerText(), /history is protected/);
  assert.equal(await panel.locator('select,.destroy,.commit').count(), 0);
  await snap('protected');
  blocked = null;
  fresh = false;
  await open();
  await panel.locator('.risk').click();
  await panel.getByText(/10 minutes/).waitFor();
  assert.equal(await panel.locator('select,.destroy').count(), 0);
  fresh = true;
  await open();
  await panel.locator('.risk').click();
  await panel.locator('select').selectOption('test');
  assert.ok(await panel.locator('.commit').isDisabled());
  await panel.locator('input[type=checkbox]').check();
  await snap('review');
  await panel.locator('.commit').click();
  await panel.getByRole('textbox').fill('WRONG');
  assert.ok(await panel.locator('.destroy').isDisabled());
  await panel.getByRole('textbox').fill(booking.booking_number);
  await snap('confirm');
  await panel.locator('.destroy').click();
  await panel.waitFor({ state: 'hidden' });
  await p.locator('.trip-inner').waitFor({ state: 'hidden' });
  assert.deepEqual(history, [
    'archive',
    'restore',
    'preview',
    'preview',
    'preview',
    'prepare',
    'delete',
  ]);
  assert.deepEqual(issues, []);
  console.log('Owner controls browser checks passed');
} finally {
  await b.close();
  await s.close();
}
