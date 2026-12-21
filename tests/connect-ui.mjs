import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-key';
process.env.VITE_GEOAPIFY_API_KEY = 'demo';
const s = await createServer({ server: { port: 5388, strictPort: true } });
await s.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(15000);
  const gateway = process.env.PAYTM_TEST === '1';
  const order = 'SB' + 'a'.repeat(32);
  const site = {
    paytm: gateway ? 'live' : null,
    brand: 'Akhilesh Tour & Travels',
    phone: '9999999999',
    routes: [{ from: 'Ayodhya', to: 'Lucknow', km: 150 }],
    terms: 'Call for changes. Tolls extra.',
  };
  const car = {
    id: 'v',
    name: 'Ertiga',
    base: 2000,
    rate: 10,
    seats: 7,
    available: true,
  };
  let r, form;
  p.on('pageerror', (e) => console.log(e.message));
  await p.route('https://example.supabase.co/**', async (route) => {
    const input = route.request().postDataJSON();
    const { op, args } = route.request().url().includes('map-checkout')
      ? { op: 'hold', args: input }
      : input;
    if (op === 'start') {
      assert.equal(input.token, 'abc');
      r.gateway.state = 'pending';
      return route.fulfill({
        json: {
          mid: 'Merchant123',
          order,
          environment: 'live',
          txnToken: 'mock-checkout',
        },
      });
    }
    if (op === 'check') {
      assert.equal(input.order, order);
      r.gateway.state = 'paid';
      r.state = 'confirmed';
      r.receipt = 'link';
      return route.fulfill({ json: { ok: true } });
    }
    if (op === 'calendar')
      return route.fulfill({
        json: Array.from({ length: 28 }, (_, i) => ({
          day: args.month.slice(0, 8) + String(i + 1).padStart(2, '0'),
          count: i === 2 ? 0 : 2,
        })),
      });
    if (op === 'hold') {
      form = args;
      assert.equal(args.total, 5000);
      r = {
        token: 'abc',
        state: 'hold',
        pickup: 'Ayodhya',
        destination: 'Lucknow',
        gateway: gateway
          ? { environment: 'live', state: 'ready', order }
          : undefined,
        quote: {
          ...site,
          route: site.routes[0],
          km: 300,
          car: 'Ertiga',
          type: 'round_trip',
          base: 2000,
          rate: 10,
          total: 5000,
          advance: 250,
          due: 4750,
          upi: 'example@bank',
        },
        starts: args.start,
        ends: args.end,
        server: new Date().toISOString(),
        until: new Date(Date.now() + 600000).toISOString(),
      };
    }
    if (op === 'submit') {
      r.state = 'review';
      r.utr = args.utr;
    }
    await route.fulfill({
      json:
        op === 'site'
          ? site
          : op === 'cars'
            ? [car, { ...car, id: 'v2', name: 'Swift' }]
            : r || {},
    });
  });
  const check = async () =>
    assert.equal(
      await p.locator('.cx').evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
  await p.route('https://maps.geoapify.com/**', (r) => r.abort());
  await p.route('https://api.geoapify.com/**', (r) => {
    const url = new URL(r.request().url()),
      text = url.searchParams.get('text');
    return r.fulfill({
      json: text
        ? {
            results: [
              { formatted: text, lat: 26.8, lon: text === 'Ayodhya' ? 82 : 81 },
            ],
          }
        : {
            features: [
              {
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [82, 26.8],
                    [81, 26.8],
                  ],
                },
                properties: { distance: 150000, time: 7500 },
              },
            ],
          },
    });
  });
  await p.goto('http://localhost:5388/book/demo');
  await p.locator('.cxGrid').waitFor();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    await check();
    if (process.env.CX_SHOTS)
      await p.screenshot({ path: '/tmp/cx' + width + '.png' });
  }
  await p.setViewportSize({ width: 375, height: 750 });
  await p.getByLabel('Next month').click();
  await p.locator('.cxGrid button').nth(4).click();
  await p.getByText('Choose a car', { exact: true }).click();
  await p.locator('.cxPick').first().click();
  await p.locator('.cxMap').click();
  for (const place of ['Ayodhya', 'Lucknow']) {
    await p.locator('.geo-query input').fill(place);
    await p.locator('.geo-find').click();
    await p.locator('.geo-results>button').first().click();
    await p.locator('.geo-apply').click();
  }
  await p.getByText('Passenger details', { exact: true }).click();
  await p.getByLabel('Full name').fill('Test Rider');
  await p.getByLabel('Mobile').fill('9999999999');

  await p.locator('input[type=checkbox]').check();
  if (gateway) {
    await p.getByText('Manual UPI', { exact: true }).click();
    await p.getByText(/Continue to UPI/).waitFor();
    await p.getByText('Paytm UPI', { exact: true }).click();
    await p.getByText(/Continue to Paytm/).click();
    await p.getByText(/Pay via Paytm/).waitFor();
    assert.equal(form.channel, 'paytm');
    assert.equal(await p.locator('.cxQR').count(), 0);
    const host = 'http://localhost:5388/book/demo';
    await p.route('https://secure.paytmpayments.com/**', async (route) => {
      const parsed = new URLSearchParams(route.request().postData());
      assert.equal(parsed.get('orderId'), order);
      assert.equal(parsed.get('txnToken'), 'mock-checkout');
      await route.fulfill({
        status: 303,
        headers: { location: host + '#paytm=' + order },
      });
    });
    for (const width of [320, 390, 768, 1366]) {
      await p.setViewportSize({ width, height: 890 });
      await check();
      await p.waitForTimeout(400);
      if (process.env.CX_SHOTS)
        await p.screenshot({ path: '/tmp/pg' + width + '.png' });
    }
    await p.setViewportSize({ width: 390, height: 890 });
    await p.getByText(/Pay via Paytm/).click();
    await p.getByText('Booking confirmed', { exact: true }).waitFor();
    await p.getByText('Open booking receipt').waitFor();
    await check();
    await p.waitForTimeout(450);
    if (process.env.CX_SHOTS) await p.screenshot({ path: '/tmp/pgdone.png' });
  } else {
    await p.getByText(/Continue to UPI/).click();
    await p.getByText(/Pay with UPI app/).waitFor();
    assert.match(
      await p.locator('a[href^="upi:"]').getAttribute('href'),
      /am=250.00/,
    );
    await p.locator('.cxQR img').waitFor();
    if (process.env.CX_SHOTS)
      await p.screenshot({ path: '/tmp/checkout14.png' });
    await check();
    await p.locator('input[inputmode=numeric]').fill('123456789012');
    await p.getByText('Submit UTR').click();
    await p.getByText('Payment under review').waitFor();
  }
  console.log('guest passed', form.total);
} finally {
  await browser.close();
  await s.close();
}
