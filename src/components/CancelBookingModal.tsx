import { tripAction } from '../lib/offlineSync';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';

import { bookingFinance } from '../lib/customerBalance';
import { fromPaise, toPaise } from '../lib/fare';
import { formatINR, toISTDateInput } from '../lib/format';
import { makeIdempotencyKey } from '../lib/paymentService';
import { supabase } from '../lib/supabase';
import type { BookingWithRelations, PaymentMode, RefundStatus } from '../types/database';

const REFUND_MODES: PaymentMode[] = ['cash', 'upi', 'bank', 'card', 'cheque', 'other'];

interface CancelBookingModalProps {
  booking: BookingWithRelations | null;
  onClose: () => void;
  onCancelled: (updates: {
    id: string;
    status: 'cancelled';
    booking_status: 'cancelled';
    journey_status: 'cancelled';
    cancelled_at: string;
    cancel_reason: string | null;
    retained_booking_fee: number;
    retained_advance: number;
    refund_amount: number;
    refund_status: RefundStatus;
  }) => void;
}

export function CancelBookingModal({ booking, onClose, onCancelled }: CancelBookingModalProps) {
  const { t } = usePreferences();
  const { user, profile } = useAuth();
  const [cancelDate, setCancelDate] = useState(() => toISTDateInput());
  const [reason, setReason] = useState('');
  const [retainedFee, setRetainedFee] = useState('0');
  const [retainedAdvance, setRetainedAdvance] = useState('0');
  const [refundStatus, setRefundStatus] = useState<RefundStatus>('none');
  const [refundMode, setRefundMode] = useState<PaymentMode>('upi');
  const [refundReference, setRefundReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finance = booking ? bookingFinance(booking) : null;
  const totalReceived = finance ? finance.netPaymentsReceived : 0;

  useEffect(() => {
    if (!booking || !finance) return;
    setCancelDate(toISTDateInput());
    setReason(booking.cancel_reason ?? '');
    const feePaid = finance.bookingFeePayments;
    const advPaid = finance.adjustableFarePayments;
    setRetainedFee(String(feePaid));
    setRetainedAdvance(String(advPaid));
    setRefundStatus('none');
    setRefundMode('upi');
    setRefundReference('');
    setError(null);
  }, [booking?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const feeNum = Math.max(0, Number(retainedFee) || 0);
  const advNum = Math.max(0, Number(retainedAdvance) || 0);
  const computedRefund = Math.max(
    0,
    fromPaise(toPaise(totalReceived) - toPaise(feeNum) - toPaise(advNum)),
  );

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !booking) return;
    setError(null);

    const cancelledAt =
      cancelDate && /^\d{4}-\d{2}-\d{2}$/.test(cancelDate)
        ? `${cancelDate}T12:00:00+05:30`
        : new Date().toISOString();
    const cleanReason = reason.trim() || null;
    const finalRefundStatus: RefundStatus =
      computedRefund > 0 ? (refundStatus === 'refunded' ? 'refunded' : 'due') : 'none';
    const actor = profile?.full_name || user?.email || null;

    setSaving(true);
    try {
      if (
        toPaise(feeNum) + toPaise(advNum) > toPaise(totalReceived) ||
        feeNum > finance!.bookingFeePayments ||
        advNum > finance!.adjustableFarePayments
      )
        throw new Error(t.bookings.validation.paymentAmountInvalid);
      const queued = await tripAction(
        {
          bookingId: booking.id,
          action: 'cancel',
          data: {
            cancelled_at: cancelledAt,
            cancel_reason: cleanReason,
            retained_booking_fee: feeNum,
            retained_advance: advNum,
            refund_amount: computedRefund,
            refund_method: computedRefund > 0 ? refundMode : null,
            refund_reference: computedRefund > 0 ? refundReference.trim() || null : null,
            refund_status: finalRefundStatus,
            refund_idempotency_key: makeIdempotencyKey('ref'),
            actor,
          },
        },
        makeIdempotencyKey('cancel'),
        cleanReason || booking.pickup,
      );
      if (queued) {
        window.alert(t.bookingV3.sync.offlineNotice);
        onClose();
        return;
      }
      onCancelled({
        id: booking.id,
        status: 'cancelled',
        booking_status: 'cancelled',
        journey_status: 'cancelled',
        cancelled_at: cancelledAt,
        cancel_reason: cleanReason,
        retained_booking_fee: feeNum,
        retained_advance: advNum,
        refund_amount: computedRefund,
        refund_status: finalRefundStatus,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={Boolean(booking)} title={t.bookings.cancelModal.title} onClose={onClose} size="lg">
      {booking && finance ? (
        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
          <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] p-3.5 text-xs text-[var(--warning)]">
            <p className="font-bold">
              {totalReceived > 0
                ? t.bookings.cancelModal.advanceRetainedWarning.replace(
                    '{amount}',
                    formatINR(totalReceived),
                  )
                : t.bookings.detail.cancelBookingConfirm}
            </p>
            <p className="mt-1 opacity-90">
              Vehicle availability slot will be released without deleting booking or payment
              history.
            </p>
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
                htmlFor="cb-date"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                Cancellation Date
              </label>
              <input
                id="cb-date"
                type="date"
                value={cancelDate}
                onChange={(e) => setCancelDate(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="cb-reason"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.bookings.cancelModal.reasonLabel}
              </label>
              <input
                id="cb-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t.bookings.cancelModal.reasonPlaceholder}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
          </div>

          {totalReceived > 0 ? (
            <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3.5 text-xs">
              <div className="flex justify-between font-bold text-[var(--text)] tabular-nums">
                <span>Total Payments Received</span>
                <span>{formatINR(totalReceived)}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block font-semibold text-[var(--text-muted)]">
                    Retained Booking Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={totalReceived}
                    value={retainedFee}
                    onChange={(e) => setRetainedFee(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base font-bold text-[var(--text)] tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-semibold text-[var(--text-muted)]">
                    Retained Advance (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, totalReceived - feeNum)}
                    value={retainedAdvance}
                    onChange={(e) => setRetainedAdvance(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base font-bold text-[var(--text)] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 font-extrabold text-[var(--text)] tabular-nums">
                <span>Refund Amount</span>
                <span className={computedRefund > 0 ? 'text-[var(--info)]' : ''}>
                  {formatINR(computedRefund)}
                </span>
              </div>

              {computedRefund > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    value={refundStatus}
                    onChange={(e) => setRefundStatus(e.target.value as RefundStatus)}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-base text-[var(--text)]"
                  >
                    <option value="due">Refund Due (Later)</option>
                    <option value="refunded">Refunded Now</option>
                  </select>
                  <select
                    value={refundMode}
                    onChange={(e) => setRefundMode(e.target.value as PaymentMode)}
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-base text-[var(--text)]"
                  >
                    {REFUND_MODES.map((m) => (
                      <option key={m} value={m}>
                        {t.bookings.paymentModes[m]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={refundReference}
                    onChange={(e) => setRefundReference(e.target.value)}
                    placeholder="Refund Ref / UTR"
                    className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)]"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--danger)] px-4 text-sm font-bold text-[var(--on-danger)] hover:opacity-90 disabled:opacity-60"
            >
              {saving ? t.common.saving : t.bookings.cancelModal.confirmButton}
            </button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
