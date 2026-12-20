import { CancelBookingModal } from '../components/CancelBookingModal';
import { mobileText } from '../i18n/translations';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { BottomSheet } from '../components/BottomSheet';
import { OwnerControls } from '../components/OwnerControls';
import { Icon } from '../components/Icon';
import { StaggerItem } from '../components/MotionPrimitives';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { Page } from '../components/Page';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { StartTripModal } from '../components/StartTripModal';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import {
  bookingBalance,
  bookingFinance,
  bookingFullyPaid,
  bookingReceived,
  bookingTotal,
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
} from '../lib/customerBalance';
import { extractWholeDayDates, formatTripDateSpan } from '../lib/dateRangeIst';
import { formatINR, formatTimeIST, toISTDateInput } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { BookingWithRelations } from '../types/database';

type FilterTab =
  | 'archived'
  | 'all'
  | 'today'
  | 'confirmed'
  | 'ongoing'
  | 'completed'
  | 'pending'
  | 'draft'
  | 'cancelled';

type SortOption = 'newest' | 'oldest' | 'highest_balance';

const FILTER_TABS: FilterTab[] = [
  'all',
  'archived',
  'today',
  'confirmed',
  'ongoing',
  'completed',
  'pending',
  'draft',
  'cancelled',
];

function customerInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const BOOKING_LIST_SELECT =
  '*, booking_vehicles(*,vehicle:vehicles(id,name,reg_number,color)), vehicle:vehicles(id, name, reg_number, color, fuel_type), customer:customers(id, name, phone, address, gstin), payments(*)';

