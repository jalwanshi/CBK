import { expect, test } from '@playwright/test';

const REQUIRED_WIDTHS = [
  320, 360, 375, 390, 393, 414, 430, 600, 768, 840, 1024, 1280,
];

const SCREENSHOT_WIDTHS = new Set([320, 390, 600, 840, 1280]);

for (const theme of ['light', 'dark'] as const) {
  test.describe(`Fixed Shell, Zoom & Consistency (${theme})`, () => {
    for (const width of REQUIRED_WIDTHS) {
      test(`Shell invariants hold across routes & loading state at ${width}px (${theme})`, async ({
        page,
      }) => {
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => {
          pageErrors.push(err.message);
        });

        await page.setViewportSize({ width, height: 800 });
        await page.addInitScript((mode) => {
          localStorage.setItem('safarbook:theme', mode);
        }, theme);

        // A. Loading state check (?loading=1)
        await page.goto('/dev-shell?loading=1', { waitUntil: 'networkidle' });
        const topBar = page.getByTestId('top-bar');
        const bottomNav = page.getByTestId('bottom-nav');
        await topBar.waitFor({ state: 'visible', timeout: 15_000 });
        await page.getByTestId('loading-skeleton').waitFor({ state: 'visible' });

        const loadingTopRect = await topBar.boundingBox();
        const loadingNavRect = width < 840 ? await bottomNav.boundingBox() : null;
        expect(loadingTopRect).not.toBeNull();
        expect(Math.round(loadingTopRect!.height)).toBe(56); // fixed 56px border-box TopBar height

        // B. Loaded state on Tab 1 (/dev-shell)
        await page.goto('/dev-shell', { waitUntil: 'networkidle' });
        await page.locator('[data-shell-card]').first().waitFor({ state: 'visible' });

        const tab1TopRect = await topBar.boundingBox();
        expect(tab1TopRect!.y).toBe(loadingTopRect!.y);
        expect(tab1TopRect!.height).toBe(loadingTopRect!.height);

        const tab1NavRect = width < 840 ? await bottomNav.boundingBox() : null;
        if (width < 840) {
          expect(tab1NavRect).not.toBeNull();
          expect(tab1NavRect!.y).toBe(loadingNavRect!.y);
          expect(tab1NavRect!.height).toBe(loadingNavRect!.height);
        } else {
          await expect(bottomNav).toBeHidden();
        }

        // Window must NEVER scroll; PageContent MUST scroll; zero scrollWidth or clipped shell overflow
        const layoutCheck1 = await page.evaluate(() => {
          const pc = document.querySelector('[data-page-content]') as HTMLElement | null;
          const tb = document.querySelector('[data-testid="top-bar"]') as HTMLElement | null;
          const bn = document.querySelector('[data-testid="bottom-nav"]') as HTMLElement | null;
          return {
            docScrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            docScrollHeight: document.documentElement.scrollHeight,
            innerHeight: window.innerHeight,
            pcScrollable: pc ? pc.scrollHeight > pc.clientHeight : false,
            pcOverflowX: pc ? pc.scrollWidth > pc.clientWidth + 1 : false,
            tbOverflowX: tb ? tb.scrollWidth > tb.clientWidth + 1 : false,
            bnRightClip: bn ? bn.getBoundingClientRect().right > window.innerWidth + 0.5 : false,
          };
        });
        expect(layoutCheck1.docScrollWidth).toBeLessThanOrEqual(layoutCheck1.innerWidth);
        expect(layoutCheck1.docScrollHeight).toBeLessThanOrEqual(layoutCheck1.innerHeight);
        expect(layoutCheck1.pcScrollable).toBe(true);
        expect(layoutCheck1.pcOverflowX).toBe(false);
        expect(layoutCheck1.tbOverflowX).toBe(false);
        expect(layoutCheck1.bnRightClip).toBe(false);

        // Scroll PageContent to very bottom: TopBar stays fixed & last card stays above BottomNav
        await page.evaluate(() => {
          const pc = document.querySelector('[data-page-content]') as HTMLElement | null;
          if (pc) pc.scrollTop = pc.scrollHeight;
        });
        const winScrollY = await page.evaluate(() => window.scrollY);
        expect(winScrollY).toBe(0);

        const afterScrollTopRect = await topBar.boundingBox();
        expect(afterScrollTopRect!.y).toBe(tab1TopRect!.y);
        expect(afterScrollTopRect!.height).toBe(tab1TopRect!.height);

        if (width < 840 && tab1NavRect) {
          const lastCardBox = await page.locator('[data-shell-card]').last().boundingBox();
          expect(lastCardBox).not.toBeNull();
          expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(
            tab1NavRect.y + 1,
          );
        }

        if (SCREENSHOT_WIDTHS.has(width)) {
          await page.screenshot({
            path: `docs/ui-screenshots/shell-after-tab-${theme}-${width}.png`,
            fullPage: false,
          });
        }

        // C. Click-navigate inside shell (/dev-shell -> /dev-shell/detail via real Link click)
        await page.getByRole('link', { name: 'Open Detail' }).click();
        await page.waitForURL('**/dev-shell/detail');
        await page.getByTestId('sticky-action-bar').waitFor({ state: 'visible' });

        // D. Navigate to Tab 2 (/dev-shell/tab2): TopBar & BottomNav rects must match Tab 1
        await page.goto('/dev-shell/tab2', { waitUntil: 'networkidle' });
        const tab2TopRect = await topBar.boundingBox();
        expect(tab2TopRect!.y).toBe(tab1TopRect!.y);
        expect(tab2TopRect!.height).toBe(tab1TopRect!.height);
        if (width < 840 && tab1NavRect) {
          const tab2NavRect = await bottomNav.boundingBox();
          expect(tab2NavRect!.y).toBe(tab1NavRect.y);
          expect(tab2NavRect!.height).toBe(tab1NavRect.height);
        }

        // D. Detail route (/dev-shell/detail): same TopBar, BottomNav hidden, StickyActionBar visible, inputs >= 16px
        await page.goto('/dev-shell/detail', { waitUntil: 'networkidle' });
        await page.getByTestId('sticky-action-bar').waitFor({ state: 'visible' });

        const detailTopRect = await topBar.boundingBox();
        expect(detailTopRect!.y).toBe(tab1TopRect!.y);
        expect(detailTopRect!.height).toBe(tab1TopRect!.height);
        await expect(bottomNav).toHaveCount(0);

        const inputSizes = await page.evaluate(() => {
          return Array.from(
            document.querySelectorAll(
              'input:not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="file"]), select, textarea',
            ),
          ).map((el) => parseFloat(getComputedStyle(el).fontSize));
        });
        expect(inputSizes.length).toBeGreaterThan(0);
        for (const fs of inputSizes) {
          expect(fs).toBeGreaterThanOrEqual(16);
        }

        if (SCREENSHOT_WIDTHS.has(width)) {
          await page.screenshot({
            path: `docs/ui-screenshots/shell-after-detail-${theme}-${width}.png`,
            fullPage: false,
          });
        }

        // E. Also check /login at same width for zero overflow & console errors
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.locator('h1').waitFor({ state: 'visible', timeout: 15_000 });
        const loginCheck = await page.evaluate(() => ({
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          docScrollHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
        }));
        expect(loginCheck.overflowX).toBe(false);
        expect(loginCheck.docScrollHeight).toBeLessThanOrEqual(loginCheck.innerHeight);

        if (SCREENSHOT_WIDTHS.has(width)) {
          await page.screenshot({
            path: `docs/ui-screenshots/login-after-${theme}-${width}.png`,
            fullPage: false,
          });
        }

        expect(pageErrors, `Page errors at ${width}px (${theme})`).toEqual([]);
        expect(consoleErrors, `Console errors at ${width}px (${theme})`).toEqual([]);
      });
    }
  });
}
