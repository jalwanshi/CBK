import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLayoutProvider, usePageMeta } from '../context/PageLayoutContext';
import { usePreferences } from '../context/PreferencesContext';
import { bookingBalance } from '../lib/customerBalance';
import { resolveRouteLayout, type RouteLayoutConfig } from '../lib/routeLayout';
import { supabase } from '../lib/supabase';
import type { BookingWithRelations } from '../types/database';
import { BottomNav, NAV_ITEMS } from './BottomNav';
import { BrandIcon, BrandLogo } from './BrandLogo';
import { Icon } from './Icon';
import { PageTransition } from './MotionPrimitives';
import { PageContent } from './PageContent';
import { PreferenceButtons } from './PreferenceButtons';
import { LoadingState } from './StateView';
import { OwnerAvatar, TopBar } from './TopBar';

export function isSoftKeyboardInputElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName === 'TEXTAREA') {
    return !(el as HTMLTextAreaElement).readOnly && !(el as HTMLTextAreaElement).disabled;
  }
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    if (input.readOnly || input.disabled) return false;
    const type = (input.type || 'text').toLowerCase();
    return ![
      'checkbox',
      'radio',
      'file',
      'color',
      'range',
      'button',
      'submit',
      'reset',
      'date',
      'time',
      'datetime-local',
      'month',
      'week',
    ].includes(type);
  }
  return el.isContentEditable;
}

function ShellTopBar({
  routeLayout,
  isHomeRoute,
}: {
  routeLayout: RouteLayoutConfig;
  isHomeRoute: boolean;
}) {
  const overrides = usePageMeta();
  const title = overrides?.title ?? routeLayout.title;
  const backTo =
    overrides?.backTo !== undefined ? overrides.backTo : routeLayout.backTo;
  const backLabel = overrides?.backLabel;
  const actions = overrides?.actions;

  return (
    <TopBar
      title={title}
      backTo={backTo}
      backLabel={backLabel}
      actions={actions}
      showBrandLogo={isHomeRoute}
    />
  );
}

function ShellPageContent({
  showBottomNavRoute,
  children,
}: {
  showBottomNavRoute: boolean;
  children: ReactNode;
}) {
  const overrides = usePageMeta();
  const hasStickyBar = Boolean(overrides?.stickyBar);

  return (
    <PageContent
      hasBottomNav={showBottomNavRoute && !hasStickyBar}
      hasStickyBar={hasStickyBar}
    >
      {children}
    </PageContent>
  );
}

function ShellBottomDock({
  routeLayout,
  keyboardOpen,
  pendingCount,
}: {
  routeLayout: RouteLayoutConfig;
  keyboardOpen: boolean;
  pendingCount: number;
}) {
  const overrides = usePageMeta();
  const stickyBar = overrides?.stickyBar;

  if (stickyBar) {
    return <>{stickyBar}</>;
  }
  if (!routeLayout.showBottomNav || keyboardOpen) {
    return null;
  }
  return (
    <BottomNav activeTab={routeLayout.activeTab} pendingCount={pendingCount} />
  );
}

