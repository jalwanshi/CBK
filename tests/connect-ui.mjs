import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'test-key';
const s = await createServer({ server: { port: 5388, strictPort: true } });
await s.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(15000);
  const site = {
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
    const { op, args } = route.request().postDataJSON() || {};
    if (op === 'hold') {
      form = args;
      assert.equal(args.total, 5000);
      r = {
        token: 'abc',
        state: 'hold',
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
      json: op === 'site' ? site : op === 'cars' ? [car] : r || {},
    });
  });
  const check = async () =>
    assert.equal(
      await p.locator('.cx').evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
  await p.goto('http://localhost:5388/book/demo');
  await p.getByText('Check availability').waitFor();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    await check();
    if (process.env.CX_SHOTS)
      await p.screenshot({ path: '/tmp/cx' + width + '.png' });
  }
  await p.setViewportSize({ width: 375, height: 750 });
  const dates = p.locator('input[type=datetime-local]');
  await dates
    .first()
    .fill('' + (new Date().getFullYear() + 1) + '-07-01T09:00');
  await dates.last().fill('' + (new Date().getFullYear() + 1) + '-07-01T20:00');
  await p.getByText('Check availability').click();
  await p.getByText('Choose Ertiga').click();
  await p.getByLabel('Full name').fill('Test Rider');
  await p.getByLabel('Mobile').fill('9999999999');
  await p.getByLabel('Pickup in').fill('Station');
  await p.getByLabel('Drop in').fill('Airport');
  await p.locator('input[type=checkbox]').check();
  await p.getByText('Hold for').click();
  await p.getByText('Open UPI app').waitFor();
  await check();
  await p.locator('input[inputmode=numeric]').fill('123456789012');
  await p.getByText('Submit UTR').click();
  await p.getByText('Payment under review').waitFor();
  console.log('guest passed', form.total);
} finally {
  await browser.close();
  await s.close();
}
