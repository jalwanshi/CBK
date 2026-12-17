import { test, expect } from '@playwright/test';

const VIEWPORTS: Array<{ name: string; width: number; height: number }> = [
  { name: '320', width: 320, height: 640 },
  { name: 'fold-cover-344', width: 344, height: 882 },
  { name: '360', width: 360, height: 780 },
  { name: '375', width: 375, height: 812 },
  { name: '384', width: 384, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '393', width: 393, height: 851 },
  { name: '402', width: 402, height: 874 },
  { name: '414', width: 414, height: 896 },
  { name: '420', width: 420, height: 896 },
  { name: '428', width: 428, height: 926 },
  { name: '430', width: 430, height: 932 },
  { name: '440', width: 440, height: 956 },
  { name: '466', width: 466, height: 900 },
  { name: '600', width: 600, height: 900 },
  { name: '669', width: 669, height: 900 },
  { name: '707', width: 707, height: 900 },
  { name: 'fold-unfolded-717', width: 717, height: 512 },
  { name: '768', width: 768, height: 1024 },
  { name: '791', width: 791, height: 1024 },
  { name: '840', width: 840, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1200', width: 1200, height: 800 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1600', width: 1600, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
];

const KEY_CAPTURE_WIDTHS = new Set([
  '320',
  'fold-cover-344',
  '390',
  'fold-unfolded-717',
  '840',
  '1200',
  '1920',
]);

for (const theme of ['light', 'dark'] as const) {
  test.describe(`Responsive & Zero-Overflow (${theme})`, () => {
    for (const vp of VIEWPORTS) {
      test(`/login & /styleguide at ${vp.name} (${theme})`, async ({ page }) => {
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];

        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            consoleErrors.push(msg.text());
          }
        });
        page.on('pageerror', (err) => {
          pageErrors.push(err.message);
        });

        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.addInitScript((mode) => {
          localStorage.setItem('safarbook:theme', mode);
        }, theme);

        // 1. Check /login
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.locator('h1').waitFor({ state: 'visible', timeout: 15_000 });
        const loginOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(loginOverflow, `Horizontal overflow on /login at ${vp.name} (${theme})`).toBe(false);

        if (KEY_CAPTURE_WIDTHS.has(vp.name)) {
          await page.screenshot({
            path: `docs/ui-screenshots/login-${theme}-${vp.name}.png`,
            fullPage: true,
          });
        }

        // 2. Check /styleguide
        await page.goto(`/styleguide?theme=${theme}`, { waitUntil: 'networkidle' });
        const sgOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(sgOverflow, `Horizontal overflow on /styleguide at ${vp.name} (${theme})`).toBe(false);

        if (KEY_CAPTURE_WIDTHS.has(vp.name)) {
          await page.screenshot({
            path: `docs/ui-screenshots/styleguide-${theme}-${vp.name}.png`,
            fullPage: false,
          });
        }

        expect(pageErrors, `Uncaught page errors at ${vp.name} (${theme})`).toEqual([]);
        expect(consoleErrors, `Console errors at ${vp.name} (${theme})`).toEqual([]);
      });
    }
  });
}