function AppShellInner({ children }: { children?: ReactNode }) {
  const { t } = usePreferences();
  const { user, profile } = useAuth();
  const { pathname } = useLocation();

  const [pendingCount, setPendingCount] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const routeLayout = resolveRouteLayout(pathname, t);

  // Always restore BottomNav when navigating across routes
  useEffect(() => {
    setKeyboardOpen(false);
  }, [pathname]);

  // Hide mobile BottomNav/FAB ONLY while an OS soft keyboard actually shrinks the viewport
  useEffect(() => {
    let settleTimer: number | null = null;
    let baseWidth = Math.round(window.visualViewport?.width ?? window.innerWidth);
    let baseHeight = Math.round(window.visualViewport?.height ?? window.innerHeight);

    function syncKeyboardVisibility() {
      const vv = window.visualViewport;
      const curW = Math.round(vv?.width ?? window.innerWidth);
      const curH = Math.round(vv?.height ?? window.innerHeight);

      if (Math.abs(curW - baseWidth) > 40) {
        baseWidth = curW;
        baseHeight = curH;
      } else if (curH > baseHeight) {
        baseHeight = curH;
      }

      const viewportShrunk = baseHeight - curH > 120;
      const inputFocused = isSoftKeyboardInputElement(document.activeElement);
      setKeyboardOpen(viewportShrunk && inputFocused);
    }

    function scheduleSync(delayMs: number) {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(syncKeyboardVisibility, delayMs);
    }

    function onFocusIn(e: FocusEvent) {
      if (!isSoftKeyboardInputElement(e.target)) {
        setKeyboardOpen(false);
        return;
      }
      scheduleSync(180);
    }

    function onFocusOut() {
      scheduleSync(90);
    }

    function onViewportChange() {
      syncKeyboardVisibility();
    }

    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('resize', onViewportChange);

    return () => {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
    };
  }, []);

  // Lightweight pending balance badge check (cached per 30s, never blocks route taps)
  useEffect(() => {
    let active = true;
    async function checkPending() {
      if (!supabase || !user) return;
      const { data } = await supabase
        .from('bookings')
        .select(
          'id, status, fare_type, rate, min_km, base_price, free_km, fixed_price, estimated_km, start_odo, end_odo, driver_charge, toll, parking, night_halt, other_charge, discount, gst_enabled, gst_rate, booking_status,journey_status,booking_fee,chargeable_distance,final_approved_fare,waiting_charges,extra_km_charges,discount_type,discount_value,payments(amount,adjusts_bill,allocation,category,transaction_status)',
        )
        .neq('status', 'cancelled')
        .neq('status', 'enquiry');
      if (!active || !data) return;
      let count = 0;
      for (const row of data as unknown as BookingWithRelations[]) {
        if (bookingBalance(row) > 0) count += 1;
      }
      setPendingCount(count);
    }
    const timer = window.setTimeout(() => {
      void checkPending();
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user]);

  return (
    <div
      data-app-shell
      data-testid="app-shell"
      className="relative flex h-dvh w-full overflow-hidden bg-[var(--bg)] text-[var(--text)] print:block print:h-auto print:overflow-visible print:bg-white print:text-black"
    >
      {/* 840px - 1199px: Navigation Rail */}
      <aside className="hidden h-full w-20 shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--surface)] px-2 py-4 min-[840px]:flex min-[1200px]:hidden print:hidden">
        <div className="flex w-full flex-col items-center gap-5">
          <Link
            to="/"
            aria-label="SafarBook Home"
            className="rounded-xl focus-visible:outline-2"
          >
            <BrandIcon className="h-11 w-11 shadow-xs ring-1 ring-[var(--accent)]/40" />
          </Link>
          <nav
            aria-label={t.controls.primaryNavAria}
            className="flex w-full flex-col gap-1.5"
          >
            {NAV_ITEMS.map(({ id, to, icon }) => {
              const active = routeLayout.activeTab === id;
              return (
                <NavLink
                  key={id}
                  to={to}
                  end={to === '/'}
                  className={`relative flex min-h-[54px] w-full flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon name={icon} size={20} />
                  <span className="max-w-full break-words text-center leading-tight">
                    {t.nav[id]}
                  </span>
                  {id === 'bills' && pendingCount > 0 ? (
                    <span
                      aria-label={`${pendingCount} pending`}
                      className="absolute top-2 right-3 h-2 w-2 rounded-full bg-[var(--accent)]"
                    />
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex w-full flex-col items-center gap-2.5">
          <Link
            to="/profile"
            aria-label={t.more.profileLink}
            className="rounded-full transition-transform active:scale-[0.98]"
          >
            <OwnerAvatar name={profile?.full_name} small />
          </Link>
          <PreferenceButtons layout="rail" />
        </div>
      </aside>

      {/* 1200px and up: Full Sidebar */}
      <aside className="hidden h-full w-64 shrink-0 flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-4 min-[1200px]:flex print:hidden">
        <div className="flex flex-col gap-5">
          <div className="space-y-1.5 border-b border-[var(--border)] px-1 pb-4">
            <BrandLogo className="h-9 w-auto" />
            <p className="break-words text-xs leading-snug font-medium text-[var(--text-muted)]">
              {profile?.business_name || t.appTagline}
            </p>
          </div>

          <Link
            to="/bookings/new"
            className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] shadow-xs transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)]"
          >
            <Icon name="plus" size={18} />
            <span>{t.fab.newBooking}</span>
          </Link>

          <nav
            aria-label={t.controls.primaryNavAria}
            className="flex flex-col gap-1.5"
          >
            {NAV_ITEMS.map(({ id, to, icon }) => {
              const active = routeLayout.activeTab === id;
              return (
                <NavLink
                  key={id}
                  to={to}
                  end={to === '/'}
                  className={`relative flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-semibold transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon name={icon} size={20} />
                    <span>{t.nav[id]}</span>
                  </span>
                  {id === 'bills' && pendingCount > 0 ? (
                    <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)] tabular-nums">
                      {pendingCount}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          {profile ? (
            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] hover:border-[var(--border-strong)]'
                }`
              }
            >
              <OwnerAvatar name={profile.full_name} small />
              <div className="min-w-0">
                <p className="break-words text-xs leading-snug font-bold">
                  {profile.full_name || t.more.profileLink}
                </p>
                <p className="break-words text-[11px] leading-snug text-[var(--text-muted)]">
                  {profile.business_name}
                </p>
              </div>
            </NavLink>
          ) : null}
          <PreferenceButtons layout="sidebar" />
        </div>
      </aside>

      {/* Main Column: Fixed Grid Header / PageContent / Nav-or-StickyBar */}
      <div className="grid h-full w-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden print:block print:h-auto print:overflow-visible">
        <ShellTopBar
          routeLayout={routeLayout}
          isHomeRoute={pathname === '/'}
        />

        <ShellPageContent showBottomNavRoute={routeLayout.showBottomNav}>
          <Suspense fallback={<LoadingState variant="list" />}>
            <PageTransition routeKey={pathname}>
              {children ?? <Outlet />}
            </PageTransition>
          </Suspense>
        </ShellPageContent>

        <ShellBottomDock
          routeLayout={routeLayout}
          keyboardOpen={keyboardOpen}
          pendingCount={pendingCount}
        />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  return (
    <PageLayoutProvider>
      <AppShellInner>{children}</AppShellInner>
    </PageLayoutProvider>
  );
}
