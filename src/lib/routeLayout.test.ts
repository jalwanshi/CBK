import { describe, expect, it } from 'vitest';
import { translations } from '../i18n/translations';
import {
  hasAnimatedOnce,
  markAnimatedOnce,
  resetAnimatedOnceForTests,
} from './motionOnce';
import { resolveRouteLayout } from './routeLayout';
import { LAYOUT_TOKENS } from './themeTokens';

const en = translations.en;

describe('resolveRouteLayout', () => {
  it('shows TopBar + BottomNav + FAB on the 5 main tabs', () => {
    const mainTabs = [
      { path: '/', expectedTab: 'home' },
      { path: '/bookings', expectedTab: 'bookings' },
      { path: '/calendar', expectedTab: 'calendar' },
      { path: '/bills', expectedTab: 'bills' },
      { path: '/more', expectedTab: 'more' },
    ] as const;

    for (const { path, expectedTab } of mainTabs) {
      const cfg = resolveRouteLayout(path, en);
      expect(cfg.level).toBe('tab');
      expect(cfg.activeTab).toBe(expectedTab);
      expect(cfg.showBottomNav).toBe(true);
      expect(cfg.showFab).toBe(true);
      expect(cfg.backTo).toBeNull();
    }

    expect(resolveRouteLayout('/calendar/', en).activeTab).toBe('calendar');
    expect(resolveRouteLayout('/bookings/', en).showBottomNav).toBe(true);
  });

  it('hides BottomNav & FAB and sets backTo on detail and form routes', () => {
    const detailRoutes = [
      { path: '/bookings/new', backTo: '/bookings', tab: 'bookings' },
      { path: '/bookings/abc-1', backTo: '/bookings', tab: 'bookings' },
      { path: '/bookings/abc-1/edit', backTo: '/bookings/abc-1', tab: 'bookings' },
      { path: '/bookings/abc-1/settle', backTo: '/bookings/abc-1', tab: 'bookings' },
      { path: '/bookings/abc-1/bill', backTo: '/bookings/abc-1', tab: 'bills' },
      { path: '/bills/bill-99', backTo: '/bills', tab: 'bills' },
      { path: '/vehicles', backTo: '/more', tab: 'more' },
      { path: '/customers', backTo: '/more', tab: 'more' },
      { path: '/routes', backTo: '/more', tab: 'more' },
      { path: '/accounts', backTo: '/more', tab: 'more' },
      { path: '/profile', backTo: '/more', tab: 'more' },
      { path: '/settings', backTo: '/more', tab: 'more' },
    ] as const;

    for (const route of detailRoutes) {
      const cfg = resolveRouteLayout(route.path, en);
      expect(cfg.level).toBe('detail');
      expect(cfg.activeTab).toBe(route.tab);
      expect(cfg.showBottomNav).toBe(false);
      expect(cfg.showFab).toBe(false);
      expect(cfg.backTo).toBe(route.backTo);
    }
  });
});

describe('motionOnce & LAYOUT_TOKENS', () => {
  it('tracks one-time entrance flags accurately', () => {
    resetAnimatedOnceForTests();
    expect(hasAnimatedOnce('home:charts')).toBe(false);
    markAnimatedOnce('home:charts');
    expect(hasAnimatedOnce('home:charts')).toBe(true);
  });

  it('keeps standard touch & input heights >= 44/48px', () => {
    expect(LAYOUT_TOKENS.topBarHeightPx).toBe(56);
    expect(LAYOUT_TOKENS.inputHeightPx).toBeGreaterThanOrEqual(48);
    expect(LAYOUT_TOKENS.buttonHeightPx).toBeGreaterThanOrEqual(48);
    expect(LAYOUT_TOKENS.pagePaddingPx.phone).toBe(16);
    expect(LAYOUT_TOKENS.pagePaddingPx.tablet).toBe(24);
    expect(LAYOUT_TOKENS.pagePaddingPx.desktop).toBe(32);
  });
});

