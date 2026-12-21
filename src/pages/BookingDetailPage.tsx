import { mapLabels } from '../i18n/translations';
import { validMap, directions, duration } from '../lib/tripMap';
import { mobileText } from '../i18n/translations';
import { BookingVehiclePhoto } from '../components/VehiclePhoto';
import { tripAction } from '../lib/offlineSync';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BookingConfirmationModal,
  type ConfirmedBookingSummaryData,
} from '../components/BookingConfirmationModal';
import { CancelBookingModal } from '../components/CancelBookingModal';
import { OwnerControls } from '../components/OwnerControls';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { Page } from '../components/Page';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { StartTripModal } from '../components/StartTripModal';
import { ErrorState, LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { buildPublicReceiptUrl, buildWhatsAppUrl } from '../lib/billLinks';
import { partitionVehiclesByAvailability, type BookingSlot } from '../lib/bookingAvailability';
import {
  fetchBookingAuditLogsSafe,
  isMissingSchemaError,
  logAuditEntrySafe,
} from '../lib/bookingPersistence';
import {
  bookingFinance,
  bookingOperationalStatus,
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
  resolveInvoiceStatus,
} from '../lib/customerBalance';
import {
  extractIstTimeHHMM,
  extractWholeDayDates,
  formatTripScheduleSpan,
  scheduleRangeIso,
} from '../lib/dateRangeIst';
import { getDbErrorKind } from '../lib/dbErrors';
import { calculateJourneyProfit } from '../lib/fare';
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  formatINR,
  toISTDateInput,
  toTelHref,
} from '../lib/format';
import { enqueueOfflineMutation } from '../lib/offlineSync';
import {
  buildBookingConfirmationText,
  buildThreeDayReminderText,
  makeIdempotencyKey,
  markPaymentReminderSentToday,
  reverseBookingPayment,
} from '../lib/paymentService';
import { supabase } from '../lib/supabase';
import type {
  AuditLogRecord,
  BillRecord,
  BookingVehicleRecord,
  BookingWithRelations,
  Expense,
  ExpenseType,
  PaymentMode,
  PaymentSummary,
  Vehicle,
} from '../types/database';

const EXPENSE_TYPES: ExpenseType[] = [
  'petrol',
  'diesel',
  'cng',
  'ev_charging',
  'toll_tax',
  'driver_allowance',
  'service',
  'other',
];

