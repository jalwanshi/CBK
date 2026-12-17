import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { m, useReducedMotion } from 'motion/react';
import { BottomSheet } from '../components/BottomSheet';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { Icon } from '../components/Icon';
import { AnimatedNumber } from '../components/MotionPrimitives';
import { NotificationPromptCard } from '../components/NotificationPromptCard';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { Page } from '../components/Page';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { ErrorState, SkeletonCard } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePageLayout } from '../context/PageLayoutContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import {
  buildWhatsAppUrl,
  classifyBillCategory,
} from '../lib/billLinks';
import {
  bookingFullyPaid,
  resolveIndependentJourneyStatus,
} from '../lib/customerBalance';
import { formatTripDateSpan } from '../lib/dateRangeIst';
import {
  formatDateDDMMMYYYY,
  formatINR,
  toISTDateInput,
  toTelHref,
} from '../lib/format';
import {
  buildHomeSummary,
  computeBusinessOverviewStats,
  type OverviewPeriod,
  type PendingBookingEntry,
} from '../lib/homeSummary';
import { computeDashboardMetrics } from '../lib/financialReports';
import { checkAndNotifyOwnerReminders } from '../lib/notifications';
import { hasAnimatedOnce, markAnimatedOnce } from '../lib/motionOnce';
import {
  buildThreeDayReminderText,
  getThreeDayReminderCandidates,
  markPaymentReminderSentToday,
} from '../lib/paymentService';
import { supabase } from '../lib/supabase';
import type {
  BillRecord,
  BookingWithRelations,
  Expense,
  PaymentSummary,
  Vehicle,
} from '../types/database';

const HOME_BOOKING_SELECT =
  '*, booking_vehicles(*), vehicle:vehicles(id, name, reg_number, color, fuel_type), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)';

