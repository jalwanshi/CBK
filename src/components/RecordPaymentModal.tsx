import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { bookingFinance } from '../lib/customerBalance';
import { fromPaise, toPaise } from '../lib/fare';
import { formatINR, toISTDateInput } from '../lib/format';
import { enqueueOfflineMutation } from '../lib/offlineSync';
import {
  makeIdempotencyKey,
  recordBookingPayment,
} from '../lib/paymentService';
import type {
  BookingWithRelations,
  PaymentAllocation,
  PaymentCategory,
  PaymentMode,
  PaymentSummary,
} from '../types/database';

const PAYMENT_MODES: PaymentMode[] = [
  'cash',
  'upi',
  'bank',
  'card',
  'cheque',
  'other',
];

const PAYMENT_CATEGORIES: PaymentCategory[] = [
  'adjustable_advance',
  'booking_fee',
  'pre_journey',
  'during_journey',
  'completion',
  'partial_payment',
  'balance_settlement',
  'refund',
];

interface RecordPaymentModalProps {
  open: boolean;
  booking: BookingWithRelations | null;
  invoiceId?: string | null;
  initialMode?: 'collect' | 'booking_fee' | 'refund';
  onClose: () => void;
  onSaved: (payment: PaymentSummary, queuedOffline: boolean) => void;
}

/**
 * Shared idempotent Payment / Booking Fee / Refund collection modal.
 */
