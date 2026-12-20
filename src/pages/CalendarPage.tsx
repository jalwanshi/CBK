import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import { Page } from '../components/Page';
import { StartTripModal } from '../components/StartTripModal';
import { ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { buildBillWhatsAppSummary, buildWhatsAppUrl, classifyBillCategory } from '../lib/billLinks';
import { type BookingSlot } from '../lib/bookingAvailability';
import {
  addDaysYmd,
  bookingsForIstDay,
  calendarDaySummary,
  getMonthGridCells,
  getWeekDatesYmd,
  monthCalendarStats,
  monthIndicatorBookings,
  weekdayIndexOfYmd,
} from '../lib/calendarUtils';
import {
  bookingBalance,
  bookingFullyPaid,
  bookingOperationalStatus,
  bookingReceived,
  bookingTotal,
} from '../lib/customerBalance';
import { formatTripDateSpan, formatTripScheduleSpan } from '../lib/dateRangeIst';
import { formatDateDDMMMYYYY, formatINR, toISTDateInput, toTelHref } from '../lib/format';
import { BOOKING_STATUS_COLORS } from '../lib/statusColors';
import { supabase } from '../lib/supabase';
import type { BookingStatus, BookingWithRelations, Vehicle } from '../types/database';

type CalendarBooking = BookingSlot & BookingWithRelations;
type CalendarViewMode = 'month' | 'week' | 'day' | 'list';

const CALENDAR_SELECT =
  '*, booking_vehicles(*), vehicle:vehicles(id, name, reg_number, color, fuel_type), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)';

export function CalendarPage() {
  const { profile } = useAuth();
  const { t } = usePreferences();

  const todayYmd = useMemo(() => toISTDateInput(), []);
  const requested = new URLSearchParams(window.location.search).get('day') || '';
  const openingDay =
    /^20\d{2}-\d{2}-\d{2}$/.test(requested) &&
    Number.isFinite(Date.parse(requested)) &&
    new Date(requested).toISOString().slice(0, 10) === requested
      ? requested
      : todayYmd;
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [viewYear, setViewYear] = useState(() => Number(openingDay.slice(0, 4)));
  const [viewMonth0, setViewMonth0] = useState(() => Number(openingDay.slice(5, 7)) - 1);
  const [selectedYmd, setSelectedYmd] = useState(openingDay);
  const [hoveredYmd, setHoveredYmd] = useState<string | null>(null);
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<CalendarBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startTripTarget, setStartTripTarget] = useState<BookingWithRelations | null>(null);
  const [mobileDaySheetOpen, setMobileDaySheetOpen] = useState(false);
  const swipeStartXRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [vRes, bRes] = await Promise.all([
        supabase.from('vehicles').select('*').order('name', { ascending: true }),
        supabase.from('bookings').select(CALENDAR_SELECT).order('start_at', { ascending: true }),
      ]);

      if (vRes.error) {
        setError(vRes.error.message);
      } else if (bRes.error) {
        setError(bRes.error.message);
      } else {
        setVehicles((vRes.data ?? []) as Vehicle[]);
        const rows = (bRes.data ?? []) as unknown as BookingWithRelations[];
        setBookings(
          rows.map((row) => ({
            ...row,
            customer_name: row.customer?.name ?? null,
          })),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeVehicles = useMemo(() => vehicles.filter((v) => v.active), [vehicles]);

  const filteredBookings = useMemo(() => {
    if (vehicleFilter === 'all') return bookings;
    return bookings
      .filter(
        (b) =>
          b.vehicle_id === vehicleFilter ||
          b.booking_vehicles?.some((v) => v.vehicle_id === vehicleFilter),
      )
      .map((b) => ({
        ...b,
        vehicle_id: vehicleFilter,
        vehicle: vehicles.find((v) => v.id === vehicleFilter) ?? b.vehicle,
      }));
  }, [bookings, vehicleFilter, vehicles]);

  const monthCells = useMemo(() => getMonthGridCells(viewYear, viewMonth0), [viewYear, viewMonth0]);

  const indicatorsByYmd = useMemo(() => {
    const map = new Map<string, CalendarBooking[]>();
    for (const cell of monthCells) {
      map.set(cell.ymd, monthIndicatorBookings(filteredBookings, cell.ymd));
    }
    return map;
  }, [monthCells, filteredBookings]);

  const monthStats = useMemo(
    () => monthCalendarStats(filteredBookings, viewYear, viewMonth0),
    [filteredBookings, viewYear, viewMonth0],
  );

  const monthPendingTotal = useMemo(
    () =>
      monthStats.activeBookings
        .filter((b) => b.status === 'completed')
        .reduce((sum, b) => sum + Math.max(0, bookingBalance(b)), 0),
    [monthStats.activeBookings],
  );

  const selectedDay = useMemo(
    () => calendarDaySummary(vehicles, filteredBookings, selectedYmd),
    [vehicles, filteredBookings, selectedYmd],
  );

  const weekDates = useMemo(() => getWeekDatesYmd(selectedYmd), [selectedYmd]);

  const upcomingList = useMemo(() => {
    const startBoundary = `${todayYmd}T00:00:00+05:30`;
    return filteredBookings
      .filter((b) => b.status !== 'cancelled' && b.end_at >= startBoundary)
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  }, [filteredBookings, todayYmd]);

  function goToMonth(delta: number) {
    const dt = new Date(Date.UTC(viewYear, viewMonth0 + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth0(dt.getUTCMonth());
  }

  function jumpToToday() {
    setViewYear(Number(todayYmd.slice(0, 4)));
    setViewMonth0(Number(todayYmd.slice(5, 7)) - 1);
    setSelectedYmd(todayYmd);
  }

  function handleSelectDay(ymd: string, inCurrentMonth: boolean) {
    setSelectedYmd(ymd);
    if (!inCurrentMonth) {
      setViewYear(Number(ymd.slice(0, 4)));
      setViewMonth0(Number(ymd.slice(5, 7)) - 1);
    }
    if (typeof window !== 'undefined' && window.innerWidth < 600) {
      setMobileDaySheetOpen(true);
    }
  }

  const monthTitle = `${t.calendar.monthNames[viewMonth0]} ${viewYear}`;
  const selectedWeekdayLabel = t.calendar.weekdaysShort[weekdayIndexOfYmd(selectedYmd)] ?? '';
  const selectedDateFormatted = formatDateDDMMMYYYY(selectedYmd);
  const businessName = profile?.business_name?.trim() || profile?.full_name?.trim() || t.appName;

  const topBookAction = (
    <Link
      to={`/bookings/new?date=${selectedYmd}`}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] shadow-[var(--shadow-sm)] transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)]"
    >
      <Icon name="plus" size={16} />
      <span className="hidden sm:inline">{t.calendar.bookThisDate}</span>
      <span className="sm:hidden">{t.calendar.bookVehicleButton}</span>
    </Link>
  );

  function renderSelectedDayDetails(inSheet: boolean) {
    const busyCount = selectedDay.busyVehicles.length;

    return (
      <div className="space-y-4">
        {/* Date Header + Quick Book CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="min-w-0">
            {!inSheet ? (
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t.calendar.selectedDayTitle}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-extrabold text-[var(--text)] tabular-nums">
                {selectedWeekdayLabel}, {selectedDateFormatted}
              </h2>
              {selectedYmd === todayYmd ? (
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text)]">
                  {t.calendar.todayButton}
                </span>
              ) : null}
            </div>
          </div>

          <Link
            to={`/bookings/new?date=${selectedYmd}`}
            onClick={() => {
              if (inSheet) setMobileDaySheetOpen(false);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] shadow-[var(--shadow-sm)] transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)]"
          >
            <Icon name="plus" size={16} />
            <span>{t.calendar.bookThisDate}</span>
          </Link>
        </div>

        {/* Fleet Availability Section */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
              {t.calendar.freeVehiclesTitle} ({selectedDay.freeVehicles.length})
            </h3>
            {busyCount > 0 ? (
              <span className="rounded-full bg-[var(--surface-sunken)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                {t.calendar.busyVehiclesLabel}: {busyCount}
              </span>
            ) : null}
          </div>

          {selectedDay.freeVehicles.length === 0 ? (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
              {t.calendar.noFreeVehiclesOnDay}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {selectedDay.freeVehicles.map((v) => (
                <Link
                  key={v.id}
                  to={`/bookings/new?date=${selectedYmd}&vehicle=${v.id}`}
                  onClick={() => {
                    if (inSheet) setMobileDaySheetOpen(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--success)]/35 bg-[var(--success-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--success)] transition-transform active:scale-[0.98] hover:opacity-90"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: v.color }}
                  />
                  <Icon name="car" size={16} />
                  <span>
                    {v.name} · {t.calendar.bookVehicleButton}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Day Bookings List */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold tracking-wide text-[var(--text-muted)] uppercase">
            {t.calendar.dayBookingsTitle} ({selectedDay.dayBookings.length})
          </h3>

          {selectedDay.dayBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-sunken)]/60 px-4 py-6 text-center">
              <Icon name="calendar" size={24} className="text-[var(--text-muted)]" />
              <p className="text-sm font-medium text-[var(--text-muted)]">
                {t.calendar.noBookingsOnDay}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDay.dayBookings.map((b) => {
                const adv = bookingReceived(b);
                const total = bookingTotal(b);
                const bal = bookingBalance(b);
                const telHref = toTelHref(b.customer?.phone);
                const billCategory = classifyBillCategory({
                  status: b.status,
                  paid: adv,
                  balance: bal,
                  startAt: b.start_at,
                  endAt: b.end_at,
                  todayYmd,
                });
                const waUrl = buildWhatsAppUrl(
                  b.customer?.phone,
                  buildBillWhatsAppSummary({
                    businessName,
                    billNo: b.bill_no ?? b.id.slice(0, 6),
                    customerName: b.customer?.name ?? 'Customer',
                    vehicleLabel: b.vehicle ? `${b.vehicle.name} (${b.vehicle.reg_number})` : 'Car',
                    startAt: b.start_at,
                    endAt: b.end_at,
                    pickup: b.pickup,
                    dropPlace: b.drop_place,
                    total,
                    paid: adv,
                    balance: bal,
                    upiId: profile?.upi_id ?? null,
                    bookingStatus: b.status,
                    billTypeLabel: t.bill.billCategories[billCategory],
                    todayYmd,
                  }),
                );

                return (
                  <article
                    key={b.id}
                    style={{
                      borderLeftColor: b.vehicle?.color ?? 'var(--primary)',
                    }}
                    className="space-y-3 rounded-2xl border border-[var(--border)] border-l-4 bg-[var(--surface-sunken)]/80 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm leading-snug font-bold text-[var(--text)]">
                          {b.booking_number ? (
                            <span className="mr-1.5 font-mono text-xs text-[var(--text-muted)]">
                              {b.booking_number}
                            </span>
                          ) : null}
                          {b.customer?.name ?? '—'}
                        </p>
                        <p className="break-words leading-snug font-medium text-[var(--text-muted)]">
                          {b.vehicle ? `${b.vehicle.name} (${b.vehicle.reg_number})` : '—'}
                        </p>
                      </div>
                      <BookingStatusBadge status={b.status} fullyPaid={bookingFullyPaid(b)} />
                    </div>

                    <div className="space-y-1 text-[var(--text-muted)]">
                      <p className="flex items-start gap-1.5 font-semibold text-[var(--text)]">
                        <Icon
                          name="route"
                          size={16}
                          className="mt-0.5 shrink-0 text-[var(--accent)]"
                        />
                        <span className="min-w-0 break-words leading-snug">
                          {b.pickup}
                          {b.drop_place ? ` → ${b.drop_place}` : ''}
                        </span>
                      </p>
                      <p className="tabular-nums">
                        {formatTripScheduleSpan(b.start_at, b.end_at)} ·{' '}
                        <span className="font-semibold text-[var(--text)]">
                          {t.bookings.fareTypes[b.fare_type]}
                        </span>
                      </p>
                      {b.return_time_known === false ? (
                        <p className="text-[11px] font-medium text-[var(--warning)]">
                          {t.bookingV3.fields.returnUnknownWarning}
                        </p>
                      ) : null}
                    </div>

                    {/* 3-Column Financial Mini Strip */}
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 tabular-nums">
                      <div className="min-w-0">
                        <p className="break-words text-[clamp(0.625rem,2.4vw,0.6875rem)] leading-tight font-medium text-[var(--text-muted)]">
                          {t.bookings.totalLabel}
                        </p>
                        <p className="break-words text-[clamp(0.75rem,3vw,0.875rem)] leading-tight font-bold text-[var(--text)]">
                          {formatINR(total)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-[clamp(0.625rem,2.4vw,0.6875rem)] leading-tight font-medium text-[var(--text-muted)]">
                          {t.calendar.advanceLabel}
                        </p>
                        <p className="break-words text-[clamp(0.75rem,3vw,0.875rem)] leading-tight font-bold text-[var(--success)]">
                          {formatINR(adv)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-[clamp(0.625rem,2.4vw,0.6875rem)] leading-tight font-medium text-[var(--text-muted)]">
                          {t.calendar.balanceLabel}
                        </p>
                        <p
                          className={`break-words text-[clamp(0.75rem,3vw,0.875rem)] leading-tight font-bold ${
                            bal <= 0 ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                          }`}
                        >
                          {formatINR(bal)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {telHref ? (
                        <a
                          href={telHref}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[var(--success)] px-3.5 font-semibold text-[var(--on-success)] transition-transform active:scale-[0.98]"
                        >
                          <Icon name="phone" size={16} />
                          <span>{t.customers.callButton}</span>
                        </a>
                      ) : null}
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[var(--success)]/35 bg-[var(--success-soft)] px-3 font-semibold text-[var(--success)] transition-transform active:scale-[0.98]"
                      >
                        <Icon name="message" size={16} />
                        <span>{t.calendar.whatsappButton}</span>
                      </a>
                      {b.status === 'confirmed' ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (inSheet) setMobileDaySheetOpen(false);
                            setStartTripTarget(b);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[var(--info)] px-3.5 font-bold text-[var(--on-info)] transition-transform active:scale-[0.98]"
                        >
                          <Icon name="play" size={16} />
                          <span>{t.calendar.startTripButton}</span>
                        </button>
                      ) : b.status === 'ongoing' ? (
                        <Link
                          to={`/bookings/${b.id}/settle`}
                          onClick={() => {
                            if (inSheet) setMobileDaySheetOpen(false);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[var(--success)] px-3.5 font-bold text-[var(--on-success)] transition-transform active:scale-[0.98]"
                        >
                          <Icon name="check" size={16} />
                          <span>{t.calendar.completeTripButton}</span>
                        </Link>
                      ) : null}
                      <Link
                        to={`/bookings/${b.id}`}
                        onClick={() => {
                          if (inSheet) setMobileDaySheetOpen(false);
                        }}
                        className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 font-semibold text-[var(--text)] transition-transform active:scale-[0.98]"
                      >
                        {t.calendar.openBooking}
                      </Link>
                      {b.status !== 'cancelled' ? (
                        <Link
                          to={`/bookings/${b.id}/bill`}
                          onClick={() => {
                            if (inSheet) setMobileDaySheetOpen(false);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[var(--primary)] px-3.5 font-semibold text-[var(--on-primary)] transition-transform active:scale-[0.98]"
                        >
                          <Icon name="bills" size={16} />
                          <span>{t.calendar.viewBill}</span>
                        </Link>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <Page title={t.pages.calendar.title} actions={topBookAction}>
      {loading ? (
        <LoadingState variant="calendar" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <div className="space-y-3">
          {/* Monthly Executive KPI Card */}
          <div
            className="journey-month grid grid-cols-3 divide-x divide-[var(--border)]/65 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-2.5 sm:px-4 sm:py-3"
            style={{ boxShadow: 'var(--shadow-sm)' }}
          >
            <div className="min-w-0 px-1 text-center sm:px-3">
              <div className="flex items-center justify-center gap-1 text-[10px] leading-tight font-semibold text-[var(--text-muted)] sm:text-xs">
                <Icon name="calendarCheck" size={16} className="shrink-0 text-[var(--accent)]" />
                <span>{t.calendar.monthTripsLabel}</span>
              </div>
              <p className="mt-0.5 font-heading text-[clamp(0.9375rem,3.8vw,1.25rem)] leading-tight font-extrabold text-[var(--text)] tabular-nums">
                {monthStats.activeBookings.length}
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <div className="flex items-center justify-center gap-1 text-[10px] leading-tight font-semibold text-[var(--text-muted)] sm:text-xs">
                <Icon name="calendar" size={16} className="shrink-0 text-[var(--info)]" />
                <span>{t.calendar.bookedDaysLabel}</span>
              </div>
              <p className="mt-0.5 font-heading text-[clamp(0.9375rem,3.8vw,1.25rem)] leading-tight font-extrabold text-[var(--text)] tabular-nums">
                {monthStats.bookedDaysCount}
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  /{monthStats.totalDaysInMonth}
                </span>
              </p>
            </div>

            <div className="min-w-0 px-1 text-center sm:px-3">
              <div className="flex items-center justify-center gap-1 text-[10px] leading-tight font-semibold text-[var(--text-muted)] sm:text-xs">
                <Icon name="rupee" size={16} className="shrink-0 text-[var(--warning)]" />
                <span>{t.calendar.monthPendingLabel}</span>
              </div>
              <p
                className={`mt-0.5 truncate font-heading text-[clamp(0.875rem,3.6vw,1.25rem)] leading-tight font-extrabold tabular-nums ${
                  monthPendingTotal > 0 ? 'text-[var(--warning)]' : 'text-[var(--success)]'
                }`}
              >
                {formatINR(monthPendingTotal)}
              </p>
            </div>
          </div>

          {/* Horizontal Vehicle Filter Pills */}
          {activeVehicles.length > 0 ? (
            activeVehicles.length <= 5 ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setVehicleFilter('all')}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition ${
                    vehicleFilter === 'all'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] ring-1 ring-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <Icon name="car" size={16} className="text-[var(--accent)]" />
                  <span>{t.calendar.allVehiclesFilter}</span>
                </button>
                {activeVehicles.map((v) => {
                  const active = vehicleFilter === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVehicleFilter(v.id)}
                      className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] ring-1 ring-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-[var(--border)]"
                        style={{ backgroundColor: v.color }}
                      />
                      <span className="whitespace-nowrap">{v.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <select
                aria-label={t.calendar.vehicleLegend}
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none sm:max-w-xs"
              >
                <option value="all">{t.calendar.allVehiclesFilter}</option>
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.reg_number})
                  </option>
                ))}
              </select>
            )
          ) : null}

          {/* Segmented View Switcher: Month / Week / Day / Upcoming */}
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] p-1">
            {(
              [
                ['month', t.bookingV3.reports.monthView],
                ['week', t.bookingV3.reports.weekView],
                ['day', t.bookingV3.reports.dayView],
                ['list', t.bookingV3.statuses.operational.upcoming],
              ] as Array<[CalendarViewMode, string]>
            ).map(([modeKey, label]) => (
              <button
                key={modeKey}
                type="button"
                onClick={() => setViewMode(modeKey)}
                className={`min-h-[44px] truncate rounded-xl px-1.5 text-xs transition ${
                  viewMode === modeKey
                    ? 'bg-[var(--accent)] font-extrabold text-[var(--on-accent)] shadow-xs'
                    : 'font-semibold text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {viewMode === 'week' ? (
            <section
              className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <button
                  type="button"
                  onClick={() => handleSelectDay(addDaysYmd(selectedYmd, -7), true)}
                  aria-label={t.calendar.prevMonth}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
                >
                  <Icon name="arrowLeft" size={18} />
                </button>
                <div className="text-center">
                  <p className="text-xs font-bold text-[var(--text)] tabular-nums">
                    {formatDateDDMMMYYYY(weekDates[0])} — {formatDateDDMMMYYYY(weekDates[6])}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectDay(addDaysYmd(selectedYmd, 7), true)}
                  aria-label={t.calendar.nextMonth}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
                >
                  <Icon name="chevronRight" size={18} />
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
                {weekDates.map((ymd) => {
                  const dayList = bookingsForIstDay(filteredBookings, ymd);
                  const wd = t.calendar.weekdaysShort[weekdayIndexOfYmd(ymd)] ?? '';
                  return (
                    <div
                      key={ymd}
                      onClick={() => handleSelectDay(ymd, true)}
                      className={`cursor-pointer space-y-2 rounded-xl border p-2.5 ${
                        ymd === selectedYmd
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border)] bg-[var(--surface-sunken)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>
                          {wd} {ymd.slice(8)}
                        </span>
                        {dayList.length > 0 ? (
                          <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--on-accent)]">
                            {dayList.length}
                          </span>
                        ) : null}
                      </div>
                      {dayList.map((b) => {
                        const op = bookingOperationalStatus(b, todayYmd);
                        return (
                          <Link
                            key={b.id}
                            to={`/bookings/${b.id}`}
                            onClick={(ev) => ev.stopPropagation()}
                            className="block rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-[11px] hover:border-[var(--accent)]"
                          >
                            <p className="truncate font-bold text-[var(--text)]">
                              {b.vehicle?.name ?? 'Car'}
                            </p>
                            <p className="truncate text-[var(--text-muted)]">
                              {b.customer?.name ?? 'Customer'}
                            </p>
                            <p className="text-[10px] text-[var(--accent)]">
                              {t.bookingV3.statuses.operational[op]}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : viewMode === 'day' ? (
            <section
              className="space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectDay(addDaysYmd(selectedYmd, -1), true)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
                >
                  <Icon name="arrowLeft" size={18} />
                </button>
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--accent)]/60 bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--text)]"
                >
                  {t.calendar.todayButton}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectDay(addDaysYmd(selectedYmd, 1), true)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
                >
                  <Icon name="chevronRight" size={18} />
                </button>
              </div>
              {renderSelectedDayDetails(false)}
            </section>
          ) : viewMode === 'list' ? (
            <section className="space-y-3">
              {upcomingList.length === 0 ? (
                <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--text-muted)]">
                  {t.calendar.noBookingsOnDay}
                </div>
              ) : (
                upcomingList.map((b) => (
                  <article
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {b.booking_number ? (
                          <span className="font-mono text-xs font-bold text-[var(--text-muted)]">
                            {b.booking_number}
                          </span>
                        ) : null}
                        <BookingStatusBadge status={b.status} fullyPaid={bookingFullyPaid(b)} />
                      </div>
                      <p className="font-heading text-sm font-bold text-[var(--text)]">
                        {b.customer?.name ?? '—'} · {b.vehicle?.name ?? '—'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {formatTripScheduleSpan(b.start_at, b.end_at)} · {b.pickup}
                        {b.drop_place ? ` → ${b.drop_place}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/bookings/${b.id}`}
                        className="inline-flex min-h-[44px] items-center rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] shadow-xs"
                      >
                        {t.calendar.openBooking}
                      </Link>
                    </div>
                  </article>
                ))
              )}
            </section>
          ) : (
            /* Side-by-side on 600px and wider; stacked below 600px */
            <div className="grid grid-cols-1 items-start gap-4 min-[600px]:grid-cols-[minmax(275px,1.35fr)_minmax(225px,1fr)] md:gap-5">
              {/* Month Grid Card (swipe left/right between months) */}
              <section
                onTouchStart={(e) => {
                  swipeStartXRef.current = e.touches[0].clientX;
                }}
                onTouchEnd={(e) => {
                  if (swipeStartXRef.current === null) return;
                  const dx = e.changedTouches[0].clientX - swipeStartXRef.current;
                  swipeStartXRef.current = null;
                  if (Math.abs(dx) > 55) {
                    goToMonth(dx < 0 ? 1 : -1);
                  }
                }}
                className="min-w-0 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4"
                style={{ boxShadow: 'var(--shadow-sm)' }}
              >
                {/* Month Toolbar */}
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--border)]/70 pb-2.5">
                  <button
                    type="button"
                    onClick={() => goToMonth(-1)}
                    aria-label={t.calendar.prevMonth}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] transition-transform active:scale-[0.98] hover:border-[var(--accent)]"
                  >
                    <Icon name="arrowLeft" size={18} />
                  </button>

                  <div className="flex min-w-0 items-center justify-center gap-2">
                    <h2 className="font-heading text-[clamp(0.9375rem,3.8vw,1.125rem)] leading-tight font-extrabold text-center text-[var(--text)]">
                      {monthTitle}
                    </h2>
                    <button
                      type="button"
                      onClick={jumpToToday}
                      className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--text)] transition-transform active:scale-[0.97] hover:opacity-90"
                    >
                      {t.calendar.todayButton}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => goToMonth(1)}
                    aria-label={t.calendar.nextMonth}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] transition-transform active:scale-[0.98] hover:border-[var(--accent)]"
                  >
                    <Icon name="chevronRight" size={18} />
                  </button>
                </div>

                {/* Weekday Headers */}
                <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-bold tracking-wider uppercase">
                  {t.calendar.weekdaysShort.map((wd, idx) => (
                    <div
                      key={wd}
                      className={`py-1 ${
                        idx === 0 ? 'text-[var(--danger)]/85' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                {/* 7-Column Calendar Cells */}
                <div key={monthTitle} className="journey-days grid grid-cols-7 gap-1 sm:gap-1.5">
                  {monthCells.map((cell, cellIdx) => {
                    const dayItems = indicatorsByYmd.get(cell.ymd) ?? [];
                    const isSelected = cell.ymd === selectedYmd;
                    const isToday = cell.ymd === todayYmd;
                    const showHoverPopover = hoveredYmd === cell.ymd && dayItems.length > 0;
                    const colIdx = cellIdx % 7;
                    const popoverAlignClass =
                      colIdx <= 1
                        ? 'left-0'
                        : colIdx >= 5
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';

                    return (
                      <div
                        key={cell.ymd}
                        className="relative"
                        onMouseEnter={() => {
                          if (dayItems.length > 0) setHoveredYmd(cell.ymd);
                        }}
                        onMouseLeave={() => {
                          if (hoveredYmd === cell.ymd) setHoveredYmd(null);
                        }}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          aria-current={isToday ? 'date' : undefined}
                          aria-label={cell.ymd}
                          onClick={() => handleSelectDay(cell.ymd, cell.inCurrentMonth)}
                          className={`flex min-h-[48px] w-full flex-col items-center justify-center gap-1 rounded-[10px] border p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] sm:min-h-[76px] sm:items-stretch sm:justify-between sm:rounded-[12px] sm:p-1.5 sm:text-left min-[960px]:min-h-[88px] ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-sm)]'
                              : isToday
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)] ring-1 ring-[var(--accent)]/50'
                                : cell.inCurrentMonth
                                  ? 'border-[var(--border)] bg-[var(--surface-sunken)]/50 text-[var(--text)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-sunken)]'
                                  : 'border-transparent bg-transparent text-[var(--text-muted)] opacity-35 hover:bg-[var(--surface-sunken)]/40'
                          }`}
                        >
                          <div className="flex w-full items-center justify-center gap-0.5 sm:justify-between">
                            <span
                              className={`inline-flex items-center justify-center text-sm leading-none font-bold tabular-nums ${
                                colIdx === 0 && !isSelected && cell.inCurrentMonth
                                  ? 'text-[var(--danger)]'
                                  : ''
                              }`}
                            >
                              {cell.day}
                            </span>
                            {isToday ? (
                              <span
                                className={`hidden h-1.5 w-1.5 shrink-0 rounded-full sm:inline-block ${
                                  isSelected ? 'bg-[var(--on-accent)]' : 'bg-[var(--accent)]'
                                }`}
                                aria-hidden="true"
                              />
                            ) : dayItems.length > 0 ? (
                              <span
                                className={`hidden text-[10px] font-bold tabular-nums sm:inline ${
                                  isSelected
                                    ? 'text-[var(--on-accent)]/85'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {dayItems.length}
                              </span>
                            ) : null}
                          </div>

                          {dayItems.length > 0 ? (
                            <>
                              {/* Centered status dots on phones (< 640px) */}
                              <div className="flex h-2 max-w-full items-center justify-center gap-1 sm:hidden">
                                {dayItems.slice(0, 3).map((item) => (
                                  <span
                                    key={item.id}
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      isSelected ? 'ring-1 ring-[#0B1F3A]/45' : ''
                                    }`}
                                    style={{
                                      backgroundColor: BOOKING_STATUS_COLORS[item.status].hex,
                                    }}
                                  />
                                ))}
                                {dayItems.length > 3 ? (
                                  <span className="text-[9px] font-bold leading-none">+</span>
                                ) : null}
                              </div>

                              {/* Mini booking strips on tablets & desktops (>= 640px) */}
                              <div className="mt-1 hidden w-full flex-col gap-0.5 sm:flex">
                                {dayItems.slice(0, 2).map((item) => (
                                  <div
                                    key={item.id}
                                    className="flex min-w-0 items-center gap-1 rounded-md border border-[var(--border)]/60 bg-[var(--surface)]/95 px-1 py-0.5 text-[10px] leading-tight font-semibold text-[var(--text)]"
                                  >
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                                      style={{
                                        backgroundColor: BOOKING_STATUS_COLORS[item.status].hex,
                                      }}
                                    />
                                    <span className="truncate">
                                      {item.customer?.name ?? item.pickup}
                                    </span>
                                  </div>
                                ))}
                                {dayItems.length > 2 ? (
                                  <span
                                    className={`px-1 text-[10px] font-bold leading-none ${
                                      isSelected
                                        ? 'text-[var(--on-accent)]/90'
                                        : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    +{dayItems.length - 2}
                                  </span>
                                ) : null}
                              </div>
                            </>
                          ) : (
                            <span className="h-2 sm:hidden" aria-hidden="true" />
                          )}
                        </button>

                        {/* Edge-Safe Desktop Hover Popover */}
                        {showHoverPopover ? (
                          <div
                            className={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-72 space-y-2 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-3 text-left shadow-[var(--shadow-lg)] min-[1024px]:block ${popoverAlignClass}`}
                          >
                            <p className="border-b border-[var(--border)] pb-1.5 text-xs font-bold text-[var(--text)] tabular-nums">
                              {formatDateDDMMMYYYY(cell.ymd)} · {dayItems.length}{' '}
                              {t.calendar.dayBookingsTitle}
                            </p>
                            {dayItems.slice(0, 3).map((item) => {
                              const adv = bookingReceived(item);
                              const bal = bookingBalance(item);
                              return (
                                <div
                                  key={item.id}
                                  className="space-y-0.5 rounded-xl bg-[var(--surface-sunken)] p-2 text-[11px]"
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="break-words leading-snug font-bold text-[var(--text)]">
                                      {item.customer?.name ?? '—'}
                                    </span>
                                    <BookingStatusBadge
                                      status={item.status}
                                      fullyPaid={bookingFullyPaid(item)}
                                    />
                                  </div>
                                  <p className="break-words leading-snug text-[var(--text-muted)]">
                                    {item.vehicle?.name ?? '—'} · {item.pickup}
                                    {item.drop_place ? ` → ${item.drop_place}` : ''}
                                  </p>
                                  <p className="text-[var(--text-muted)]">
                                    {formatTripDateSpan(item.start_at, item.end_at)} ·{' '}
                                    {t.bookings.fareTypes[item.fare_type]}
                                  </p>
                                  <p className="font-semibold text-[var(--text)] tabular-nums">
                                    {t.calendar.advanceLabel}: {formatINR(adv)} ·{' '}
                                    {t.calendar.balanceLabel}: {formatINR(bal)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Compact Status Legend Footer */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-[var(--border)]/60 pt-2.5 text-[11px] sm:justify-start">
                  <span className="hidden font-semibold text-[var(--text-muted)] sm:inline">
                    {t.calendar.statusLegendTitle}:
                  </span>
                  {(['confirmed', 'ongoing', 'completed', 'cancelled'] as BookingStatus[]).map(
                    (st) => (
                      <span
                        key={st}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--text)]"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: BOOKING_STATUS_COLORS[st].hex }}
                        />
                        <span>{t.customers.statuses[st]}</span>
                      </span>
                    ),
                  )}
                </div>
              </section>

              {/* Selected Day Details Panel (Sticky on Tablet/Desktop) */}
              <aside
                className="min-w-0 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] min-[600px]:sticky min-[600px]:top-2"
                style={{ boxShadow: 'var(--shadow-sm)' }}
              >
                {renderSelectedDayDetails(false)}
              </aside>
            </div>
          )}
        </div>
      )}

      {/* Mobile tap-a-day Bottom Sheet */}
      <BottomSheet
        open={mobileDaySheetOpen}
        title={`${t.calendar.selectedDayTitle}: ${selectedDateFormatted}`}
        onClose={() => setMobileDaySheetOpen(false)}
      >
        {renderSelectedDayDetails(true)}
      </BottomSheet>

      <StartTripModal
        booking={startTripTarget}
        onClose={() => setStartTripTarget(null)}
        onStarted={(updates) => {
          setBookings((prev) => prev.map((b) => (b.id === updates.id ? { ...b, ...updates } : b)));
        }}
      />
    </Page>
  );
}