export function HomePage() {
  const { profile } = useAuth();
  const { lang, theme, t } = usePreferences();
  const { showToast } = useToast();
  const pageLayout = usePageLayout();
  const reduceMotion = useReducedMotion();
  const suvAnimatedRef = useRef(hasAnimatedOnce('home:hero:suv'));

  useEffect(() => {
    if (!suvAnimatedRef.current) {
      markAnimatedOnce('home:hero:suv');
    }
  }, []);

  const todayYmd = useMemo(() => toISTDateInput(), []);
  const [overviewPeriod, setOverviewPeriod] =
    useState<OverviewPeriod>('this_month');
  const [bookings, setBookings] = useState<BookingWithRelations[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [bills, setBills] = useState<
    Pick<BillRecord, 'status' | 'total_amount'>[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notifSheetOpen, setNotifSheetOpen] = useState(false);
  const [reminderRefreshTick, setReminderRefreshTick] = useState(0);

  // Pull-to-refresh touch tracking (safe at scrollY === 0)
  const pullStartYRef = useRef<number | null>(null);
  const [pullDist, setPullDist] = useState(0);

  // Quick Add payment & receipt modals on Pending Payments list
  const [payEntry, setPayEntry] = useState<PendingBookingEntry | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{
    booking: BookingWithRelations;
    payment: PaymentSummary;
    remaining: number;
  } | null>(null);

  const loadHome = useCallback(async (isRefresh = false) => {
    if (!supabase) return;
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [bRes, vRes, billRes, expRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(HOME_BOOKING_SELECT)
          .order('start_at', { ascending: true }),
        supabase.from('vehicles').select('*').order('name', { ascending: true }),
        supabase.from('bills').select('status, total_amount'),
        supabase.from('expenses').select('*'),
      ]);

      if (bRes.error) {
        setError(bRes.error.message);
      } else if (vRes.error) {
        setError(vRes.error.message);
      } else {
        setBookings((bRes.data ?? []) as unknown as BookingWithRelations[]);
        setVehicles((vRes.data ?? []) as Vehicle[]);
        setBills(
          (billRes.data ?? []) as Pick<BillRecord, 'status' | 'total_amount'>[],
        );
        setExpenses((expRes.data ?? []) as Expense[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHome(false);
  }, [loadHome]);

  const summary = useMemo(
    () => buildHomeSummary(bookings, vehicles, todayYmd, bills),
    [bookings, vehicles, todayYmd, bills],
  );

  const overviewStats = useMemo(
    () => computeBusinessOverviewStats(bookings, overviewPeriod, todayYmd),
    [bookings, overviewPeriod, todayYmd],
  );

  const dashMetrics = useMemo(
    () => computeDashboardMetrics({ bookings, vehicles, expenses, todayYmd }),
    [bookings, vehicles, expenses, todayYmd],
  );

  const reminderCandidates = useMemo(
    () => getThreeDayReminderCandidates(bookings, todayYmd),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, todayYmd, reminderRefreshTick],
  );

  const overdueEntriesCount = useMemo(
    () =>
      summary.pendingPaymentEntries.filter(
        (entry) =>
          classifyBillCategory({
            status: entry.booking.status,
            paid: entry.received,
            balance: entry.balance,
            startAt: entry.booking.start_at,
            endAt: entry.booking.end_at,
            todayYmd,
          }) === 'overdue',
      ).length,
    [summary.pendingPaymentEntries, todayYmd],
  );

  useEffect(() => {
    if (loading || error) return;
    void checkAndNotifyOwnerReminders({
      todayTripsCount: summary.todayTrips.length,
      overdueCount: overdueEntriesCount,
      overdueAmountText: formatINR(summary.totalPendingBalance),
      expiryCount: summary.expiryWarnings.length,
      todayYmd,
      lang,
    });
  }, [
    loading,
    error,
    summary.todayTrips.length,
    overdueEntriesCount,
    summary.totalPendingBalance,
    summary.expiryWarnings.length,
    todayYmd,
    lang,
  ]);

  const activeVehicleCount = useMemo(
    () => vehicles.filter((v) => v.active).length,
    [vehicles],
  );

  const businessName =
    profile?.business_name?.trim() || profile?.full_name?.trim() || t.appName;
  const ownerGreetingName = profile?.full_name?.trim() || businessName;
  const isDark = theme === 'dark';
  const heroBgSrc = isDark
    ? '/brand/generated/home-hero-dark.jpg'
    : '/brand/generated/home-hero-light.jpg';
  const todayDateDisplay = useMemo(() => {
    const weekday = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(`${todayYmd}T12:00:00+05:30`));
    return `${formatDateDDMMMYYYY(todayYmd)}, ${weekday}`;
  }, [todayYmd, lang]);

  const featuredTodayBooking =
    summary.ongoingTrips[0] ?? summary.todayTrips[0] ?? null;
  const featuredJourneyStatus = featuredTodayBooking
    ? resolveIndependentJourneyStatus(featuredTodayBooking)
    : null;
  const activeTripsCount =
    dashMetrics.activeJourneysCount + dashMetrics.upcomingJourneysCount;

  const totalAlertsCount =
    summary.pendingPaymentEntries.length +
    summary.todayTrips.length +
    summary.expiryWarnings.length;

  const topActions = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setNotifSheetOpen(true)}
        aria-label={
          totalAlertsCount > 0
            ? `${t.settings.notifications.sheetTitle} (${totalAlertsCount})`
            : t.settings.notifications.sheetTitle
        }
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] transition-transform active:scale-[0.97] hover:border-[var(--accent)]"
      >
        <Icon name="bell" size={18} />
        {totalAlertsCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] leading-none font-extrabold text-[var(--on-accent)] ring-2 ring-[var(--surface-sunken)] tabular-nums"
          >
            {totalAlertsCount > 9 ? '9+' : totalAlertsCount}
          </span>
        ) : null}
      </button>
      <Link
        to="/profile"
        aria-label={t.more.profileLink}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] transition-transform active:scale-[0.97] hover:border-[var(--accent)]"
      >
        <Icon name="user" size={18} />
      </Link>
    </div>
  );

  return (
    <Page
      title={t.pages.home.title}
      actions={topActions}
      className="flex flex-1 flex-col"
    >
      <div
        onTouchStart={(e) => {
          const top = pageLayout?.scrollRef.current?.scrollTop ?? 0;
          if (top <= 2) pullStartYRef.current = e.touches[0].clientY;
        }}
        onTouchMove={(e) => {
          if (pullStartYRef.current === null) return;
          const top = pageLayout?.scrollRef.current?.scrollTop ?? 0;
          const delta = e.touches[0].clientY - pullStartYRef.current;
          if (delta > 18 && top <= 2) {
            setPullDist(Math.min(72, Math.round(delta * 0.45)));
          }
        }}
        onTouchEnd={() => {
          if (pullDist >= 48) void loadHome(true);
          pullStartYRef.current = null;
          setPullDist(0);
        }}
        className="flex flex-1 flex-col justify-start gap-4 sm:gap-5 min-[840px]:flex-none min-[840px]:justify-start"
      >
        {pullDist > 12 || refreshing ? (
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
            <Icon
              name="refresh"
              size={16}
              className={refreshing ? 'animate-spin text-[var(--accent)]' : ''}
            />
            <span>{refreshing ? t.states.loading : 'Pull to refresh'}</span>
          </div>
        ) : null}

        {/* 1. Scenic Hero Banner */}
        <section
          className={`relative -mx-[var(--page-px)] -mt-[var(--space-4)] overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-[var(--radius-xl)] sm:border sm:border-[var(--border)] ${
            isDark ? 'bg-[#071426]' : 'bg-[#F5F7FB]'
          }`}
        >
          {/* Theme-matched Mountain Highway Image */}
          <img
            src={heroBgSrc}
            alt=""
            width={isDark ? 935 : 1024}
            height={isDark ? 1024 : 935}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85 select-none"
          />

          {/* Subtle golden horizon rim + smooth bottom fade into background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_88%_34%,rgba(221,170,69,0.22),transparent_58%)]"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isDark
                ? 'bg-gradient-to-r from-[#071426]/95 via-[#071426]/80 via-55% to-transparent'
                : 'bg-gradient-to-r from-[#F5F7FB]/96 via-[#F5F7FB]/82 via-55% to-transparent'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--bg)] to-transparent sm:hidden"
          />

          {/* White SUV Cutout */}
          <m.img
            src="/brand/generated/hero-suv.webp"
            alt="Fleet SUV"
            width={1920}
            height={819}
            initial={
              reduceMotion || suvAnimatedRef.current
                ? false
                : { opacity: 0, x: 14 }
            }
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => {
              suvAnimatedRef.current = true;
            }}
            className="pointer-events-none absolute right-0 bottom-1.5 z-10 w-[47%] max-w-[230px] object-contain object-bottom drop-shadow-[0_12px_22px_rgba(6,17,33,0.48)] select-none sm:right-4 sm:bottom-0 sm:w-[40%] sm:max-w-[300px]"
          />

          {/* Left Content Stack */}
          <div className="relative z-20 max-w-[65%] space-y-1.5 px-[var(--page-px)] py-4 sm:max-w-[58%] sm:px-6 sm:py-6">
            <p className="inline-flex items-center gap-1.5 text-[clamp(0.75rem,3vw,0.875rem)] font-bold text-[#9A6708] tabular-nums dark:text-[var(--accent)]">
              <Icon name="calendar" size={16} />
              <span>{todayDateDisplay}</span>
            </p>

            <h2
              className={`font-heading text-[clamp(1.1875rem,4.8vw,1.875rem)] leading-tight font-extrabold break-words ${
                isDark ? 'text-white' : 'text-[#0B1F3A]'
              }`}
            >
              {t.home.welcomePrefix},{' '}
              <span className="text-[#9A6708] dark:text-[#F4C76A]">
                {ownerGreetingName}
              </span>
            </h2>

            <p
              className={`text-[clamp(0.75rem,3.1vw,0.9375rem)] leading-snug break-words ${
                isDark ? 'text-slate-200' : 'text-[#334155]'
              }`}
            >
              {t.home.heroSubtitle}
            </p>

            <div className="pt-1.5">
              <Link
                to="/bookings/new"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-[clamp(0.8125rem,3.3vw,0.9375rem)] font-bold text-[var(--on-accent)] shadow-[var(--shadow-md)] transition-transform active:scale-[0.97] hover:bg-[var(--accent-hover)]"
              >
                <span>{t.home.newBookingCta}</span>
                <Icon name="arrowRight" size={16} />
              </Link>
            </div>
          </div>
        </section>

        <OfflineSyncBanner onSynced={() => void loadHome(true)} />

        {loading ? (
          <div className="space-y-3">
            <SkeletonCard lines={3} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
              <SkeletonCard lines={1} />
            </div>
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadHome(false)} />
        ) : (
          <>
            {/* 2. Overview Card */}
            <section
              className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
              style={{ boxShadow: 'var(--shadow-md)' }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_92%_4%,rgba(221,170,69,0.16),transparent_56%)]"
              />

              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[#9A6708] dark:text-[var(--accent)]">
                      <Icon name="barChart" size={18} />
                    </span>
                    <h2 className="font-heading text-[clamp(0.9375rem,3.8vw,1.125rem)] leading-tight font-bold break-words text-[var(--text)]">
                      {t.home.overviewShortTitle}
                    </h2>
                  </div>

                  <select
                    aria-label={t.home.businessOverviewTitle}
                    value={overviewPeriod}
                    onChange={(e) =>
                      setOverviewPeriod(e.target.value as OverviewPeriod)
                    }
                    className="min-h-[44px] max-w-[52%] shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 text-base font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none sm:max-w-full sm:px-3"
                  >
                    <option value="this_month">
                      {t.home.overviewPeriodThisMonth}
                    </option>
                    <option value="last_30_days">
                      {t.home.overviewPeriodLast30Days}
                    </option>
                    <option value="all_time">
                      {t.home.overviewPeriodAllTime}
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[var(--border)]/65 pt-2">
                  <Link
                    to="/bookings"
                    className="flex min-w-0 flex-col items-start gap-1 pr-2 transition-opacity hover:opacity-85 sm:px-3 sm:first:pl-0"
                  >
                    <Icon
                      name="calendar"
                      size={20}
                      className="shrink-0 text-[#9A6708] dark:text-[var(--accent)]"
                    />
                    <p className="font-heading text-[clamp(1rem,4.4vw,1.375rem)] leading-tight font-extrabold text-[var(--text)] tabular-nums">
                      {overviewStats.totalBookings}
                    </p>
                    <p className="text-[clamp(0.6875rem,2.6vw,0.8125rem)] leading-tight font-medium break-words text-[var(--text-muted)]">
                      {t.home.totalBookingsLabel}
                    </p>
                  </Link>

                  <Link
                    to="/bookings"
                    className="flex min-w-0 flex-col items-start gap-1 px-2.5 transition-opacity hover:opacity-85 sm:px-4"
                  >
                    <Icon
                      name="car"
                      size={20}
                      className="shrink-0 text-[#9A6708] dark:text-[var(--accent)]"
                    />
                    <p className="font-heading text-[clamp(1rem,4.4vw,1.375rem)] leading-tight font-extrabold text-[var(--text)] tabular-nums">
                      {activeTripsCount}
                    </p>
                    <p className="text-[clamp(0.6875rem,2.6vw,0.8125rem)] leading-tight font-medium break-words text-[var(--text-muted)]">
                      {t.home.activeTripsLabel}
                    </p>
                  </Link>

                  <Link
                    to="/accounts"
                    className="flex min-w-0 flex-col items-start gap-1 pl-2.5 transition-opacity hover:opacity-85 sm:px-4 sm:last:pr-0"
                  >
                    <Icon
                      name="wallet"
                      size={20}
                      className="shrink-0 text-[#9A6708] dark:text-[var(--accent)]"
                    />
                    <p className="font-heading text-[clamp(1rem,4.4vw,1.375rem)] leading-tight font-extrabold break-words text-[var(--text)] tabular-nums">
                      <AnimatedNumber
                        value={overviewStats.totalEarnings}
                        format={formatINR}
                        animationKey={`home:earn:${overviewPeriod}`}
                      />
                    </p>
                    <p className="text-[clamp(0.6875rem,2.6vw,0.8125rem)] leading-tight font-medium break-words text-[var(--text-muted)]">
                      {t.home.revenueShortLabel}
                    </p>
                  </Link>
                </div>
              </div>
            </section>

            {/* 3. 2x2 Quick Action Cards */}
            <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              <Link
                to="/bookings/new"
                className="flex min-h-[58px] items-center justify-between gap-1.5 rounded-2xl border border-[#DDAA45] bg-gradient-to-r from-[#F9E7B2] via-[#F4C76A] to-[#DDAA45] px-3 py-2.5 text-[clamp(0.75rem,3.2vw,0.875rem)] font-bold text-[#0B1F3A] shadow-[var(--shadow-sm)] transition-transform active:scale-[0.97] sm:min-h-[60px] sm:px-3.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="calendarCheck" size={20} className="shrink-0" />
                  <span className="leading-snug break-words">{t.fab.newBooking}</span>
                </span>
                <Icon name="arrowRight" size={16} className="shrink-0" />
              </Link>

              <Link
                to="/bookings?status=pending"
                className="flex min-h-[58px] items-center justify-between gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[clamp(0.75rem,3.2vw,0.875rem)] font-bold text-[var(--text)] shadow-[var(--shadow-sm)] transition active:scale-[0.97] hover:border-[var(--accent)] sm:min-h-[60px] sm:px-3.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="creditCard" size={20} className="shrink-0 text-[var(--text)]" />
                  <span className="leading-snug break-words">{t.fab.addPayment}</span>
                </span>
                <Icon
                  name="chevronRight"
                  size={16}
                  className="shrink-0 text-[var(--text-muted)]"
                />
              </Link>

              <Link
                to="/vehicles"
                className="flex min-h-[58px] items-center justify-between gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[clamp(0.75rem,3.2vw,0.875rem)] font-bold text-[var(--text)] shadow-[var(--shadow-sm)] transition active:scale-[0.97] hover:border-[var(--accent)] sm:min-h-[60px] sm:px-3.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="car" size={20} className="shrink-0 text-[var(--text)]" />
                  <span className="leading-snug break-words">{t.fab.addVehicle}</span>
                </span>
                <Icon
                  name="chevronRight"
                  size={16}
                  className="shrink-0 text-[var(--text-muted)]"
                />
              </Link>

              <Link
                to="/bookings"
                className="flex min-h-[58px] items-center justify-between gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[clamp(0.75rem,3.2vw,0.875rem)] font-bold text-[var(--text)] shadow-[var(--shadow-sm)] transition active:scale-[0.97] hover:border-[var(--accent)] sm:min-h-[60px] sm:px-3.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="bookings" size={20} className="shrink-0 text-[var(--text)]" />
                  <span className="leading-snug break-words">{t.home.allBookingsShortcut}</span>
                </span>
                <Icon
                  name="chevronRight"
                  size={16}
                  className="shrink-0 text-[var(--text-muted)]"
                />
              </Link>
            </section>

            {/* 4. Today's Booking Summary Row */}
            <section>
              <Link
                to={featuredTodayBooking ? `/bookings/${featuredTodayBooking.id}` : '/bookings'}
                className="flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 shadow-[var(--shadow-sm)] transition hover:border-[var(--accent)] active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[#9A6708] dark:text-[var(--accent)]">
                    <Icon name="car" size={20} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-heading text-sm leading-tight font-bold text-[var(--text)]">
                      {t.home.todayBookingTitle}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)] tabular-nums">
                      {featuredTodayBooking
                        ? [
                            featuredTodayBooking.customer?.name,
                            [
                              featuredTodayBooking.pickup,
                              featuredTodayBooking.drop_place,
                            ]
                              .filter(Boolean)
                              .join(' → '),
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : t.home.noTodayTrips}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {featuredTodayBooking && featuredJourneyStatus ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--success)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
                      <span>
                        {featuredJourneyStatus === 'in_progress'
                          ? t.bookingV3.statuses.journey.in_progress
                          : t.bookingV3.statuses.operational.upcoming}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-sunken)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                      0
                    </span>
                  )}
                  <Icon
                    name="chevronRight"
                    size={16}
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                </div>
              </Link>
            </section>

            {/* Add first vehicle hint */}
            {activeVehicleCount === 0 ? (
              <section className="flex flex-col gap-3 rounded-[var(--radius-xl)] border border-[var(--accent)]/50 bg-[var(--accent-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)]">
                    <Icon name="car" size={24} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[var(--text)]">
                      {t.home.addVehicleHintTitle}
                    </h2>
                    <p className="text-sm text-[var(--text-muted)]">
                      {t.home.addVehicleHintDesc}
                    </p>
                  </div>
                </div>
                <Link
                  to="/vehicles"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)]"
                >
                  {t.home.goToVehicles}
                </Link>
              </section>
            ) : null}
          </>
        )}

        {payEntry ? (
          <RecordPaymentModal
            open={Boolean(payEntry)}
            booking={payEntry.booking}
            onClose={() => setPayEntry(null)}
            onSaved={(savedPay, queued) => {
              const targetBooking = payEntry.booking;
              const nextRemaining = Math.max(
                0,
                payEntry.balance - Number(savedPay.amount ?? 0),
              );
              setPayEntry(null);
              if (!queued) {
                setReceiptInfo({
                  booking: targetBooking,
                  payment: savedPay,
                  remaining: nextRemaining,
                });
              } else {
                showToast({ message: t.bookingV3.sync.pendingBanner });
              }
              void loadHome(true);
            }}
          />
        ) : null}

        <PaymentReceiptModal
          open={Boolean(receiptInfo)}
          booking={receiptInfo?.booking ?? null}
          payment={receiptInfo?.payment ?? null}
          businessName={businessName}
          remainingBalance={receiptInfo?.remaining ?? 0}
          onClose={() => setReceiptInfo(null)}
        />

        {/* All Notifications Sheet */}
        <BottomSheet
          open={notifSheetOpen}
          title={
            totalAlertsCount > 0
              ? `${t.settings.notifications.sheetTitle} (${totalAlertsCount})`
              : t.settings.notifications.sheetTitle
          }
          onClose={() => setNotifSheetOpen(false)}
          size="lg"
        >
          <div className="space-y-5">
            <NotificationPromptCard
              onGranted={() => {
                void checkAndNotifyOwnerReminders({
                  todayTripsCount: summary.todayTrips.length,
                  overdueCount: overdueEntriesCount,
                  overdueAmountText: formatINR(summary.totalPendingBalance),
                  expiryCount: summary.expiryWarnings.length,
                  todayYmd,
                  lang,
                });
              }}
            />

            {totalAlertsCount === 0 && reminderCandidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--success)]/35 bg-[var(--success-soft)] px-4 py-6 text-center">
                <Icon
                  name="checkCircle"
                  size={24}
                  className="text-[var(--success)]"
                />
                <p className="text-sm font-semibold text-[var(--success)]">
                  {t.settings.notifications.allClearText}
                </p>
              </div>
            ) : (
              <>
                {reminderCandidates.length > 0 ? (
                  <section className="space-y-2.5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--warning)]">
                      <Icon name="bell" size={16} />
                      <span>
                        {t.bookingV3.actions.sendReminderWhatsApp} ({reminderCandidates.length})
                      </span>
                    </h3>
                    <div className="space-y-2">
                      {reminderCandidates.map(({ booking: rb, balance }) => {
                        const msg = buildThreeDayReminderText({
                          businessName,
                          booking: rb,
                          balanceDue: balance,
                          upiId: profile?.upi_id,
                        });
                        return (
                          <div
                            key={rb.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/35 bg-[var(--warning-soft)]/50 px-3 py-2.5 text-xs"
                          >
                            <Link
                              to={`/bookings/${rb.id}`}
                              onClick={() => setNotifSheetOpen(false)}
                              className="min-w-0 flex-1"
                            >
                              <p className="break-words font-bold text-[var(--text)]">
                                {rb.customer?.name ?? '—'}
                              </p>
                              <p className="text-[11px] text-[var(--warning)] tabular-nums">
                                {formatINR(balance)}
                                {rb.payment_due_date
                                  ? ` · Due ${formatDateDDMMMYYYY(rb.payment_due_date)}`
                                  : ''}
                              </p>
                            </Link>
                            {rb.customer?.phone ? (
                              <a
                                href={buildWhatsAppUrl(rb.customer.phone, msg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  markPaymentReminderSentToday(rb.id, todayYmd);
                                  setReminderRefreshTick((c) => c + 1);
                                }}
                                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-[var(--success)] px-3 font-bold text-[var(--on-success)]"
                              >
                                <Icon name="message" size={16} />
                                <span>{t.bill.whatsappButton}</span>
                              </a>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {summary.pendingPaymentEntries.length > 0 ? (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
                        <Icon
                          name="hourglass"
                          size={16}
                          className="text-[var(--warning)]"
                        />
                        <span>
                          {t.home.pendingPaymentsTitle} (
                          {summary.pendingPaymentEntries.length})
                        </span>
                      </h3>
                      <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--warning)] tabular-nums">
                        {formatINR(summary.totalPendingBalance)}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {summary.pendingPaymentEntries.map((entry) => {
                        const b = entry.booking;
                        const telHref = toTelHref(b.customer?.phone);
                        const isOverdue =
                          classifyBillCategory({
                            status: b.status,
                            paid: entry.received,
                            balance: entry.balance,
                            startAt: b.start_at,
                            endAt: b.end_at,
                            todayYmd,
                          }) === 'overdue';

                        return (
                          <article
                            key={b.id}
                            className={`space-y-2.5 rounded-xl border p-3.5 ${
                              isOverdue
                                ? 'border-[var(--danger)]/40 bg-[var(--danger-soft)]/45'
                                : 'border-[var(--border)] bg-[var(--surface-sunken)]/70'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Link
                                    to={`/bookings/${b.id}`}
                                    onClick={() => setNotifSheetOpen(false)}
                                    className="break-words text-sm leading-snug font-bold text-[var(--text)] hover:underline"
                                  >
                                    {b.customer?.name ?? '—'}
                                  </Link>
                                  {isOverdue ? (
                                    <span className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--danger)]">
                                      {t.settings.notifications.overdueTag}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                                  {b.vehicle?.name ?? '—'} · {b.pickup}
                                  {b.drop_place ? ` → ${b.drop_place}` : ''}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                                  {formatTripDateSpan(b.start_at, b.end_at)}
                                </p>
                              </div>

                              <div className="shrink-0 text-right tabular-nums">
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  {t.bookings.balanceLabel}
                                </p>
                                <p
                                  className={`text-sm font-extrabold ${
                                    isOverdue
                                      ? 'text-[var(--danger)]'
                                      : 'text-[var(--warning)]'
                                  }`}
                                >
                                  {formatINR(entry.balance)}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifSheetOpen(false);
                                  setPayEntry(entry);
                                }}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)] transition active:scale-[0.97]"
                              >
                                <Icon name="wallet" size={16} />
                                <span>{t.home.addPaymentCta}</span>
                              </button>
                              {telHref ? (
                                <a
                                  href={telHref}
                                  aria-label={`${t.customers.callButton} ${b.customer?.name ?? ''}`}
                                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)]"
                                >
                                  <Icon name="phone" size={16} />
                                </a>
                              ) : null}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {summary.todayTrips.length > 0 ? (
                  <section className="space-y-2.5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
                      <Icon
                        name="route"
                        size={16}
                        className="text-[var(--accent)]"
                      />
                      <span>
                        {t.home.todayTitle} ({summary.todayTrips.length})
                      </span>
                    </h3>
                    <div className="space-y-2">
                      {summary.todayTrips.map((b) => (
                        <Link
                          key={b.id}
                          to={`/bookings/${b.id}`}
                          onClick={() => setNotifSheetOpen(false)}
                          className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/70 p-3 text-sm transition hover:border-[var(--accent)]"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="break-words leading-snug font-bold text-[var(--text)]">
                              {b.customer?.name ?? '—'}
                            </p>
                            <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                              {b.vehicle?.name ?? '—'} · {b.pickup}
                              {b.drop_place ? ` → ${b.drop_place}` : ''}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums">
                              {formatTripDateSpan(b.start_at, b.end_at)}
                            </p>
                          </div>
                          <BookingStatusBadge
                            status={b.status}
                            fullyPaid={bookingFullyPaid(b)}
                          />
                        </Link>
                      ))}
                    </div>
                  </section>
                ) : null}

                {summary.expiryWarnings.length > 0 ? (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--warning)]">
                        <Icon name="shield" size={16} />
                        <span>
                          {t.home.expiryTitle} ({summary.expiryWarnings.length})
                        </span>
                      </h3>
                      <Link
                        to="/vehicles"
                        onClick={() => setNotifSheetOpen(false)}
                        className="text-xs font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
                      >
                        {t.home.manageVehiclesLink}
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {summary.expiryWarnings.map((w) => {
                        const badgeText =
                          w.daysRemaining < 0
                            ? t.home.expiredAgo.replace(
                                '{days}',
                                String(Math.abs(w.daysRemaining)),
                              )
                            : w.daysRemaining === 0
                              ? t.home.expiresToday
                              : t.home.expiresIn.replace(
                                  '{days}',
                                  String(w.daysRemaining),
                                );
                        const isOverdue = w.daysRemaining <= 0;

                        return (
                          <Link
                            key={`${w.vehicleId}-${w.docType}`}
                            to="/vehicles"
                            onClick={() => setNotifSheetOpen(false)}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/70 p-3 text-sm transition hover:border-[var(--accent)]"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{ backgroundColor: w.vehicleColor }}
                              />
                              <div className="min-w-0">
                                <p className="break-words leading-snug font-semibold text-[var(--text)]">
                                  {w.vehicleName} ({w.regNumber}) ·{' '}
                                  {t.home.docTypes[w.docType]}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                                  {formatDateDDMMMYYYY(w.expiryDate)}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                isOverdue
                                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                  : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                              }`}
                            >
                              {badgeText}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ) : null}
              </>
            )}

            <Link
              to="/settings"
              onClick={() => setNotifSheetOpen(false)}
              className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
            >
              <span className="flex items-center gap-2">
                <Icon name="bell" size={16} className="text-[var(--accent)]" />
                <span>{t.settings.notifications.manageAlertsLink}</span>
              </span>
              <Icon
                name="chevronRight"
                size={16}
                className="text-[var(--text-muted)]"
              />
            </Link>
          </div>
        </BottomSheet>
      </div>
    </Page>
  );
}