const PAYMENT_MODES: PaymentMode[] = ['cash', 'upi', 'bank', 'card', 'cheque', 'other'];

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t, lang } = usePreferences();
  const { showToast } = useToast();

  const [booking, setBooking] = useState<BookingWithRelations | null>(null);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [bookingVehicles, setBookingVehicles] = useState<BookingVehicleRecord[]>([]);
  const [bookingExpenses, setBookingExpenses] = useState<Expense[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [allVehicles, setAllVehicles] = useState<Vehicle[]>([]);
  const [allSlots, setAllSlots] = useState<BookingSlot[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals & sheets
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(new URLSearchParams(window.location.search).get('review')==='trip');
  const [payModalMode, setPayModalMode] = useState<'collect' | 'booking_fee' | 'refund' | null>(
    null,
  );
  const [receiptTarget, setReceiptTarget] = useState<PaymentSummary | null>(null);
  const [reverseTarget, setReverseTarget] = useState<PaymentSummary | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);
  const [confirmDocModal, setConfirmDocModal] = useState<ConfirmedBookingSummaryData | null>(null);

  // Reschedule modal
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rsStartDate, setRsStartDate] = useState('');
  const [rsStartTime, setRsStartTime] = useState('08:00');
  const [rsReturnDate, setRsReturnDate] = useState('');
  const [rsReturnTime, setRsReturnTime] = useState('20:00');
  const [rsReturnKnown, setRsReturnKnown] = useState(true);
  const [rescheduling, setRescheduling] = useState(false);

  // Journey expense modal
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expType, setExpType] = useState<ExpenseType>('diesel');
  const [expAmount, setExpAmount] = useState('');
  const [expMode, setExpMode] = useState<PaymentMode>('cash');
  const [expDate, setExpDate] = useState(() => toISTDateInput());
  const [expRecoverable, setExpRecoverable] = useState(false);
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // Odometer quick editor
  const [startOdo, setStartOdo] = useState('');
  const [endOdo, setEndOdo] = useState('');
  const [savingMeter, setSavingMeter] = useState(false);

  const todayYmd = useMemo(() => toISTDateInput(), []);

  const loadBooking = useCallback(async () => {
    if (!supabase || !id) return;
    setLoading(true);
    setError(null);
    try {
      const [bRes, billsRes, vRes, slotRes, logs] = await Promise.all([
        supabase
          .from('bookings')
          .select('*, vehicle:vehicles(*), customer:customers(*), payments(*)')
          .eq('id', id)
          .maybeSingle(),
        supabase
          .from('bills')
          .select('*')
          .eq('booking_id', id)
          .order('created_at', { ascending: false }),
        supabase.from('vehicles').select('*'),
        supabase
          .from('bookings')
          .select(
            'id, vehicle_id, start_at, end_at, status, pickup, drop_place, booking_vehicles(vehicle_id,status)',
          ),
        fetchBookingAuditLogsSafe(id),
      ]);

      if (bRes.error) {
        setError(bRes.error.message);
        return;
      }
      if (!bRes.data) {
        setBooking(null);
        setLoading(false);
        return;
      }

      const row = bRes.data as unknown as BookingWithRelations;
      setBooking(row);
      setBills((billsRes.data ?? []) as BillRecord[]);
      setAllVehicles((vRes.data ?? []) as Vehicle[]);
      setAllSlots((slotRes.data ?? []) as BookingSlot[]);
      setAuditLogs(logs);
      setStartOdo(row.start_odo != null ? String(row.start_odo) : '');
      setEndOdo(row.end_odo != null ? String(row.end_odo) : '');

      const { journeyYmd, returnYmd } = extractWholeDayDates(row.start_at, row.end_at);
      setRsStartDate(journeyYmd);
      setRsStartTime(extractIstTimeHHMM(row.start_at) || '08:00');
      setRsReturnDate(returnYmd);
      setRsReturnTime(extractIstTimeHHMM(row.end_at).replace(/^00:00$/, ''));
      setRsReturnKnown(row.return_time_known ?? true);

      // Optional v3 queries (safe before 003 migration)
      const [bvRes, expRes] = await Promise.all([
        supabase
          .from('booking_vehicles')
          .select('*, vehicle:vehicles(id, name, reg_number, color, fuel_type)')
          .eq('booking_id', id),
        supabase
          .from('expenses')
          .select('*, vehicle:vehicles(id, name, reg_number, color)')
          .eq('booking_id', id)
          .order('spent_on', { ascending: false }),
      ]);

      if (!bvRes.error && bvRes.data) {
        setBookingVehicles(bvRes.data as unknown as BookingVehicleRecord[]);
      } else {
        setBookingVehicles([]);
      }
      if (!expRes.error && expRes.data) {
        setBookingExpenses(expRes.data as unknown as Expense[]);
      } else {
        setBookingExpenses([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const finance = useMemo(() => (booking ? bookingFinance(booking) : null), [booking]);

  const bStatus = booking ? resolveIndependentBookingStatus(booking) : 'confirmed';
  const jStatus = booking ? resolveIndependentJourneyStatus(booking) : 'not_started';
  const invStatus = resolveInvoiceStatus(bills);
  const opStatus = booking ? bookingOperationalStatus(booking, todayYmd) : 'upcoming';

  const activeFinalBill = useMemo(
    () =>
      bills.find(
        (b) =>
          (b.invoice_kind ?? 'final') === 'final' &&
          b.status !== 'replaced' &&
          b.status !== 'cancelled',
      ) ?? null,
    [bills],
  );

  const rescheduleRange = useMemo(
    () =>
      scheduleRangeIso({
        journeyDate: rsStartDate,
        journeyTime: rsStartTime,
        returnDate: rsReturnDate,
        returnTime: rsReturnTime,
        returnTimeKnown: rsReturnKnown,
      }),
    [rsStartDate, rsStartTime, rsReturnDate, rsReturnTime, rsReturnKnown],
  );

  const rescheduleConflict = useMemo(() => {
    if (!booking || !rescheduleRange.valid) return null;
    const avail = partitionVehiclesByAvailability(
      allVehicles,
      allSlots,
      rescheduleRange.startIso,
      rescheduleRange.endIso,
      { excludeBookingId: booking.id, currentVehicleId: booking.vehicle_id },
    );
    return (
      avail.busyVehicles.find(
        (bv) =>
          bv.vehicle.id === booking.vehicle_id ||
          bookingVehicles.some((v) => v.vehicle_id === bv.vehicle.id),
      ) ?? null
    );
  }, [allSlots, allVehicles, booking, bookingVehicles, rescheduleRange]);

  const sortedPayments = useMemo(() => {
    if (!booking) return [];
    return [...(booking.payments ?? [])].sort((a, b) =>
      (b.paid_at ?? b.paid_on).localeCompare(a.paid_at ?? a.paid_on),
    );
  }, [booking]);

  const totalJourneyExpenses = useMemo(
    () => bookingExpenses.reduce((sum, e) => sum + Number(e.amount ?? 0), 0),
    [bookingExpenses],
  );

  const journeyProfit = useMemo(() => {
    if (!finance) return 0;
    const earnedRev =
      jStatus === 'completed'
        ? finance.subtotal
        : bStatus === 'cancelled'
          ? Number(booking?.retained_advance ?? 0)
          : 0;
    const earnedFee =
      bStatus === 'cancelled'
        ? Number(booking?.retained_booking_fee ?? 0)
        : finance.bookingFeePayments;
    return calculateJourneyProfit({
      earnedJourneyRevenue: earnedRev,
      earnedBookingFeeRevenue: earnedFee,
      journeyExpenses: totalJourneyExpenses,
    });
  }, [
    bStatus,
    booking?.retained_advance,
    booking?.retained_booking_fee,
    finance,
    jStatus,
    totalJourneyExpenses,
  ]);

  async function handleSaveMeter(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !booking) return;
    setActionError(null);
    const sVal = startOdo.trim() ? Number(startOdo) : null;
    const eVal = endOdo.trim() ? Number(endOdo) : null;
    if ((sVal != null && sVal < 0) || (eVal != null && eVal < 0)) {
      setActionError(t.bookings.validation.nonNegativeNumber);
      return;
    }
    if (sVal != null && eVal != null && eVal < sVal) {
      setActionError(t.bookings.validation.endOdoLessThanStart);
      return;
    }

    setSavingMeter(true);
    try {
      const actualDist = sVal != null && eVal != null ? Math.round((eVal - sVal) * 10) / 10 : null;
      let res = await supabase
        .from('bookings')
        .update({
          start_odo: sVal,
          end_odo: eVal,
          actual_distance: actualDist,
        })
        .eq('id', booking.id);
      if (res.error && isMissingSchemaError(res.error)) {
        res = await supabase
          .from('bookings')
          .update({ start_odo: sVal, end_odo: eVal })
          .eq('id', booking.id);
      }
      if (res.error) {
        setActionError(res.error.message);
        return;
      }
      showToast({ message: t.bookings.detail.meterSaved });
      await loadBooking();
    } finally {
      setSavingMeter(false);
    }
  }

  async function handleReschedule(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !booking) return;
    setActionError(null);
    if (!rescheduleRange.valid) {
      setActionError(t.bookings.validation.endAfterStart);
      return;
    }
    if (rescheduleConflict) {
      setActionError(t.bookings.doubleBookingError);
      return;
    }

    setRescheduling(true);
    try {
      const queued = await tripAction(
        {
          bookingId: booking.id,
          version: booking.updated_at,
          action: 'reschedule',
          data: {
            start_at: rescheduleRange.startIso,
            end_at: rescheduleRange.endIso,
            return_time_known: rsReturnKnown,
          },
        },
        makeIdempotencyKey('move'),
        booking.pickup,
      );
      if (queued) {
        setRescheduleOpen(false);
        showToast({ message: t.bookingV3.sync.offlineNotice });
        return;
      }
      setRescheduleOpen(false);
      showToast({ message: t.common.save });
      await loadBooking();
    } catch (err) {
      setActionError(
        getDbErrorKind(err) === 'doubleBooking'
          ? t.bookings.doubleBookingError
          : (err as Error).message,
      );
    } finally {
      setRescheduling(false);
    }
  }

  async function handleAddExpense(e: FormEvent) {
    e.preventDefault();
    if (!user || !booking) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setActionError(t.accounts.validation.amountInvalid);
      return;
    }

    setSavingExp(true);
    setActionError(null);
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    try {
      if (isOffline) {
        const key = makeIdempotencyKey('exp');
        await enqueueOfflineMutation({
          id: key,
          idempotencyKey: key,
          kind: 'record_expense',
          summary: `${booking.vehicle?.name ?? 'Vehicle'} · ${formatINR(amt)}`,
          payload: {
            idempotencyKey: key,
            owner_id: user.id,
            vehicle_id: booking.vehicle_id,
            booking_id: booking.id,
            type: expType,
            amount: amt,
            spent_on: expDate,
            payment_method: expMode,
            recoverable_from_customer: expRecoverable,
            note: expNote.trim() || null,
          },
        });
        setExpenseOpen(false);
        setExpAmount('');
        setExpNote('');
        showToast({ message: t.bookingV3.sync.offlineNotice, tone: 'info' });
        return;
      }

      if (!supabase) return;
      let insErr = (
        await supabase.from('expenses').insert({
          owner_id: user.id,
          vehicle_id: booking.vehicle_id,
          booking_id: booking.id,
          type: expType,
          amount: amt,
          spent_on: expDate,
          payment_method: expMode,
          recoverable_from_customer: expRecoverable,
          recovered_charge_applied: expRecoverable,
          note: expNote.trim() || null,
        })
      ).error;

      if (insErr && isMissingSchemaError(insErr)) {
        const legacyType =
          expType === 'petrol' || expType === 'cng' || expType === 'ev_charging'
            ? 'diesel'
            : expType === 'driver_allowance'
              ? 'driver'
              : expType === 'toll_tax'
                ? 'other'
                : expType;
        insErr = (
          await supabase.from('expenses').insert({
            owner_id: user.id,
            vehicle_id: booking.vehicle_id,
            type: legacyType,
            amount: amt,
            spent_on: expDate,
            note: expNote.trim() || null,
          })
        ).error;
      }

      if (insErr) {
        setActionError(insErr.message);
        return;
      }

      await logAuditEntrySafe({
        ownerId: user.id,
        entityType: 'expense',
        entityId: booking.id,
        action: 'journey_expense_added',
        newValue: { type: expType, amount: amt, recoverable: expRecoverable },
        performedBy: profile?.full_name || user.email || null,
      });

      setExpenseOpen(false);
      setExpAmount('');
      setExpNote('');
      setExpRecoverable(false);
      showToast({ message: t.common.save });
      await loadBooking();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setSavingExp(false);
    }
  }

  async function handleReverseTransaction(e: FormEvent) {
    e.preventDefault();
    if (!booking || !reverseTarget || reversing) return;
    setReversing(true);
    setActionError(null);
    try {
      const res = await reverseBookingPayment({
        bookingId: booking.id,
        original: reverseTarget,
        reason: reverseReason,
        actor: profile?.full_name || user?.email || null,
      });
      if (res.error) {
        setActionError(res.error);
        return;
      }
      setReverseTarget(null);
      setReverseReason('');
      showToast({ message: t.bookingV3.actions.reverseTransaction, tone: 'info' });
      await loadBooking();
    } finally {
      setReversing(false);
    }
  }

  if (loading) {
    return (
      <Page title={t.nav.bookings} backTo="/bookings">
        <LoadingState variant="detail" />
      </Page>
    );
  }

  if (error || !booking || !finance) {
    return (
      <Page title={t.bookings.detail.notFoundTitle} backTo="/bookings">
        <ErrorState
          message={error ?? t.bookings.detail.notFoundDescription}
          onRetry={() => void loadBooking()}
        />
      </Page>
    );
  }

  const bookingNo = booking.booking_number || `#${booking.id.slice(0, 6).toUpperCase()}`;
  const fullVehicle = allVehicles.find((v) => v.id === booking.vehicle_id);
  const telHref = toTelHref(booking.customer?.phone);
  const progressPct =
    finance.grandTotalPayable > 0
      ? Math.min(100, Math.round((finance.netPaymentsReceived / finance.grandTotalPayable) * 100))
      : 100;

  const publicReceiptUrl =
    jStatus === 'completed' &&
    activeFinalBill?.id &&
    activeFinalBill.status !== 'draft' &&
    activeFinalBill.public_token &&
    !activeFinalBill.link_revoked &&
    Date.parse(activeFinalBill.link_expires_at ?? '') > Date.now()
      ? buildPublicReceiptUrl(activeFinalBill.id, activeFinalBill.public_token, undefined, false)
      : null;

  const bookingReceiptWaText = buildBookingConfirmationText({
    businessName: profile?.business_name || t.appName,
    booking,
    bookingNumber: bookingNo,
    totalFare: finance.journeyTotal,
    bookingFee: finance.separateBookingFee,
    adjustableAdvancePaid: finance.adjustableFarePayments,
    bookingFeePaid: finance.bookingFeePayments,
    totalReceived: finance.netPaymentsReceived,
    balanceDue: finance.totalOutstanding,
    scheduleLabel: formatTripScheduleSpan(
      booking.start_at,
      booking.end_at,
      booking.return_time_known ?? true,
    ),
    stopsText: Array.isArray(booking.via_stops) ? booking.via_stops.join(' → ') : '',
    receiptUrl: publicReceiptUrl,
  });

  const reminderWaUrl = buildWhatsAppUrl(
    booking.customer?.phone,
    buildThreeDayReminderText({
      businessName: profile?.business_name || t.appName,
      booking,
      balanceDue: finance.totalOutstanding,
      upiId: profile?.upi_id,
    }),
  );

  const section1WaUrl = buildWhatsAppUrl(
    booking.customer?.phone,
    jStatus !== 'completed' || finance.totalOutstanding <= 0
      ? bookingReceiptWaText
      : buildThreeDayReminderText({
          businessName: profile?.business_name || t.appName,
          booking,
          balanceDue: finance.totalOutstanding,
          upiId: profile?.upi_id,
        }),
  );

  function openConfirmationReceiptModal() {
    if (!booking || !finance) return;
    setConfirmDocModal({
      booking,
      bookingNumber: bookingNo,
      businessName: profile?.business_name || t.appName,
      scheduleLabel: formatTripScheduleSpan(
        booking.start_at,
        booking.end_at,
        booking.return_time_known ?? true,
      ),
      stopsText: Array.isArray(booking.via_stops) ? booking.via_stops.join(' → ') : '',
      totalFare: finance.journeyTotal,
      bookingFee: finance.separateBookingFee,
      adjustableAdvancePaid: finance.adjustableFarePayments,
      bookingFeePaid: finance.bookingFeePayments,
      totalReceived: finance.netPaymentsReceived,
      balanceDue: finance.totalOutstanding,
      isDraft: bStatus === 'draft',
      hideViewBooking: true,
      receiptUrl: publicReceiptUrl,
    });
  }

  const cardClass =
    'space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] shadow-[var(--shadow-sm)]';
  const route = booking.pricing_snapshot?.route_map;
  const mapText = mapLabels(lang);
  const stickyBtnClass =
    'inline-flex min-h-[48px] flex-auto items-center justify-center gap-1 rounded-full px-3 text-xs font-bold whitespace-nowrap shadow-[var(--shadow-sm)] transition active:scale-[0.98] sm:gap-1.5 sm:px-4 sm:text-sm';

  return (
    <Page
      title={bookingNo}
      backTo="/bookings"
      actions={
        <div className="flex items-center gap-1.5">
          {!['cancelled', 'completed'].includes(booking.status) && (
            <Link
              to={`/bookings/${booking.id}/edit`}
              aria-label={t.bookings.detail.editButton}
              className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
            >
              <Icon name="edit" size={16} />
            </Link>
          )}
        </div>
      }
      stickyBar={
        <StickyActionBar>
          {bStatus === 'confirmed' && finance.totalOutstanding > 0 ? (
            <button
              type="button"
              onClick={() => setPayModalMode('collect')}
              className={`${stickyBtnClass} bg-[var(--success)] text-[var(--on-success)]`}
            >
              <Icon name="wallet" size={16} className="shrink-0" />
              <span>{t.bookingV3.actions.recordPaymentShort}</span>
            </button>
          ) : null}

          {bStatus === 'confirmed' && !booking.archived_at && jStatus === 'not_started' ? (
            <button
              type="button"
              onClick={() => setStartModalOpen(true)}
              className={`${stickyBtnClass} bg-[var(--accent)] text-[var(--on-accent)]`}
            >
              <Icon name="play" size={16} className="shrink-0" />
              <span>{t.bookingV3.actions.startJourneyShort}</span>
            </button>
          ) : null}

          {bStatus !== 'cancelled' && jStatus === 'in_progress' ? (
            <button
              type="button"
              onClick={() => navigate(`/bookings/${booking.id}/settle`)}
              className={`${stickyBtnClass} bg-[var(--accent)] text-[var(--on-accent)]`}
            >
              <Icon name="checkCircle" size={16} className="shrink-0" />
              <span>{t.bookingV3.actions.completeJourneyShort}</span>
            </button>
          ) : null}

          {jStatus === 'completed' ? (
            <Link
              to={`/bookings/${booking.id}/bill`}
              className={`${stickyBtnClass} bg-[var(--primary)] text-[var(--on-primary)]`}
            >
              <Icon name="bills" size={16} className="shrink-0" />
              <span>{t.bookings.detail.billButton}</span>
            </Link>
          ) : null}
        </StickyActionBar>
      }
    >
      <div className="space-y-4">
        <OfflineSyncBanner onSynced={() => void loadBooking()} />

        {actionError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            {actionError}
          </div>
        ) : null}

        {/* Overdue Completion Suggestion (never auto-completed without owner review) */}
        {opStatus === 'overdue_completion' && jStatus === 'in_progress' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] px-4 py-3 text-xs text-[var(--warning)]">
            <span className="font-bold">{t.bookingV3.statuses.operational.overdue_completion}</span>
            <button
              type="button"
              onClick={() => navigate(`/bookings/${booking.id}/settle`)}
              className="min-h-[38px] rounded-xl bg-[var(--primary)] px-3 font-bold text-[var(--on-primary)]"
            >
              {t.bookingV3.actions.completeJourney}
            </button>
          </div>
        ) : null}

        <button className="archive-link" onClick={() => setDeleteModalOpen(true)}>
          <Icon name={booking.archived_at ? 'archive' : 'layers'} size={18} />
          {booking.archived_at ? mobileText(lang)('archived') + ' · ' : ''}
          {mobileText(lang)('manage')}
          <Icon name="chevronRight" size={16} />
        </button>
        {/* SECTION 1: Booking Header, Vehicle Card & Independent Statuses */}
        <section className={cardClass + " detail54"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--text)]">
              {bookingNo}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                bStatus === 'cancelled'
                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  : jStatus === 'completed' || bStatus === 'confirmed'
                    ? 'bg-[var(--success-soft)] text-[var(--success)]'
                    : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {t.bookingV3.statuses.operational[opStatus]}
            </span>
          </div>

          {/* Primary Vehicle Hero Card */}
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--accent)]/45 bg-[var(--surface-sunken)]/90 p-3">
            <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface)]/90 p-1">
              <BookingVehiclePhoto vehicle={booking.vehicle} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-heading text-sm font-extrabold text-[var(--text)]">
                {booking.vehicle?.name ??
                  bookingVehicles[0]?.vehicle?.name ??
                  bookingVehicles[0]?.vehicle_snapshot?.name ??
                  '—'}
              </p>
              <p className="font-mono text-xs text-[var(--text-muted)]">
                {booking.vehicle
                  ? `${booking.vehicle.reg_number}${
                      fullVehicle?.seats ? ` · ${fullVehicle.seats} ${t.common.seatsUnit}` : ''
                    }`
                  : (bookingVehicles[0]?.vehicle?.reg_number ?? '—')}
              </p>
              {booking.vehicle?.fuel_type ? (
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t.vehicles.fuelTypes[booking.vehicle.fuel_type]}
                </p>
              ) : null}
            </div>
            {!['cancelled', 'completed'].includes(booking.status) && (
              <Link
                to={`/bookings/${booking.id}/edit`}
                aria-label={t.bookings.detail.editButton}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <Icon name="chevronRight" size={18} />
              </Link>
            )}
          </div>

          {/* Compact Key-Value Summary Rows */}
          <dl className="divide-y divide-[var(--border)]/60 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/70 px-3.5 py-1 text-xs">
            <div className="flex items-center justify-between gap-2.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Icon name="user" size={16} className="shrink-0 text-[var(--accent)]" />
                <div className="min-w-0">
                  <dt className="text-[11px] text-[var(--text-muted)]">
                    {t.bookingV3.wizard.reviewCustomer}
                  </dt>
                  <dd className="font-bold text-[var(--text)]">{booking.customer?.name ?? '—'}</dd>
                </div>
              </div>
              {telHref ? (
                <a
                  href={telHref}
                  aria-label={t.customers.callButton}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] transition active:scale-[0.96]"
                >
                  <Icon name="phone" size={16} />
                </a>
              ) : null}
            </div>
            <div className="flex items-start gap-2.5 py-2.5">
              <Icon name="calendar" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[11px] text-[var(--text-muted)]">
                  {t.bookingV3.detailLabels.scheduledTrip}
                </dt>
                <dd className="font-semibold text-[var(--text)] tabular-nums">
                  {formatTripScheduleSpan(
                    booking.start_at,
                    booking.end_at,
                    booking.return_time_known ?? true,
                  )}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5 py-2.5">
              <Icon name="route" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[11px] text-[var(--text-muted)]">
                  {t.bookingV3.detailLabels.routeLabel}
                </dt>
                <dd className="font-semibold text-[var(--text)]">
                  {[
                    booking.pickup,
                    ...(Array.isArray(booking.via_stops) ? booking.via_stops : []),
                    booking.drop_place,
                  ]
                    .filter(Boolean)
                    .join(' → ')}{' '}
                  ({finance.km} KM)
                  {validMap(route) && (
                    <div className="mt-2 text-sm">
                      <p>
                        {mapText.one} · {(route.meters / 1000).toFixed(1)} km ·{' '}
                        {duration(route.seconds)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <a
                          className="sb-action"
                          target="_blank"
                          rel="noreferrer"
                          href={directions(route.points)}
                        >
                          <Icon name="route" />
                          {mapText.navigate}
                        </a>
                        <a
                          className="sb-action"
                          target="_blank"
                          rel="noreferrer"
                          href={
                            'https://wa.me/?text=' + encodeURIComponent(directions(route.points))
                          }
                        >
                          <Icon name="message" />
                          {mapText.share}
                        </a>
                      </div>
                    </div>
                  )}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5 py-2.5">
              <Icon name="rupee" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 flex-1">
                <dt className="text-[11px] text-[var(--text-muted)]">
                  {t.bookingV3.wizard.reviewModel}
                </dt>
                <dd className="font-semibold text-[var(--text)]">
                  {t.bookings.fareTypes[booking.fare_type]}
                </dd>
              </div>
            </div>
          </dl>

          {/* 4 Independent Status Badges */}
          <div className="statuses52 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--surface-sunken)] p-2.5">
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.bookingStatus}
              </p>
              <p className="font-bold text-[var(--text)]">
                {t.bookingV3.statuses.booking[bStatus]}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-2.5">
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.journeyStatus}
              </p>
              <p className="font-bold text-[var(--text)]">
                {t.bookingV3.statuses.journey[jStatus]}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-2.5">
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.paymentStatus}
              </p>
              <p className="font-bold text-[var(--text)]">
                {t.bookingV3.statuses.payment[finance.paymentStatus]}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-2.5">
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.invoiceStatus}
              </p>
              <p className="font-bold text-[var(--text)]">
                {t.bookingV3.statuses.invoice[invStatus]}
              </p>
            </div>
          </div>

          {/* Quick Share / WhatsApp / Print + Journey Actions */}
          {bStatus === 'confirmed' ? (
            <div className="space-y-2 pt-1">
              <div className="quick52 grid grid-flow-col auto-cols-fr gap-2">
                <button
                  type="button"
                  onClick={openConfirmationReceiptModal}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-2 text-[11px] font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
                >
                  <Icon name="share" size={18} />
                  <span>{t.bill.shareButton}</span>
                </button>
                {bStatus === 'confirmed' && jStatus !== 'completed' && !publicReceiptUrl ? (
                  <button
                    type="button"
                    onClick={openConfirmationReceiptModal}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-2 text-[11px] font-semibold text-[var(--text)] transition hover:border-[var(--success)]"
                  >
                    <Icon name="message" size={18} className="text-[var(--success)]" />
                    <span>{t.bill.whatsappButton}</span>
                  </button>
                ) : (
                  <a
                    href={section1WaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (jStatus === 'completed' && finance.totalOutstanding > 0) {
                        markPaymentReminderSentToday(booking.id, todayYmd);
                      }
                    }}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-2 text-[11px] font-semibold text-[var(--text)] transition hover:border-[var(--success)]"
                  >
                    <Icon name="message" size={18} className="text-[var(--success)]" />
                    <span>{t.bill.whatsappButton}</span>
                  </a>
                )}
                {jStatus === 'completed' && (
                  <Link
                    to={`/bookings/${booking.id}/bill`}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-2 text-[11px] font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
                  >
                    <Icon name="print" size={18} />
                    <span>{t.bill.printButton}</span>
                  </Link>
                )}
                {jStatus === 'not_started' && (
                  <button
                    type="button"
                    onClick={() => setRescheduleOpen(true)}
                    className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-1 py-2 text-[11px] font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
                  >
                    <Icon name="calendar" size={18} />
                    <span className="truncate max-w-full">{t.bookingV3.actions.reschedule}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {jStatus === 'in_progress' ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/bookings/${booking.id}/settle`)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-3 text-xs font-bold text-[var(--success)]"
                  >
                    <Icon name="check" size={16} />
                    <span>{t.bookingV3.actions.completeJourney}</span>
                  </button>
                ) : null}
                {jStatus !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 text-xs font-bold text-[var(--danger)]"
                  >
                    <Icon name="x" size={16} />
                    <span>{t.bookings.detail.cancelBookingButton}</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </section>

        {/* SECTION 2: Financial Overview */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              {t.bookingV3.sections.financialOverview}
            </h3>
            {finance.totalOutstanding > 0 && bStatus === 'confirmed' ? (
              <div className="flex flex-wrap gap-2">
                <a
                  href={reminderWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => markPaymentReminderSentToday(booking.id, todayYmd)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-3 text-xs font-bold text-[var(--success)]"
                >
                  <Icon name="message" size={16} />
                  <span>{t.bookingV3.actions.sendReminderWhatsApp}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPayModalMode('collect')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)]"
                >
                  <Icon name="wallet" size={16} />
                  <span>{t.bookingV3.actions.recordPayment}</span>
                </button>
              </div>
            ) : finance.refundDue > 0 ? (
              <button
                type="button"
                onClick={() => setPayModalMode('refund')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--info)] px-3 text-xs font-bold text-[var(--on-info)]"
              >
                <Icon name="undo" size={16} />
                <span>
                  {t.bookingV3.actions.issueRefund} ({formatINR(finance.refundDue)})
                </span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--surface-sunken)] p-3">
              <p className="text-[var(--text-muted)]">{t.bookingV3.wizard.grandTotalPayable}</p>
              <p className="text-base font-extrabold text-[var(--text)]">
                {formatINR(finance.grandTotalPayable)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-3">
              <p className="text-[var(--text-muted)]">{t.bookingV3.detailLabels.totalReceived}</p>
              <p className="text-base font-extrabold text-[var(--success)]">
                {formatINR(finance.netPaymentsReceived)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-3">
              <p className="text-[var(--text-muted)]">
                {finance.refundDue > 0
                  ? t.bookingV3.detailLabels.excessRefundDue
                  : t.bookingV3.detailLabels.outstandingBalance}
              </p>
              <p
                className={`text-base font-extrabold ${
                  finance.totalOutstanding > 0
                    ? 'text-[var(--warning)]'
                    : finance.refundDue > 0
                      ? 'text-[var(--info)]'
                      : 'text-[var(--success)]'
                }`}
              >
                {formatINR(finance.refundDue > 0 ? finance.refundDue : finance.totalOutstanding)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-sunken)] p-3">
              <p className="text-[var(--text-muted)]">{t.bookingV3.wizard.bookingFeeSeparate}</p>
              <p className="text-base font-bold text-[var(--accent)]">
                {formatINR(finance.separateBookingFee)}
              </p>
              {finance.separateBookingFee > 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  {t.bookingV3.detailLabels.paidTag}: {formatINR(finance.bookingFeePayments)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
              <span>{t.bookingV3.detailLabels.paymentProgress}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]">
              <div
                className="h-full rounded-full bg-[var(--success)] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* SECTION 3 & 4: Customer & Schedule */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={cardClass}>
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                {t.bookingV3.sections.customerInfo}
              </h3>
              <Link
                to="/customers"
                className="text-xs font-bold text-[var(--accent)] underline-offset-2 hover:underline"
              >
                {t.bookingV3.sections.customerLedger}
              </Link>
            </div>
            <div className="space-y-1 text-sm">
              <p className="font-bold text-[var(--text)]">{booking.customer?.name ?? '—'}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="font-mono">
                  {booking.customer?.phone ?? '—'}
                  {booking.customer?.alternate_phone
                    ? ` / ${booking.customer.alternate_phone}`
                    : ''}
                </span>
                {telHref ? (
                  <a
                    href={telHref}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[var(--success)] px-2.5 font-bold text-[var(--on-success)]"
                  >
                    <Icon name="phone" size={16} />
                    <span>{t.customers.callButton}</span>
                  </a>
                ) : null}
              </div>
              {booking.customer?.address ? (
                <p className="text-xs text-[var(--text-muted)]">{booking.customer.address}</p>
              ) : null}
              {booking.customer?.notes ? (
                <p className="text-xs text-[var(--text-muted)]">{booking.customer.notes}</p>
              ) : null}
            </div>
          </section>

          <section className={cardClass}>
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              {t.bookingV3.sections.journeySchedule}
            </h3>
            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookingV3.fields.bookingDate}</dt>
                <dd className="font-bold text-[var(--text)] tabular-nums">
                  {formatDateDDMMYYYY(booking.booking_date ?? booking.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookingV3.fields.paymentDueDate}</dt>
                <dd className="font-semibold text-[var(--text)] tabular-nums">
                  {booking.payment_due_date ? formatDateDDMMYYYY(booking.payment_due_date) : '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[var(--text-muted)]">
                  {t.bookingV3.detailLabels.scheduledTrip}
                </dt>
                <dd className="font-bold text-[var(--text)]">
                  {formatTripScheduleSpan(
                    booking.start_at,
                    booking.end_at,
                    booking.return_time_known ?? true,
                  )}
                </dd>
              </div>
              {booking.actual_start_at || booking.started_at ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {t.bookingV3.detailLabels.actualStart}
                  </dt>
                  <dd className="font-semibold text-[var(--success)]">
                    {formatDateTimeIST(booking.actual_start_at ?? booking.started_at)}
                  </dd>
                </div>
              ) : null}
              {booking.actual_return_at || booking.completed_at ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {t.bookingV3.detailLabels.actualReturn}
                  </dt>
                  <dd className="font-semibold text-[var(--text)]">
                    {formatDateTimeIST(booking.actual_return_at ?? booking.completed_at)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>

        {/* SECTION 5: Vehicle, Route & Meter Readings */}
        <section className={cardClass}>
          <h3 className="font-heading text-sm font-bold text-[var(--text)]">
            {t.bookingV3.sections.vehicleRoute}
          </h3>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[var(--text-muted)]">{t.bookingV3.detailLabels.vehiclesHeading}</p>
              <p className="font-bold text-[var(--text)]">
                {bookingVehicles.length > 0
                  ? bookingVehicles
                      .map(
                        (bv) =>
                          `${bv.vehicle?.name ?? bv.vehicle_snapshot?.name ?? 'Vehicle'} (${bv.vehicle?.reg_number ?? bv.vehicle_snapshot?.reg_number ?? ''})`,
                      )
                      .join(', ')
                  : booking.vehicle
                    ? `${booking.vehicle.name} (${booking.vehicle.reg_number})`
                    : '—'}
              </p>
              <p className="mt-1 text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.journeyTypeLabel}:{' '}
                <strong className="text-[var(--text)]">
                  {t.bookingV3.fields.journeyType[booking.journey_type ?? 'two_way']}
                </strong>
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">{t.bookingV3.detailLabels.routeLabel}</p>
              <p className="font-bold text-[var(--text)]">
                {booking.vehicle_start_location
                  ? `Garage (${booking.vehicle_start_location}) → `
                  : ''}
                {[
                  booking.pickup,
                  ...(Array.isArray(booking.via_stops) ? booking.via_stops : []),
                  booking.drop_place,
                ]
                  .filter(Boolean)
                  .join(' → ')}
              </p>
              <p className="mt-1 text-[var(--text-muted)] tabular-nums">
                {t.bookingV3.detailLabels.chargeableLabel}:{' '}
                <strong className="text-[var(--text)]">{finance.km} KM</strong>
                {Number(booking.repositioning_km ?? 0) > 0
                  ? ` (incl. ${booking.repositioning_km} KM repositioning)`
                  : ''}
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveMeter(e)}
            className="grid gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-3 sm:items-end"
          >
            <div>
              <label className="block text-xs text-[var(--text-muted)]">
                {t.bookingV3.fields.openingOdometer}
              </label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={startOdo}
                onChange={(e) => setStartOdo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)]">
                {t.bookingV3.fields.closingOdometer}
              </label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={endOdo}
                onChange={(e) => setEndOdo(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
            <button
              type="submit"
              disabled={savingMeter}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"
            >
              {savingMeter ? t.common.saving : t.bookings.detail.saveMeterButton}
            </button>
          </form>
        </section>

        {/* SECTION 6: Fare Breakdown */}
        <section className={cardClass}>
          <h3 className="font-heading text-sm font-bold text-[var(--text)]">
            {t.bookingV3.sections.fareBreakdown}
          </h3>
          <div className="space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                Pricing Model ({t.bookings.fareTypes[booking.fare_type]})
              </span>
              <span className="font-bold text-[var(--text)]">
                {formatINR(finance.finalApprovedFare)}
              </span>
            </div>
            {booking.final_approved_fare != null &&
            booking.estimated_fare != null &&
            booking.final_approved_fare !== booking.estimated_fare ? (
              <div className="flex justify-between text-[var(--text-muted)]">
                <span>{t.bookingV3.detailLabels.originalEstimatedFare}</span>
                <span>{formatINR(Number(booking.estimated_fare))}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.additionalCharges}
              </span>
              <span className="font-semibold text-[var(--text)]">
                {formatINR(finance.additionalCharges)}
              </span>
            </div>
            {finance.discount > 0 ? (
              <div className="flex justify-between text-[var(--success)]">
                <span>
                  {t.bookings.discountSummaryLabel}{' '}
                  {booking.discount_type === 'percentage'
                    ? `(${booking.discount_value ?? 0}%)`
                    : ''}
                </span>
                <span>− {formatINR(finance.discount)}</span>
              </div>
            ) : null}
            {finance.gst > 0 ? (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">
                  {t.bookings.gstAmountLabel} ({booking.gst_rate ?? 0}%)
                </span>
                <span className="font-semibold text-[var(--text)]">{formatINR(finance.gst)}</span>
              </div>
            ) : null}
            {finance.separateBookingFee > 0 ? (
              <div className="flex justify-between text-[var(--accent)]">
                <span>{t.bookingV3.detailLabels.separateNonAdjustableFee}</span>
                <span className="font-bold">+ {formatINR(finance.separateBookingFee)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-extrabold">
              <span className="text-[var(--text)]">
                {t.bookingV3.detailLabels.grandTotalPayable}
              </span>
              <span className="text-[var(--text)]">{formatINR(finance.grandTotalPayable)}</span>
            </div>
          </div>
        </section>

        {/* SECTION 7: Payment History & Receipts */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              {t.bookingV3.sections.paymentHistory} ({sortedPayments.length})
            </h3>
            {bStatus === 'confirmed' ? (
              <button
                type="button"
                onClick={() => setPayModalMode('collect')}
                className="min-h-[38px] rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)]"
              >
                + {t.bookingV3.actions.recordPayment}
              </button>
            ) : null}
          </div>

          {sortedPayments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">{t.bookings.detail.noPaymentsYet}</p>
          ) : (
            <div className="space-y-2.5">
              {sortedPayments.map((p) => {
                const isReversed = p.transaction_status === 'reversed';
                const isNeg = Number(p.amount) < 0;
                const cat =
                  p.category ?? (p.adjusts_bill === false ? 'booking_fee' : 'partial_payment');
                const alloc = p.allocation ?? (p.adjusts_bill === false ? 'booking_fee' : 'fare');
                return (
                  <div
                    key={p.id}
                    className={`space-y-2 rounded-xl border p-3 text-xs ${
                      isReversed
                        ? 'border-[var(--border)] bg-[var(--surface-sunken)]/50 opacity-60'
                        : 'border-[var(--border)] bg-[var(--surface-sunken)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[var(--text)]">
                          {t.bookingV3.paymentCategories[cat]}{' '}
                          <span className="font-normal text-[var(--text-muted)]">
                            ({t.bookingV3.paymentAllocations[alloc]})
                          </span>
                        </p>
                        <p className="text-[var(--text-muted)] tabular-nums">
                          {p.receipt_number ? `${p.receipt_number} · ` : ''}
                          {t.bookings.paymentModes[p.mode]} ·{' '}
                          {p.paid_at ? formatDateTimeIST(p.paid_at) : formatDateDDMMYYYY(p.paid_on)}
                          {p.reference ? ` · Ref: ${p.reference}` : ''}
                        </p>
                        {p.note ? <p className="text-[var(--text-muted)]">{p.note}</p> : null}
                      </div>
                      <div className="text-right tabular-nums">
                        <p
                          className={`text-sm font-extrabold ${
                            isNeg ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                          }`}
                        >
                          {formatINR(Number(p.amount))}
                        </p>
                        {isReversed ? (
                          <span className="text-[11px] font-bold text-[var(--danger)]">
                            Reversed
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {!isReversed && p.category !== 'reversal' ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setReceiptTarget(p)}
                          className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold text-[var(--text)]"
                        >
                          {t.bookingV3.actions.viewReceipt}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReverseTarget(p);
                            setReverseReason('');
                          }}
                          className="min-h-[36px] rounded-lg border border-[var(--danger)]/35 px-2.5 font-semibold text-[var(--danger)]"
                        >
                          {t.bookingV3.actions.reverseTransaction}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 8: Journey Expenses & Profit */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-sm font-bold text-[var(--text)]">
              {t.bookingV3.sections.journeyExpenses} ({bookingExpenses.length})
            </h3>
            <button
              type="button"
              onClick={() => setExpenseOpen(true)}
              className="min-h-[38px] rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-[var(--on-primary)]"
            >
              + {t.bookingV3.actions.addExpense}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-sunken)] p-3 text-xs tabular-nums">
            <div>
              <p className="text-[var(--text-muted)]">{t.bookingV3.detailLabels.journeyExpenses}</p>
              <p className="font-extrabold text-[var(--warning)]">
                {formatINR(totalJourneyExpenses)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">{t.bookingV3.detailLabels.journeyProfit}</p>
              <p
                className={`font-extrabold ${
                  journeyProfit >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                {formatINR(journeyProfit)}
              </p>
            </div>
          </div>

          {bookingExpenses.length > 0 ? (
            <div className="space-y-2">
              {bookingExpenses.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-[var(--text)]">
                      {t.accounts.types[ex.type] ?? ex.type}
                      {ex.recoverable_from_customer ? ' · Recoverable' : ''}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {formatDateDDMMYYYY(ex.spent_on)}
                      {ex.note ? ` · ${ex.note}` : ''}
                    </p>
                  </div>
                  <span className="font-bold text-[var(--text)] tabular-nums">
                    {formatINR(Number(ex.amount))}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* SECTION 9: Invoice & Receipts */}
        <section className={cardClass}>
          <h3 className="font-heading text-sm font-bold text-[var(--text)]">
            {t.bookingV3.sections.invoiceReceipts}
          </h3>
          <div className="flex flex-wrap gap-2">
            {jStatus === 'completed' && (
              <Link
                to={`/bookings/${booking.id}/bill`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-[var(--on-primary)]"
              >
                <Icon name="bills" size={16} />
                <span>
                  {activeFinalBill
                    ? `${activeFinalBill.bill_number} (${t.bookingV3.statuses.invoice[invStatus]})`
                    : jStatus === 'completed'
                      ? t.bill.title
                      : t.bookingV3.actions.downloadConfirmation}
                </span>
              </Link>
            )}
            {bStatus === 'confirmed' ? (
              <button
                type="button"
                onClick={openConfirmationReceiptModal}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--success)] px-4 text-xs font-bold text-[var(--on-success)]"
              >
                <Icon name="message" size={16} />
                <span>{t.bookings.confirmation.shareWhatsappReceipt}</span>
              </button>
            ) : null}
            {jStatus === 'completed' && finance.separateBookingFee > 0 ? (
              <Link
                to={`/bookings/${booking.id}/bill?kind=booking_fee`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--text)]"
              >
                <Icon name="receipt" size={16} />
                <span>{t.bookingV3.detailLabels.separateFeeInvoiceLink}</span>
              </Link>
            ) : null}
          </div>
        </section>

        {/* SECTION 10: Activity Timeline & Permanent Delete */}
        <section className={cardClass}>
          <h3 className="font-heading text-sm font-bold text-[var(--text)]">
            {t.bookingV3.sections.activityTimeline}
          </h3>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Created on {formatDateTimeIST(booking.created_at ?? booking.start_at)}
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {auditLogs.map((log) => (
                <li
                  key={log.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2"
                >
                  <p className="font-bold text-[var(--text)]">{log.action.replace(/_/g, ' ')}</p>
                  <p className="text-[var(--text-muted)]">
                    {formatDateTimeIST(log.created_at)}
                    {log.performed_by ? ` · ${log.performed_by}` : ''}
                    {log.reason ? ` · "${log.reason}"` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--danger)]/35 px-3.5 text-xs font-bold text-[var(--danger)]"
            >
              <Icon name="layers" size={16} />
              <span>{mobileText(lang)('manage')}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Modals */}
      <StartTripModal
        booking={startModalOpen ? booking : null}
        onClose={() => setStartModalOpen(false)}
        onStarted={() => void loadBooking()}
      />

      <CancelBookingModal
        booking={cancelModalOpen ? booking : null}
        onClose={() => setCancelModalOpen(false)}
        onCancelled={() => void loadBooking()}
      />

      <RecordPaymentModal
        open={payModalMode !== null}
        booking={booking}
        invoiceId={jStatus === 'completed' ? (activeFinalBill?.id ?? null) : null}
        initialMode={payModalMode ?? 'collect'}
        onClose={() => setPayModalMode(null)}
        onSaved={(savedPay) => {
          setReceiptTarget(savedPay);
          void loadBooking();
        }}
      />

      <PaymentReceiptModal
        open={Boolean(receiptTarget)}
        booking={booking}
        payment={receiptTarget}
        businessName={profile?.business_name || t.appName}
        remainingBalance={finance.totalOutstanding}
        onClose={() => setReceiptTarget(null)}
      />

      <BookingConfirmationModal data={confirmDocModal} onClose={() => setConfirmDocModal(null)} />

      {/* Reverse Payment Modal */}
      <Modal
        open={Boolean(reverseTarget)}
        title={t.bookingV3.actions.reverseTransaction}
        onClose={() => setReverseTarget(null)}
        size="sm"
      >
        <form onSubmit={(e) => void handleReverseTransaction(e)} className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            Historical payments are never silently erased. Reversing creates an audited reversal
            entry and voids the original amount.
          </p>
          <input
            type="text"
            required
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            placeholder="Reason for reversal (required)"
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReverseTarget(null)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={reversing}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--danger)] text-sm font-bold text-[var(--on-danger)]"
            >
              {reversing ? t.common.saving : t.bookingV3.actions.reverseTransaction}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={rescheduleOpen}
        title={t.bookingV3.actions.reschedule}
        onClose={() => setRescheduleOpen(false)}
        size="md"
      >
        <form onSubmit={(e) => void handleReschedule(e)} className="space-y-3">
          {rescheduleConflict ? (
            <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs font-bold text-[var(--danger)]">
              {t.bookings.doubleBookingError} ({rescheduleConflict.conflicts[0]?.pickup})
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="date"
              value={rsStartDate}
              onChange={(e) => setRsStartDate(e.target.value)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
            <input
              type="time"
              value={rsStartTime}
              onChange={(e) => setRsStartTime(e.target.value)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
            <input
              type="checkbox"
              checked={!rsReturnKnown}
              onChange={(e) => setRsReturnKnown(!e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>{t.bookingV3.fields.returnTimeUnknown}</span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="date"
              min={rsStartDate}
              value={rsReturnDate}
              onChange={(e) => setRsReturnDate(e.target.value)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
            {rsReturnKnown ? (
              <input
                type="time"
                value={rsReturnTime}
                onChange={(e) => setRsReturnTime(e.target.value)}
                className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            ) : null}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRescheduleOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={rescheduling || Boolean(rescheduleConflict)}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)] disabled:opacity-60"
            >
              {rescheduling ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Journey Expense Modal */}
      <Modal
        open={expenseOpen}
        title={t.bookingV3.actions.addExpense}
        onClose={() => setExpenseOpen(false)}
        size="md"
      >
        <form onSubmit={(e) => void handleAddExpense(e)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={expType}
              onChange={(e) => setExpType(e.target.value as ExpenseType)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            >
              {EXPENSE_TYPES.map((et) => (
                <option key={et} value={et}>
                  {t.accounts.types[et]}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder={t.accounts.amountLabel}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={expMode}
              onChange={(e) => setExpMode(e.target.value as PaymentMode)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {t.bookings.paymentModes[m]}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
            <input
              type="checkbox"
              checked={expRecoverable}
              onChange={(e) => setExpRecoverable(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>{t.bookingV3.fields.recoverableFromCustomer}</span>
          </label>
          <input
            type="text"
            value={expNote}
            onChange={(e) => setExpNote(e.target.value)}
            placeholder={t.accounts.notePlaceholder}
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setExpenseOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={savingExp}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)] disabled:opacity-60"
            >
              {savingExp ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <OwnerControls
        booking={deleteModalOpen ? booking : null}
        onClose={() => setDeleteModalOpen(false)}
        onCancelInstead={() => {
          setDeleteModalOpen(false);
          setCancelModalOpen(true);
        }}
        onChange={(op) => {
          setDeleteModalOpen(false);
          showToast({ message: mobileText(lang)(op === 'delete' ? 'removed' : 'changed') });
          if (op === 'delete') navigate('/bookings', { replace: true });
          else void loadBooking();
        }}
      />
    </Page>
  );
}