export function RecordPaymentModal({
  open,
  booking,
  invoiceId = null,
  initialMode = 'collect',
  onClose,
  onSaved,
}: RecordPaymentModalProps) {
  const { t } = usePreferences();
  const { user, profile } = useAuth();

  const [amount, setAmount] = useState('');
  const [allocation, setAllocation] = useState<PaymentAllocation>('fare');
  const [category, setCategory] = useState<PaymentCategory>('partial_payment');
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [paidOn, setPaidOn] = useState(() => toISTDateInput());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    makeIdempotencyKey('pay'),
  );

  const finance = booking ? bookingFinance(booking) : null;

  useEffect(() => {
    if (!open || !booking || !finance) return;
    setError(null);
    setReference('');
    setNote('');
    setPaidOn(toISTDateInput());
    setMode('cash');
    setIdempotencyKey(makeIdempotencyKey('pay'));

    if (initialMode === 'refund' && finance.refundDue > 0) {
      setAllocation('fare');
      setCategory('refund');
      setAmount(String(finance.refundDue));
    } else if (
      initialMode === 'booking_fee' ||
      (finance.outstandingBookingFee > 0 && finance.outstandingFare === 0)
    ) {
      setAllocation('booking_fee');
      setCategory('booking_fee');
      setAmount(
        finance.outstandingBookingFee > 0
          ? String(finance.outstandingBookingFee)
          : '',
      );
    } else {
      setAllocation('fare');
      setCategory(
        booking.status === 'ongoing'
          ? 'during_journey'
          : booking.status === 'completed'
            ? 'balance_settlement'
            : 'pre_journey',
      );
      setAmount(
        finance.outstandingFare > 0
          ? String(finance.outstandingFare)
          : finance.totalOutstanding > 0
            ? String(finance.totalOutstanding)
            : '',
      );
    }
  }, [open, booking?.id, initialMode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!booking || !finance) return null;

  const parsedNum = Number(amount);
  const cleanNum = Number.isFinite(parsedNum) ? Math.max(0, parsedNum) : 0;
  const isRefund = category === 'refund';

  const projectedBalance = isRefund
    ? Math.max(0, fromPaise(toPaise(finance.refundDue) - toPaise(cleanNum)))
    : allocation === 'booking_fee'
      ? Math.max(
          0,
          fromPaise(
            toPaise(finance.totalOutstanding) -
              Math.min(toPaise(finance.outstandingBookingFee), toPaise(cleanNum)),
          ),
        )
      : Math.max(0, fromPaise(toPaise(finance.totalOutstanding) - toPaise(cleanNum)));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!booking || !finance || saving) return;
    setError(null);

    if (!Number.isFinite(parsedNum) || parsedNum <= 0 || (isRefund && parsedNum>finance.netPaymentsReceived)) {
      setError(t.bookings.validation.paymentAmountInvalid);
      return;
    }

    const signedAmount = isRefund ? -Math.abs(parsedNum) : Math.abs(parsedNum);
    const adjustsBill = allocation === 'fare';
    const actor = profile?.full_name || user?.email || null;
    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;

    setSaving(true);
    try {
      if (isOffline) {
        await enqueueOfflineMutation({
          id: idempotencyKey,
          idempotencyKey,
          kind: 'record_payment',
          summary: `${booking.customer?.name ?? 'Customer'} · ${formatINR(Math.abs(signedAmount))}`,
          payload: {
            bookingId: booking.id,
            customerId: booking.customer_id,
            invoiceId,
            amount: signedAmount,
            category,
            allocation,
            mode,
            paidOn,
            reference: reference.trim() || null,
            note: note.trim() || null,
            adjustsBill,
            isAdvance: category === 'adjustable_advance' || category === 'booking_fee',
            idempotencyKey,
            actor,
          },
        });
        onSaved(
          {
            id: idempotencyKey,
            booking_id: booking.id,
            amount: signedAmount,
            mode,
            paid_on: paidOn,
            category,
            allocation,
            adjusts_bill: adjustsBill,
            reference: reference.trim() || null,
            note: note.trim() || null,
            transaction_status: 'pending_sync',
          },
          true,
        );
        onClose();
        return;
      }

      const res = await recordBookingPayment({
        bookingId: booking.id,
        customerId: booking.customer_id,
        invoiceId,
        amount: signedAmount,
        category,
        allocation,
        mode,
        paidOn,
        reference: reference.trim() || null,
        note: note.trim() || null,
        adjustsBill,
        isAdvance: category === 'adjustable_advance' || category === 'booking_fee',
        idempotencyKey,
        actor,
      });

      if (res.error || !res.payment) {
        setError(res.error ?? 'Failed to record transaction');
        return;
      }

      onSaved(res.payment, false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={t.bookingV3.actions.recordPayment}
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3 text-xs tabular-nums sm:grid-cols-3">
          <div>
            <p className="text-[var(--text-muted)]">{t.bookings.totalLabel}</p>
            <p className="font-bold text-[var(--text)]">
              {formatINR(finance.grandTotalPayable)}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">{t.bookings.paidLabel}</p>
            <p className="font-bold text-[var(--success)]">
              {formatINR(finance.netPaymentsReceived)}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[var(--text-muted)]">
              {finance.refundDue > 0
                ? t.bookingV3.statuses.payment.refund_due
                : t.bookings.balanceLabel}
            </p>
            <p
              className={`font-extrabold ${
                finance.totalOutstanding > 0
                  ? 'text-[var(--warning)]'
                  : finance.refundDue > 0
                    ? 'text-[var(--info)]'
                    : 'text-[var(--success)]'
              }`}
            >
              {formatINR(
                finance.refundDue > 0
                  ? finance.refundDue
                  : finance.totalOutstanding,
              )}
            </p>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap gap-2">
          {finance.outstandingFare > 0 ? (
            <button
              type="button"
              onClick={() => {
                setAllocation('fare');
                setCategory(
                  booking.status === 'completed'
                    ? 'balance_settlement'
                    : 'pre_journey',
                );
                setAmount(String(finance.outstandingFare));
              }}
              className="min-h-[40px] rounded-xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-3 text-xs font-bold text-[var(--success)]"
            >
              {t.bookingV3.quickPayButtons.fullBalance} (
              {formatINR(finance.outstandingFare)})
            </button>
          ) : null}

          {finance.outstandingFare > 1 ? (
            <button
              type="button"
              onClick={() => {
                setAllocation('fare');
                setCategory('partial_payment');
                setAmount(String(Math.round(finance.outstandingFare / 2)));
              }}
              className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
            >
              {t.bookingV3.quickPayButtons.partialPayment}
            </button>
          ) : null}

          {finance.outstandingBookingFee > 0 ? (
            <button
              type="button"
              onClick={() => {
                setAllocation('booking_fee');
                setCategory('booking_fee');
                setAmount(String(finance.outstandingBookingFee));
              }}
              className="min-h-[40px] rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--text)]"
            >
              {t.bookingV3.quickPayButtons.bookingFeePayment} (
              {formatINR(finance.outstandingBookingFee)})
            </button>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="rpm-amt"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              {t.bookings.detail.paymentAmountLabel} *
            </label>
            <input
              id="rpm-amt"
              type="number"
              min={0.01}
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base font-bold text-[var(--text)] tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rpm-alloc"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              Allocation
            </label>
            <select
              id="rpm-alloc"
              value={allocation}
              onChange={(e) => {
                const next = e.target.value as PaymentAllocation;
                setAllocation(next);
                if (next === 'booking_fee') {
                  setCategory('booking_fee');
                }
              }}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            >
              <option value="fare">{t.bookingV3.paymentAllocations.fare}</option>
              <option value="booking_fee">
                {t.bookingV3.paymentAllocations.booking_fee}
              </option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="rpm-cat"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              Category
            </label>
            <select
              id="rpm-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as PaymentCategory)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            >
              {PAYMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t.bookingV3.paymentCategories[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rpm-mode"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              {t.bookings.paymentModeLabel}
            </label>
            <select
              id="rpm-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {t.bookings.paymentModes[m]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="rpm-date"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              {t.bookings.advanceDateLabel}
            </label>
            <input
              id="rpm-date"
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rpm-ref"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              {t.bookings.paymentRefLabel}
            </label>
            <input
              id="rpm-ref"
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={t.bookings.paymentRefPlaceholder}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rpm-note"
            className="block text-xs font-semibold text-[var(--text-muted)]"
          >
            {t.bookings.noteLabel}
          </label>
          <input
            id="rpm-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.bookings.notePlaceholder}
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 text-sm tabular-nums">
          <span className="text-[var(--text-muted)]">
            {isRefund ? 'Remaining Refund' : t.bookings.paymentSuccess.remainingLabel}
          </span>
          <span className="font-extrabold text-[var(--text)]">
            {formatINR(projectedBalance)}
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--success)] px-4 text-sm font-bold text-[var(--on-success)] disabled:opacity-60"
          >
            <Icon name="wallet" size={18} />
            <span>
              {saving ? t.common.saving : t.bookingV3.actions.recordPayment}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