export function BookingsPage() {
  const { t, lang } = usePreferences();
  const [shown, show] = useState(30);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setParams] = useSearchParams();

  const initialStatus = searchParams.get('status') as FilterTab | null;

  const [bookings, setBookings] = useState<BookingWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterTab>(
    initialStatus && FILTER_TABS.includes(initialStatus) ? initialStatus : 'all',
  );
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [startTripTarget, setStartTripTarget] = useState<BookingWithRelations | null>(null);
  const [actionSheetBooking, setActionSheetBooking] = useState<BookingWithRelations | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookingWithRelations | null>(null);
  const [payModalTarget, setPayModalTarget] = useState<BookingWithRelations | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const todayYmd = useMemo(() => toISTDateInput(), []);
  const [swipedId, setSwipedId] = useState<string | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressRef = useRef<number | null>(null);

  const loadBookings = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const bRes = await supabase
        .from('bookings')
        .select(BOOKING_LIST_SELECT)
        .order('start_at', { ascending: false });
      if (bRes.error) {
        setError(bRes.error.message);
      } else {
        const rows = (bRes.data ?? []) as unknown as BookingWithRelations[];
        setBookings(rows);
        if (rows.length > 0) {
          setSelectedId((prev) => prev ?? rows[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const vehicleOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string; color: string }>();
    for (const b of bookings) {
      for (const x of b.booking_vehicles ?? []) {
        const v = x.vehicle;
        if (v)
          map.set(v.id, { id: v.id, label: v.name + ' (' + v.reg_number + ')', color: v.color });
      }
      if (b.vehicle && !map.has(b.vehicle.id)) {
        map.set(b.vehicle.id, {
          id: b.vehicle.id,
          label: `${b.vehicle.name} (${b.vehicle.reg_number})`,
          color: b.vehicle.color,
        });
      }
    }
    return Array.from(map.values());
  }, [bookings]);

  const counts = useMemo(() => {
    const map: Record<FilterTab, number> = {
      all: 0,
      archived: 0,
      today: 0,
      confirmed: 0,
      ongoing: 0,
      completed: 0,
      pending: 0,
      draft: 0,
      cancelled: 0,
    };
    for (const b of bookings) {
      if (b.archived_at) {
        map.archived++;
        continue;
      }
      map.all++;
      const bStatus = resolveIndependentBookingStatus(b);
      const jStatus = resolveIndependentJourneyStatus(b);
      if (bStatus === 'draft') {
        map.draft += 1;
      } else if (bStatus === 'cancelled' || b.status === 'cancelled') {
        map.cancelled += 1;
      } else {
        if (jStatus === 'in_progress') map.ongoing += 1;
        else if (jStatus === 'completed') map.completed += 1;
        else map.confirmed += 1;
        if (toISTDateInput(b.start_at) === todayYmd) map.today += 1;
        if (jStatus === 'completed' && bookingBalance(b) > 0) map.pending += 1;
      }
    }
    return map;
  }, [bookings, todayYmd]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = bookings.filter((b) => {
      if (Boolean(b.archived_at) !== (statusFilter === 'archived')) return false;
      const bStatus = resolveIndependentBookingStatus(b);
      const jStatus = resolveIndependentJourneyStatus(b);

      if (statusFilter === 'pending') {
        if (
          jStatus !== 'completed' ||
          bStatus === 'cancelled' ||
          bStatus === 'draft' ||
          bookingBalance(b) <= 0
        ) {
          return false;
        }
      } else if (statusFilter === 'draft') {
        if (bStatus !== 'draft') return false;
      } else if (statusFilter === 'today') {
        if (bStatus === 'cancelled' || toISTDateInput(b.start_at) !== todayYmd) {
          return false;
        }
      } else if (statusFilter === 'cancelled') {
        if (bStatus !== 'cancelled') return false;
      } else if (statusFilter === 'confirmed') {
        if (bStatus !== 'confirmed' || jStatus !== 'not_started') return false;
      } else if (statusFilter === 'ongoing') {
        if (bStatus !== 'confirmed' || jStatus !== 'in_progress') return false;
      } else if (statusFilter === 'completed') {
        if (bStatus !== 'confirmed' || jStatus !== 'completed') return false;
      }

      if (
        vehicleFilter !== 'all' &&
        b.vehicle_id !== vehicleFilter &&
        !b.booking_vehicles?.some((v) => v.vehicle_id === vehicleFilter)
      ) {
        return false;
      }

      if (fromDate || toDate) {
        const { journeyYmd, returnYmd } = extractWholeDayDates(b.start_at, b.end_at);
        if (fromDate && returnYmd < fromDate) return false;
        if (toDate && journeyYmd > toDate) return false;
      }

      if (!q) return true;
      const hay = [
        b.booking_number,
        b.customer?.name,
        b.customer?.phone,
        b.vehicle?.name,
        b.vehicle?.reg_number,
        ...(b.booking_vehicles ?? []).flatMap((v) => [v.vehicle?.name, v.vehicle?.reg_number]),
        b.pickup,
        b.drop_place,
        ...(Array.isArray(b.via_stops) ? b.via_stops : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.start_at.localeCompare(b.start_at));
    } else if (sortBy === 'highest_balance') {
      sorted.sort((a, b) => bookingBalance(b) - bookingBalance(a));
    } else {
      sorted.sort((a, b) => b.start_at.localeCompare(a.start_at));
    }
    return sorted;
  }, [bookings, statusFilter, vehicleFilter, search, fromDate, toDate, sortBy]);

  const selectedBooking = useMemo(() => {
    if (filteredBookings.length === 0) return null;
    return filteredBookings.find((b) => b.id === selectedId) ?? filteredBookings[0];
  }, [filteredBookings, selectedId]);

  const activeFiltersCount =
    (vehicleFilter !== 'all' ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  function getTabLabel(tab: FilterTab): string {
    if (tab === 'archived') return mobileText(lang)('archived');
    if (tab === 'all') return t.bookings.allStatuses;
    if (tab === 'today') return t.bookingV3.statuses.operational.today_journey;
    if (tab === 'draft') return t.bookingV3.statuses.booking.draft;
    if (tab === 'pending') return t.bookings.pendingFilter;
    return t.customers.statuses[tab];
  }

  const [cancelTarget, setCancelTarget] = useState<BookingWithRelations | null>(null);
  const s = mobileText(lang);
  const topActions = (
    <div className="flex items-center gap-1.5">
      <Link
        to="/bills"
        aria-label={t.bookings.billsShortcut}
        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)] transition-transform active:scale-[0.98] hover:border-[var(--accent)]"
      >
        <Icon name="bills" size={18} />
        <span className="hidden sm:inline">{t.bookings.billsShortcut}</span>
      </Link>
      <Link
        to="/bookings/new"
        aria-label={t.bookings.newButton}
        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--on-accent)] transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)]"
      >
        <Icon name="plus" size={18} />
        <span className="hidden sm:inline">{t.bookings.newButton}</span>
      </Link>
    </div>
  );

  return (
    <Page title={t.pages.bookings.title} className="journey-reservations" actions={topActions}>
      <OfflineSyncBanner onSynced={() => void loadBookings()} />

      {bookings.length > 0 ? (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setParams(
                    (prev) => {
                      if (e.target.value) prev.set('q', e.target.value);
                      else prev.delete('q');
                      return prev;
                    },
                    { replace: true },
                  );
                }}
                aria-label={t.bookings.searchPlaceholder}
                placeholder={t.bookings.searchShort}
                className="min-h-[46px] w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pr-14 pl-10 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setParams(
                      (prev) => {
                        prev.delete('q');
                        return prev;
                      },
                      { replace: true },
                    );
                  }}
                  aria-label={t.common.clear}
                  className="absolute top-1/2 right-1 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-sunken)]"
                >
                  <Icon name="x" size={16} />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              aria-label={t.common.filter}
              onClick={() => setFilterSheetOpen(true)}
              className={`inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition active:scale-[0.97] ${
                activeFiltersCount > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              <Icon name="filter" size={18} />
              <span className="hidden sm:inline">{t.common.filter}</span>
              {activeFiltersCount > 0 ? (
                <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                  {activeFiltersCount}
                </span>
              ) : null}
            </button>
          </div>

          <div className="journey-tabs flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTER_TABS.map((key) => {
              const active = statusFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    show(30);
                    setStatusFilter(key);
                    setParams(
                      (prev) => {
                        prev.set('status', key);
                        return prev;
                      },
                      { replace: true },
                    );
                  }}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] font-bold text-[var(--on-accent)] shadow-xs'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <span>{getTabLabel(key)}</span>
                  <span className="tabular-nums opacity-80">({counts[key]})</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {counts.archived > 0 && statusFilter === 'pending' && (
        <button
          className="archive-link"
          onClick={() => {
            setStatusFilter('archived');
            setParams({ status: 'archived' }, { replace: true });
          }}
        >
          {s('dueHint')} · {s('archived')} ({counts.archived})
        </button>
      )}
      {loading ? (
        <LoadingState variant="bookings" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadBookings()} />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={<Icon name="bookings" size={24} />}
          title={t.bookings.emptyTitle}
          description={t.bookings.emptyDescription}
          actionLabel={t.bookings.newButton}
          actionTo="/bookings/new"
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={<Icon name="search" size={24} />}
          title={t.bookings.noFilterTitle}
          description={t.bookings.noFilterDescription}
          actionLabel={t.common.clear}
          onAction={() => {
            setStatusFilter('all');
            setVehicleFilter('all');
            setFromDate('');
            setToDate('');
            setSearch('');
            setParams({}, { replace: true });
            setSortBy('newest');
          }}
        />
      ) : (
        <div className="grid gap-5 min-[840px]:grid-cols-12 min-[840px]:items-start">
          {/* Bookings List Column */}
          <div className="min-w-0 space-y-3 min-[840px]:col-span-7">
            {filteredBookings.slice(0, shown).map((booking, idx) => {
              const total = bookingTotal(booking);
              const received = bookingReceived(booking);
              const balance = bookingBalance(booking);
              const isFullyPaid = bookingFullyPaid(booking);
              const isCancelledRetained = booking.status === 'cancelled' && received > 0;
              const isSwiped = swipedId === booking.id;
              const isSelected = selectedBooking?.id === booking.id;

              return (
                <StaggerItem key={booking.id} index={idx} onceKey="bookings:list">
                  <div className="relative overflow-hidden rounded-[var(--radius-lg)]">
                    {/* Swipe-to-reveal Edit / Delete tray (mobile touch gesture) */}
                    {isSwiped ? (
                      <div className="flex items-center justify-end gap-2 bg-[var(--surface-sunken)] px-3 py-2">
                        {!['cancelled', 'completed'].includes(booking.status) && (
                          <Link
                            to={`/bookings/${booking.id}/edit`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--text)]"
                          >
                            <Icon name="edit" size={16} />
                            <span>{t.common.edit}</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(booking)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--danger)] px-3.5 text-xs font-bold text-[var(--on-danger)]"
                        >
                          <Icon name="layers" size={16} />
                          <span>{s('manage')}</span>
                        </button>
                      </div>
                    ) : null}

                    <article
                      data-trip
                      onTouchStart={(e) => {
                        if (e.touches.length !== 1) {
                          window.clearTimeout(longPressRef.current ?? undefined);
                          touchStartRef.current = null;
                          return;
                        }
                        touchStartRef.current = {
                          x: e.touches[0].clientX,
                          y: e.touches[0].clientY,
                        };
                        longPressRef.current = window.setTimeout(() => {
                          setActionSheetBooking(booking);
                        }, 520);
                      }}
                      onTouchMove={(e) => {
                        if (longPressRef.current) {
                          window.clearTimeout(longPressRef.current);
                          longPressRef.current = null;
                        }
                        if (!touchStartRef.current) return;
                        const dx = e.touches[0].clientX - touchStartRef.current.x;
                        const dy = e.touches[0].clientY - touchStartRef.current.y;
                        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                          setSwipedId(dx < 0 ? booking.id : null);
                          touchStartRef.current = null;
                        }
                      }}
                      onTouchCancel={() => {
                        touchStartRef.current = null;
                        window.clearTimeout(longPressRef.current ?? undefined);
                      }}
                      onTouchEnd={() => {
                        if (longPressRef.current) {
                          window.clearTimeout(longPressRef.current);
                          longPressRef.current = null;
                        }
                        touchStartRef.current = null;
                      }}
                      onClick={() => setSelectedId(booking.id)}
                      className={`touch-pan-y rounded-[var(--radius-lg)] border bg-[var(--surface)] p-3 transition-colors sm:p-3.5 ${
                        isSelected
                          ? 'border-[var(--accent)]/45 min-[840px]:border-[var(--accent)] min-[840px]:ring-1 min-[840px]:ring-[var(--accent)]/40'
                          : 'border-[var(--accent)]/35 hover:border-[var(--accent)]/65'
                      }`}
                      style={{ boxShadow: 'var(--shadow-sm)' }}
                    >
                      {(() => {
                        const bStat = resolveIndependentBookingStatus(booking);
                        const jStat = resolveIndependentJourneyStatus(booking);
                        const pStat = bookingFinance(booking).paymentStatus;
                        const routeText = [
                          booking.pickup,
                          ...(Array.isArray(booking.via_stops) ? booking.via_stops : []),
                          booking.drop_place,
                        ]
                          .filter(Boolean)
                          .join(' → ');
                        const hasTripAction =
                          bStat !== 'draft' &&
                          booking.status !== 'cancelled' &&
                          (booking.status === 'confirmed' ||
                            booking.status === 'enquiry' ||
                            booking.status === 'ongoing');
                        const hasPayAction =
                          bStat !== 'draft' && booking.status !== 'cancelled' && balance > 0;

                        return (
                          <div className="trip-inner">
                            <div className="agenda-date">
                              <Icon name="clock" size={16} />
                              {formatTimeIST(booking.start_at)}{' '}
                              <span>{formatTripDateSpan(booking.start_at, booking.end_at)}</span>
                            </div>
                            {/* Header: Initials Avatar + Customer/Booking/Vehicle + Status + More */}
                            <div className="flex items-center gap-2.5">
                              <Link
                                to={`/bookings/${booking.id}`}
                                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent)] bg-brand-navy font-heading text-xs font-extrabold text-white"
                              >
                                {customerInitials(booking.customer?.name)}
                              </Link>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <Link
                                    to={`/bookings/${booking.id}`}
                                    className="min-w-0 flex-1 truncate font-heading text-[15px] leading-tight font-extrabold text-[var(--text)]"
                                  >
                                    {booking.customer?.name ?? '—'}
                                  </Link>

                                  <div className="flex shrink-0 items-center">
                                    <BookingStatusBadge
                                      status={booking.status}
                                      fullyPaid={isFullyPaid}
                                    />
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActionSheetBooking(booking);
                                      }}
                                      aria-label={t.common.moreActions}
                                      className="-my-1.5 -mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]"
                                    >
                                      <Icon name="moreVertical" size={18} />
                                    </button>
                                  </div>
                                </div>

                                <Link
                                  to={`/bookings/${booking.id}`}
                                  className="mt-0.5 block min-w-0"
                                >
                                  <p className="truncate text-[11px] leading-tight text-[var(--text-muted)]">
                                    {booking.booking_number ? (
                                      <span className="font-mono font-bold text-[#9A6708] dark:text-[var(--accent)]">
                                        {booking.booking_number}
                                      </span>
                                    ) : null}
                                    {booking.booking_number && booking.vehicle?.name ? ' | ' : ''}
                                    <span className="font-semibold text-[var(--text)]">
                                      {booking.vehicle?.name ?? '—'}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] leading-tight text-[var(--text-muted)]">
                                    <Icon
                                      name="car"
                                      size={16}
                                      className="shrink-0 scale-90 text-[var(--text-muted)]"
                                    />
                                    <span className="truncate">
                                      {[
                                        booking.vehicle?.fuel_type
                                          ? t.vehicles.fuelTypes[booking.vehicle.fuel_type]
                                          : null,
                                        booking.vehicle?.reg_number,
                                      ]
                                        .filter(Boolean)
                                        .join(' | ') || '—'}
                                    </span>
                                  </p>
                                </Link>
                              </div>
                            </div>

                            {isCancelledRetained ? (
                              <span className="inline-flex rounded-full bg-[var(--warning-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
                                {t.bookings.cancelledAdvanceRetained}
                              </span>
                            ) : null}

                            {/* Compact Single-Row Route + Date Strip */}
                            <Link to={`/bookings/${booking.id}`} className="trip-route">
                              <span className="flex min-w-0 flex-1 items-center gap-1 font-bold text-[var(--text)]">
                                <Icon
                                  name="mapPin"
                                  size={16}
                                  className="shrink-0 scale-90 text-[var(--info)]"
                                />
                                <span>{routeText || '—'}</span>
                              </span>
                            </Link>

                            {/* 3 Independent Status Pills */}
                            <div className="trip-status grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                              <span
                                className={`flex min-w-0 items-center justify-center gap-1 rounded-full px-1.5 py-1 ${
                                  bStat === 'confirmed'
                                    ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                    : bStat === 'cancelled'
                                      ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                      : 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'
                                }`}
                              >
                                <Icon
                                  name={
                                    bStat === 'confirmed'
                                      ? 'checkCircle'
                                      : bStat === 'cancelled'
                                        ? 'x'
                                        : 'edit'
                                  }
                                  size={16}
                                  className="shrink-0 scale-90"
                                />
                                <span className="truncate">
                                  {t.bookingV3.statuses.booking[bStat]}
                                </span>
                              </span>

                              <span
                                className={`flex min-w-0 items-center justify-center gap-1 rounded-full px-1.5 py-1 ${
                                  jStat === 'completed'
                                    ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                    : jStat === 'in_progress'
                                      ? 'bg-[var(--info-soft)] text-[var(--info)]'
                                      : jStat === 'cancelled'
                                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                        : 'bg-[var(--surface-sunken)] text-[var(--text-muted)]'
                                }`}
                              >
                                <Icon
                                  name={
                                    jStat === 'completed'
                                      ? 'check'
                                      : jStat === 'in_progress'
                                        ? 'play'
                                        : jStat === 'cancelled'
                                          ? 'x'
                                          : 'clock'
                                  }
                                  size={16}
                                  className="shrink-0 scale-90"
                                />
                                <span className="truncate">
                                  {t.bookingV3.statuses.journey[jStat]}
                                </span>
                              </span>

                              <span
                                className={`flex min-w-0 items-center justify-center gap-1 rounded-full px-1.5 py-1 ${
                                  pStat === 'fully_paid' || pStat === 'refunded'
                                    ? 'bg-[var(--success-soft)] text-[var(--success)]'
                                    : pStat === 'overpaid' || pStat === 'refund_due'
                                      ? 'bg-[var(--info-soft)] text-[var(--info)]'
                                      : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                }`}
                              >
                                <Icon
                                  name={
                                    pStat === 'fully_paid' || pStat === 'refunded'
                                      ? 'checkCircle'
                                      : 'rupee'
                                  }
                                  size={16}
                                  className="shrink-0 scale-90"
                                />
                                <span className="truncate">
                                  {t.bookingV3.statuses.payment[pStat]}
                                </span>
                              </span>
                            </div>

                            {/* Compact 3-Column Financial Strip */}
                            <Link
                              to={`/bookings/${booking.id}`}
                              className="trip-amounts grid grid-cols-3 divide-x divide-[var(--border)]/65 rounded-xl bg-[var(--surface-sunken)] px-1.5 py-1.5 tabular-nums"
                            >
                              <div className="flex min-w-0 items-center justify-center gap-1.5 px-1">
                                <Icon
                                  name="receipt"
                                  size={16}
                                  className="shrink-0 text-[var(--text-muted)]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                                    {t.bookings.totalLabel}
                                  </p>
                                  <p className="truncate text-sm leading-tight font-extrabold text-[var(--text)]">
                                    {formatINR(total)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex min-w-0 items-center justify-center gap-1.5 px-1">
                                <Icon
                                  name="wallet"
                                  size={16}
                                  className="shrink-0 text-[var(--text-muted)]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                                    {t.bookings.paidLabel}
                                  </p>
                                  <p className="truncate text-sm leading-tight font-extrabold text-[var(--success)]">
                                    {formatINR(received)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex min-w-0 items-center justify-center gap-1.5 px-1">
                                <Icon
                                  name="rupee"
                                  size={16}
                                  className="shrink-0 text-[var(--text-muted)]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                                    {t.calendar.balanceLabel}
                                  </p>
                                  <p
                                    className={`truncate text-sm leading-tight font-extrabold ${
                                      balance > 0
                                        ? 'text-[var(--warning)]'
                                        : 'text-[var(--success)]'
                                    }`}
                                  >
                                    {formatINR(balance)}
                                  </p>
                                </div>
                              </div>
                            </Link>

                            {/* Compact Pill Action Buttons */}
                            {booking.status !== 'cancelled' ? (
                              <div className="space-y-1.5 pt-0.5">
                                {hasTripAction || hasPayAction ? (
                                  <div
                                    className={`grid gap-2 ${
                                      hasTripAction && hasPayAction ? 'grid-cols-2' : 'grid-cols-1'
                                    }`}
                                  >
                                    {booking.status === 'confirmed' ||
                                    booking.status === 'enquiry' ? (
                                      <button
                                        type="button"
                                        onClick={() => setStartTripTarget(booking)}
                                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-xs font-bold text-[var(--on-accent)] shadow-xs transition active:scale-[0.97] hover:bg-[var(--accent-hover)] sm:text-sm"
                                      >
                                        <Icon name="play" size={16} />
                                        <span className="truncate">
                                          {t.bookings.startTripButton}
                                        </span>
                                      </button>
                                    ) : booking.status === 'ongoing' ? (
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/bookings/${booking.id}/settle`)}
                                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)] shadow-xs transition active:scale-[0.97] sm:text-sm"
                                      >
                                        <Icon name="check" size={16} />
                                        <span className="truncate">
                                          {t.bookings.completeTripButton}
                                        </span>
                                      </button>
                                    ) : null}

                                    {hasPayAction ? (
                                      <button
                                        type="button"
                                        onClick={() => setPayModalTarget(booking)}
                                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--success)]/30 bg-[var(--success-soft)] px-3 text-xs font-bold text-[var(--success)] transition active:scale-[0.97] hover:opacity-90 sm:text-sm"
                                      >
                                        <Icon name="wallet" size={16} />
                                        <span className="truncate">
                                          {t.bookingV3.actions.recordPayment}
                                        </span>
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}

                                <div className="flex flex-wrap gap-2">
                                  {booking.status === 'completed' && (
                                    <Link
                                      to={`/bookings/${booking.id}/bill`}
                                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition active:scale-[0.97] hover:border-[var(--accent)]"
                                    >
                                      <Icon name="bills" size={16} />
                                      <span>{t.bookings.detail.billButton}</span>
                                    </Link>
                                  )}

                                  <Link
                                    to={`/bookings/${booking.id}`}
                                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition active:scale-[0.97] hover:border-[var(--accent)]"
                                  >
                                    <Icon name="info" size={16} />
                                    <span>{t.calendar.openBooking}</span>
                                  </Link>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })()}
                    </article>
                  </div>
                </StaggerItem>
              );
            })}
            {filteredBookings.length > shown && (
              <button className="sb-action w-full" onClick={() => show(shown + 30)}>
                {lang === 'hi' ? 'और देखें' : lang === 'hinglish' ? 'Aur dekhein' : 'Show more'} ·{' '}
                {shown} / {filteredBookings.length}
              </button>
            )}
          </div>

          {/* 840px+ Master-Detail Live Preview Pane */}
          {selectedBooking ? (
            <aside
              className="sticky top-2 hidden space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-5 min-[840px]:col-span-5 min-[840px]:block"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    {selectedBooking.vehicle
                      ? `${selectedBooking.vehicle.name} · ${selectedBooking.vehicle.reg_number}`
                      : '—'}
                  </p>
                  <h2 className="break-words text-lg leading-snug font-bold text-[var(--text)]">
                    {selectedBooking.customer?.name ?? '—'}
                  </h2>
                </div>
                <BookingStatusBadge
                  status={selectedBooking.status}
                  fullyPaid={bookingFullyPaid(selectedBooking)}
                />
              </div>

              <div className="space-y-2 text-sm">
                <p className="font-semibold text-[var(--text)]">
                  {selectedBooking.pickup}
                  {selectedBooking.drop_place ? ` → ${selectedBooking.drop_place}` : ''}
                </p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatTripDateSpan(selectedBooking.start_at, selectedBooking.end_at)}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--surface-sunken)] p-3 text-xs tabular-nums">
                <div>
                  <p className="text-[var(--text-muted)]">{t.bookings.totalLabel}</p>
                  <p className="font-bold text-[var(--text)]">
                    {formatINR(bookingTotal(selectedBooking))}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">{t.bookings.paidLabel}</p>
                  <p className="font-bold text-[var(--success)]">
                    {formatINR(bookingReceived(selectedBooking))}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">{t.bookings.balanceLabel}</p>
                  <p
                    className={`font-bold ${
                      bookingBalance(selectedBooking) > 0
                        ? 'text-[var(--warning)]'
                        : 'text-[var(--success)]'
                    }`}
                  >
                    {formatINR(bookingBalance(selectedBooking))}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  to={`/bookings/${selectedBooking.id}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)]"
                >
                  {t.calendar.openBooking}
                </Link>
                {selectedBooking.status === 'completed' ? (
                  <Link
                    to={`/bookings/${selectedBooking.id}/bill`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 text-xs font-semibold text-[var(--text)]"
                  >
                    <Icon name="bills" size={16} />
                    <span>{t.bookings.detail.billButton}</span>
                  </Link>
                ) : null}
                {!['cancelled', 'completed'].includes(selectedBooking.status) && (
                  <Link
                    to={`/bookings/${selectedBooking.id}/edit`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)]"
                  >
                    <Icon name="edit" size={16} />
                    <span>{t.common.edit}</span>
                  </Link>
                )}
              </div>
            </aside>
          ) : null}
        </div>
      )}

      {/* Sort, Car & Date Range Filter Bottom Sheet */}
      <BottomSheet
        open={filterSheetOpen}
        title={`${t.common.filter} & ${t.common.sort}`}
        onClose={() => setFilterSheetOpen(false)}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              {t.common.sort}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'newest', label: 'Newest' },
                  { id: 'oldest', label: 'Oldest' },
                  { id: 'highest_balance', label: 'Top Due' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold ${
                    sortBy === opt.id
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {vehicleOptions.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                {t.vehicles.title}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setVehicleFilter('all')}
                  className={`min-h-[40px] rounded-full border px-3 text-xs font-semibold ${
                    vehicleFilter === 'all'
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                  }`}
                >
                  {t.common.all}
                </button>
                {vehicleOptions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVehicleFilter(v.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                      vehicleFilter === v.id
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: v.color }}
                    />
                    <span>{v.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">
                {t.bookings.dateRangeFromLabel}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">
                {t.bookings.dateRangeToLabel}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setVehicleFilter('all');
                setFromDate('');
                setToDate('');
                setSortBy('newest');
              }}
              className="min-h-[46px] flex-1 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--text)]"
            >
              {t.common.clear}
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="min-h-[46px] flex-1 rounded-xl bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)]"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Long-Press / 3-dot Quick Actions Bottom Sheet */}
      <BottomSheet
        open={Boolean(actionSheetBooking)}
        title={actionSheetBooking?.customer?.name ?? t.common.moreActions}
        onClose={() => setActionSheetBooking(null)}
        size="sm"
      >
        {actionSheetBooking ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                const id = actionSheetBooking.id;
                setActionSheetBooking(null);
                navigate(`/bookings/${id}`);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-sunken)]"
            >
              <Icon name="bookings" size={18} />
              <span>{t.calendar.openBooking}</span>
            </button>
            {!['completed', 'cancelled'].includes(actionSheetBooking.status) && (
              <button
                type="button"
                onClick={() => {
                  const id = actionSheetBooking.id;
                  setActionSheetBooking(null);
                  navigate(`/bookings/${id}/edit`);
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-sunken)]"
              >
                <Icon name="edit" size={18} />
                <span>{t.bookings.detail.editButton}</span>
              </button>
            )}
            {actionSheetBooking.status === 'completed' ? (
              <button
                type="button"
                onClick={() => {
                  const id = actionSheetBooking.id;
                  setActionSheetBooking(null);
                  navigate(`/bookings/${id}/bill`);
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-sunken)]"
              >
                <Icon name="bills" size={18} />
                <span>{t.bookings.detail.billButton}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                const b = actionSheetBooking;
                setActionSheetBooking(null);
                setDeleteTarget(b);
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              <Icon name="layers" size={18} />
              <span>{mobileText(lang)('manage')}</span>
            </button>
          </div>
        ) : null}
      </BottomSheet>

      <StartTripModal
        booking={startTripTarget}
        onClose={() => setStartTripTarget(null)}
        onStarted={(updates) => {
          setBookings((prev) => prev.map((b) => (b.id === updates.id ? { ...b, ...updates } : b)));
          showToast({ message: t.bookings.startTripModal.confirmButton });
        }}
      />

      <OwnerControls
        booking={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onCancelInstead={() => {
          setCancelTarget(deleteTarget);
          setDeleteTarget(null);
        }}
        onChange={(op) => {
          setDeleteTarget(null);
          setSwipedId(null);
          showToast({ message: s(op === 'delete' ? 'removed' : 'changed') });
          void loadBookings();
        }}
      />
      <CancelBookingModal
        booking={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onCancelled={() => {
          setCancelTarget(null);
          void loadBookings();
        }}
      />

      <RecordPaymentModal
        open={Boolean(payModalTarget)}
        booking={payModalTarget}
        onClose={() => setPayModalTarget(null)}
        onSaved={() => {
          showToast({ message: t.bookings.paymentSuccess.title });
          void loadBookings();
        }}
      />
    </Page>
  );
}
