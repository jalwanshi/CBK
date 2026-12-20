import './dashboard.css';
import { AccessBanner } from '../components/Access';
import { lifecycle } from '../i18n/translations';
import { addDaysYmd, weekdayIndexOfYmd } from '../lib/calendarUtils';
import { pushReady, syncPush } from '../lib/webPush';
import { BookingVehiclePhoto } from '../components/VehiclePhoto';
import { mobileText } from '../i18n/translations';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { StartTripModal } from '../components/StartTripModal';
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
import { buildWhatsAppUrl, classifyBillCategory } from '../lib/billLinks';
import { bookingFullyPaid, bookingBalance } from '../lib/customerBalance';
import { formatTripDateSpan } from '../lib/dateRangeIst';
import {
  formatDateDDMMMYYYY,
  formatINR,
  formatTimeIST,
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
  '*, booking_vehicles(*), vehicle:vehicles(id, name, reg_number, color, fuel_type, photo_path), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)';

export function HomePage() {
  const { profile, user } = useAuth();
  const { lang, t, theme } = usePreferences();
  const { showToast } = useToast();
  const pageLayout = usePageLayout();
  const [starting, setStarting] = useState<BookingWithRelations | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const todayYmd = toISTDateInput(new Date(clock));
  useEffect(() => {
    const refresh = () => setClock(Date.now());
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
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
        supabase
          .from('vehicles')
          .select('*')
          .order('name', { ascending: true }),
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
  }, [loadHome, todayYmd]);

  const summary = useMemo(() => {
    const result = buildHomeSummary(
      bookings.filter((b) => !b.archived_at && b.status !== 'enquiry'),
      vehicles,
      todayYmd,
      bills,
    );
    const pendingPaymentEntries = result.pendingPaymentEntries.filter(
      (x) => x.booking.status === 'completed',
    );
    const sum = (rows: typeof pendingPaymentEntries) =>
      rows.reduce((n, x) => n + Math.round(x.balance * 100), 0) / 100;
    return {
      ...result,
      pendingPaymentEntries,
      totalPendingBalance: sum(pendingPaymentEntries),
      upcoming: sum(
        result.pendingPaymentEntries.filter(
          (x) => x.booking.status !== 'completed',
        ),
      ),
    };
  }, [bookings, vehicles, todayYmd, bills]);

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

  useEffect(() => {
    if (loading || error) return;
    let cancelled = false;
    void syncPush(lang).then(() => {
      if (cancelled || pushReady(user?.id ?? '')) return;
      void checkAndNotifyOwnerReminders({
        todayTripsCount: summary.todayTrips.length,
        overdueCount: 0, // OwnerSession handles the three-day payment reminder.
        overdueAmountText: formatINR(summary.totalPendingBalance),
        expiryCount: summary.expiryWarnings.length,
        todayYmd,
        lang,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [
    loading,
    error,
    user?.id,
    summary.todayTrips.length,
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
  const ui = mobileText(lang);
  const todayDateDisplay = useMemo(() => {
    const weekday = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(`${todayYmd}T12:00:00+05:30`));
    return `${formatDateDDMMMYYYY(todayYmd)}, ${weekday}`;
  }, [todayYmd, lang]);

  const visibleTrips = [
    ...summary.ongoingTrips,
    ...bookings
      .filter(
        (b) =>
          !b.archived_at &&
          b.status === 'confirmed' &&
          b.booking_status !== 'draft' &&
          b.journey_status !== 'completed' &&
          (toISTDateInput(b.start_at) >= todayYmd ||
            (b.end_at && toISTDateInput(b.end_at) >= todayYmd)),
      )
      .sort((a, b) => a.start_at.localeCompare(b.start_at)),
  ].slice(0, 3);
  const lead = visibleTrips[0];
  const remaining = lead
    ? Math.ceil((Date.parse(lead.start_at) - clock) / 60000)
    : 0;
  const days = Array.from({ length: 7 }, (_, idx) => addDaysYmd(todayYmd, idx));
  const marked = new Set(
    bookings
      .filter(
        (b) =>
          !b.archived_at &&
          b.booking_status === 'confirmed' &&
          b.status !== 'cancelled',
      )
      .map((b) => toISTDateInput(b.start_at)),
  );
  const phone = toTelHref(lead?.customer?.phone);
  const activeTripsCount = dashMetrics.activeJourneysCount;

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
      <AccessBanner />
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
        className="sb-dash flex flex-1 flex-col justify-start gap-4 sm:gap-5 min-[840px]:flex-none min-[840px]:justify-start"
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

        <section
          className="sb-scenic"
          style={{
            backgroundImage: `linear-gradient(90deg,#071b34 0%,#0b213ee6 32%,#0b213e40 72%, transparent),url(/brand/generated/home-hero-${theme}.jpg)`,
          }}
        >
          <img
            src="/brand/generated/hero-suv.webp"
            alt=""
            fetchPriority="high"
          />
          <Link to="/calendar" className="sb-date">
            <Icon name="calendar" size={16} />
            {todayDateDisplay}
          </Link>
          <h1 title={businessName}>{businessName}</h1>
          <Link className="sb-create" to="/bookings/new">
            <Icon name="calendarCheck" size={18} />
            {t.fab.newBooking}
            <Icon name="arrowRight" size={16} />
          </Link>
        </section>
        <div className="sb-shortcuts">
          <Link to="/bookings">
            <span>
              <Icon name="bookings" />
            </span>
            {t.home.allBookingsShortcut}
          </Link>
          <Link to="/bookings">
            <span>
              <Icon name="wallet" />
            </span>
            {t.fab.addPayment}
          </Link>
          <Link to="/vehicles">
            <span>
              <Icon name="car" />
            </span>
            {t.vehicles.title}
          </Link>
          <Link to="/bills">
            <span>
              <Icon name="bills" />
            </span>
            {t.bill.billsList.title}
          </Link>
        </div>
        <div className="sb-week-title">
          <h2>
            {lang === 'hi'
              ? 'अगले 7 दिन'
              : lang === 'hinglish'
                ? 'Agle 7 din'
                : 'Next 7 days'}
          </h2>
          <Link to="/calendar">
            {t.nav.calendar}
            <Icon name="chevronRight" size={16} />
          </Link>
        </div>
        <nav aria-label={t.nav.calendar} className="week-strip">
          {days.map((day) => (
            <Link
              key={day}
              to={'/calendar?day=' + day}
              aria-current={day === todayYmd ? 'date' : undefined}
              aria-label={formatDateDDMMMYYYY(day)}
              data-booked={marked.has(day)}
            >
              <span>{t.calendar.weekdaysShort[weekdayIndexOfYmd(day)]}</span>
              <b>{day.slice(-2)}</b>
            </Link>
          ))}
        </nav>
        <OfflineSyncBanner onSynced={() => void loadHome(true)} />

        {loading ? (
          <div className="desk-grid" aria-busy="true">
            <div className="grid gap-3">
              <SkeletonCard lines={5} className="min-h-[250px]" />
              <SkeletonCard lines={1} />
            </div>
            <SkeletonCard lines={4} className="min-h-[160px]" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadHome(false)} />
        ) : (
          <>
            <div className="desk-grid">
              <div className="itinerary">
                {lead ? (
                  <article
                    className="ticket-main"
                    data-active={lead.status === 'ongoing'}
                  >
                    <header>
                      <strong>
                        <i />
                        {lead.status === 'ongoing' ? ui('active') : ui('trip')}
                        {lead.status === 'confirmed' &&
                          remaining > 0 &&
                          remaining <= 180 && (
                            <small className="eta-chip">
                              {remaining}{' '}
                              {lang === 'hi'
                                ? 'मिनट में'
                                : lang === 'hinglish'
                                  ? 'min mein'
                                  : 'min left'}
                            </small>
                          )}
                      </strong>
                      <Link to="/bookings">
                        {t.home.allBookingsShortcut}
                        <Icon name="chevronRight" size={16} />
                      </Link>
                    </header>
                    <Link className="route-split" to={'/bookings/' + lead.id}>
                      <time>
                        <b>{formatTimeIST(lead.start_at).split(' ')[0]}</b>
                        <span>
                          {formatTimeIST(lead.start_at).split(' ')[1]}
                        </span>
                        <small>
                          {toISTDateInput(lead.start_at) === todayYmd
                            ? ui('today')
                            : formatDateDDMMMYYYY(lead.start_at)}
                        </small>
                      </time>
                      <div className="stop-list">
                        <strong>{lead.pickup}</strong>
                        <strong>{lead.drop_place || '—'}</strong>
                      </div>
                    </Link>
                    <div className="passenger">
                      <span>
                        <Icon name="user" size={16} />
                        {lead.customer?.name}
                      </span>
                      <span className="lead-car">
                        <BookingVehiclePhoto vehicle={lead.vehicle} />
                        <span>
                          {lead.vehicle?.name}
                          <small>{lead.vehicle?.reg_number}</small>
                        </span>
                      </span>
                    </div>
                    <div className="fare-line">
                      <span>{ui('balance')}</span>
                      <b>{formatINR(bookingBalance(lead))}</b>
                    </div>
                    <footer>
                      {lead.status === 'confirmed' ? (
                        <button type="button" onClick={() => setStarting(lead)}>
                          <Icon name="play" size={18} />
                          {t.bookings.startTripButton}
                        </button>
                      ) : (
                        <Link to={'/bookings/' + lead.id}>
                          {t.calendar.openBooking}
                          <Icon name="arrowRight" size={18} />
                        </Link>
                      )}
                      {phone && (
                        <a href={phone} aria-label={t.customers.callButton}>
                          <Icon name="phone" size={20} />
                        </a>
                      )}
                    </footer>
                  </article>
                ) : (
                  <Link className="sb-no-trip" to="/calendar">
                    <span>
                      <Icon name="route" size={24} />
                    </span>
                    <strong>{t.home.noTodayTrips}</strong>
                    <Icon name="chevronRight" size={18} />
                  </Link>
                )}
              </div>
              <section className="money-panel">
                <header>
                  <h2>{ui('money')}</h2>
                  <label>
                    <select
                      aria-label={t.home.businessOverviewTitle}
                      value={overviewPeriod}
                      onChange={(e) =>
                        setOverviewPeriod(e.target.value as OverviewPeriod)
                      }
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
                    <Icon name="chevronDown" size={16} />
                  </label>
                </header>
                <div className="money-pair">
                  <Link className="journey-copy" to="/accounts">
                    {t.home.revenueShortLabel}
                    <strong>
                      <AnimatedNumber
                        value={overviewStats.totalEarnings}
                        format={formatINR}
                        animationKey="home:earn"
                      />
                    </strong>
                  </Link>
                  <Link to="/bookings?status=pending">
                    {t.home.pendingBalanceLabel} ·{' '}
                    {t.home.overviewPeriodAllTime}
                    <strong>{formatINR(summary.totalPendingBalance)}</strong>
                  </Link>
                </div>
                {summary.upcoming > 0 && (
                  <Link className="archive-link" to="/bookings">
                    {lifecycle(lang).upcoming} · {formatINR(summary.upcoming)}
                  </Link>
                )}
                <div className="stat-pair">
                  <Link to="/bookings">
                    {t.home.totalBookingsLabel}
                    <b>{overviewStats.totalBookings}</b>
                  </Link>
                  <Link to="/bookings">
                    {t.home.activeTripsLabel}
                    <b>{activeTripsCount}</b>
                  </Link>
                </div>
              </section>
              {visibleTrips.length > 1 && (
                <section className="later">
                  <h2>{ui('upNext')}</h2>
                  {visibleTrips.slice(1).map((b) => (
                    <Link to={'/bookings/' + b.id} key={b.id}>
                      <time>
                        {formatTimeIST(b.start_at)}
                        <small>{formatDateDDMMMYYYY(b.start_at)}</small>
                      </time>
                      <b>
                        {b.pickup} → {b.drop_place}
                      </b>
                      <Icon name="chevronRight" size={18} />
                    </Link>
                  ))}
                </section>
              )}
            </div>
            <StartTripModal
              booking={starting}
              onClose={() => setStarting(null)}
              onStarted={(update) => {
                setBookings((list) =>
                  list.map((b) =>
                    b.id === update.id ? { ...b, ...update } : b,
                  ),
                );
              }}
            />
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
                  overdueCount: 0, // OwnerSession handles the three-day payment reminder.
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
                        {t.bookingV3.actions.sendReminderWhatsApp} (
                        {reminderCandidates.length})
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
