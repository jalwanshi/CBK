import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const server = await createServer({ server: { port: 5289, strictPort: true } });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage();
  await p.route('**/demo54', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<html><body><div id="root"></div></body></html>',
    }),
  );
  await p.goto('http://localhost:5289/demo54');
  await p.evaluate(async () => {
    await import('/@vitejs/plugin-react/preamble').catch(() => {
      window.$RefreshReg$ = () => {};
      window.$RefreshSig$ = () => (type) => type;
      window.__vite_plugin_react_preamble_installed__ = true;
    });
    for (const sheet of [
      'index',
      'premium',
      'mobile',
      'admin',
      'release52',
      'studio54',
    ])
      await import('/src/' + sheet + '.css');
    const { BillDocument } = await import('/src/components/BillDocument.tsx');
    const { translations } = await import('/src/i18n/translations.ts');
    const { createRoot } = (
      await import('/node_modules/.vite/deps/react-dom_client.js')
    ).default;
    const { createElement } = (
      await import('/node_modules/.vite/deps/react.js')
    ).default;
    const snapshot = {
      owner: {
        business_name: 'Akhilesh Tour & Travels',
        address: 'Bhiti, Ambedkar Nagar',
        phone: '+91 90000 00000',
      },
      customer: { name: 'Rohan Singh' },
      vehicle: { name: 'Maruti Ertiga', reg_number: 'UP 45 AA 9999' },
      trip: {
        booking_number: 'BK-2026-0001',
        booking_date: '2026-12-17',
        start_at: '2027-01-12T07:00:00+05:30',
        end_at: '2027-01-12T19:00:00+05:30',
        pickup: 'Ayodhya',
        drop_place: 'Lucknow',
        fare_type: 'fixed',
        toll: 250,
      },
      amounts: { fare: 3000, subtotal: 3250, total: 3250 },
    };
    const props = {
      snapshot,
      t: translations.en,
      bill: {
        bill_number: 'ATT-2027-0001',
        bill_date: '2027-01-12',
        status: 'finalized',
      },
      documentTitle: 'Invoice',
      paymentsList: [
        {
          id: '1',
          amount: 500,
          paid_on: '2026-12-17',
          mode: 'upi',
          reference: '123456789012',
        },
      ],
      settlement: {
        deductedAdvance: 500,
        totalReceived: 500,
        balancePending: 2750,
        nonDeductedAdvance: 0,
      },
      billCategory: 'partial',
      isCancelledBooking: false,
    };
    createRoot(document.getElementById('root')).render(
      createElement(BillDocument, props),
    );
  });
  await p.locator('.iv-summary54').waitFor({ timeout: 5000 });
  await p.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 1400 });
    const el = p.locator('#bill-sheet');
    assert.ok(await el.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    assert.match(await el.innerText(), /2,750/);
    assert.doesNotMatch(await el.innerText(), /123456789012/);
    if (process.env.SCREENSHOTS)
      await el.screenshot({ path: '/tmp/invoice' + width + '.png' });
  }
  if (process.env.SCREENSHOTS)
    await p.pdf({ path: '/tmp/invoice54.pdf', format: 'A4' });
  console.log('Invoice display and reference masking passed');
} finally {
  await browser.close();
  await server.close();
}
