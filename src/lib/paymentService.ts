import { diffDaysYmd } from './calendarUtils';
import { bookingBalance, bookingTotal, bookingReceived } from './customerBalance';
import { formatDateDDMMYYYY, formatDateTimeIST, formatINR, toISTDateInput } from './format';
import type {
  BookingWithRelations,
  PaymentAllocation,
  PaymentCategory,
  PaymentMode,
  PaymentSummary,
} from '../types/database';
import { supabase } from './supabase';

export function makeIdempotencyKey(prefix = 'tx'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface RecordPaymentPayload {
  bookingId: string;
  customerId?: string | null;
  invoiceId?: string | null;
  amount: number;
  category: PaymentCategory;
  allocation: PaymentAllocation;
  mode: PaymentMode;
  paidOn: string;
  paidAt?: string;
  reference?: string | null;
  note?: string | null;
  adjustsBill?: boolean;
  isAdvance?: boolean;
  idempotencyKey?: string;
  originalTransactionId?: string | null;
  actor?: string | null;
}

/**
 * Records a payment, advance, booking fee, refund, or reversal transaction idempotently.
 * Requires the transaction RPC. Failing closed preserves the payment identity.

 */
export async function recordBookingPayment(
  payload: RecordPaymentPayload,
): Promise<{ payment: PaymentSummary | null; error: string | null }> {
  if (!supabase) {
    return { payment: null, error: 'Database not connected' };
  }
  const idempotencyKey = payload.idempotencyKey ?? makeIdempotencyKey(payload.category);
  const adjustsBill = payload.adjustsBill ?? (payload.allocation === 'booking_fee' ? false : true);
  const isAdvance =
    payload.isAdvance ??
    (payload.category === 'adjustable_advance' || payload.category === 'booking_fee');
  const paidAt = payload.paidAt ?? new Date().toISOString();

  const { data: rpcData, error: rpcErr } = await supabase.rpc('record_payment_transaction', {
    p_booking: payload.bookingId,
    p_payload: {
      amount: payload.amount,
      category: payload.category,
      allocation: payload.allocation,
      mode: payload.mode,
      paid_on: payload.paidOn,
      paid_at: paidAt,
      reference: payload.reference ?? null,
      note: payload.note ?? null,
      adjusts_bill: adjustsBill,
      is_advance: isAdvance,
      invoice_id: payload.invoiceId ?? null,
      original_transaction_id: payload.originalTransactionId ?? null,
      idempotency_key: idempotencyKey,
      actor: payload.actor ?? null,
    },
  });

  if (!rpcErr && rpcData) {
    return { payment: rpcData as unknown as PaymentSummary, error: null };
  }

  return { payment: null, error: rpcErr?.message ?? 'Failed to save transaction' };
}

export async function reverseBookingPayment(params: {
  bookingId: string;
  original: PaymentSummary;
  reason: string;
  actor?: string | null;
}): Promise<{ payment: PaymentSummary | null; error: string | null }> {
  const amt = Math.abs(Number(params.original.amount ?? 0));
  if (amt <= 0) {
    return { payment: null, error: 'Cannot reverse zero amount' };
  }
  const allocation: PaymentAllocation =
    params.original.allocation ?? (params.original.adjusts_bill === false ? 'booking_fee' : 'fare');
  const today = toISTDateInput();

  return recordBookingPayment({
    bookingId: params.bookingId,
    customerId: params.original.customer_id ?? null,
    invoiceId: params.original.invoice_id ?? null,
    amount: -amt,
    category: 'reversal',
    allocation,
    mode: params.original.mode,
    paidOn: today,
    reference: params.original.reference ?? null,
    note:
      params.reason.trim() || `Reversal of ${params.original.receipt_number ?? params.original.id}`,
    adjustsBill: params.original.adjusts_bill ?? allocation === 'fare',
    isAdvance: false,
    originalTransactionId: params.original.id,
    actor: params.actor ?? null,
  });
}

export function buildPaymentReceiptText(params: {
  businessName: string;
  bookingNumber: string;
  customerName: string;
  vehicleLabel: string;
  payment: PaymentSummary;
  remainingBalance: number;
  categoryLabel: string;
  allocationLabel: string;
}): string {
  const p = params.payment;
  const rcpNo = p.receipt_number || `TX-${p.id.slice(0, 6).toUpperCase()}`;
  const isNegative = Number(p.amount) < 0;
  const lines = [
    `${params.businessName} — ${isNegative ? 'Refund / Reversal Note' : 'Payment Receipt'}`,
    `Receipt No: ${rcpNo}`,
    `Booking ID: ${params.bookingNumber}`,
    `Customer: ${params.customerName}`,
    `Vehicle: ${params.vehicleLabel}`,
    `Category: ${params.categoryLabel} (${params.allocationLabel})`,
    `Amount: ${formatINR(Math.abs(Number(p.amount)))}`,
    `Method: ${String(p.mode).toUpperCase()}${p.reference ? ` (Ref: ${p.reference})` : ''}`,
    `Date: ${p.paid_at ? formatDateTimeIST(p.paid_at) : formatDateDDMMYYYY(p.paid_on)}`,
  ];
  if (!isNegative) {
    lines.push(`Remaining Balance: ${formatINR(Math.max(0, params.remainingBalance))}`);
  }
  if (p.note) {
    lines.push(`Note: ${p.note}`);
  }
  return lines.join('\n');
}

export function buildBookingConfirmationText(params: {
  businessName: string;
  booking: BookingWithRelations;
  bookingNumber: string;
  totalFare: number;
  bookingFee: number;
  adjustableAdvancePaid: number;
  bookingFeePaid: number;
  totalReceived: number;
  balanceDue: number;
  scheduleLabel: string;
  stopsText?: string;
  receiptUrl?: string | null;
}): string {
  const b = params.booking;
  const route = [b.pickup, params.stopsText, b.drop_place].filter(Boolean).join(' → ');
  const lines = [
    `${params.businessName} — Booking Confirmation`,
    `Booking ID: ${params.bookingNumber}`,
    `Customer: ${b.customer?.name ?? 'Customer'}`,
    `Booked Car: ${b.vehicle ? `${b.vehicle.name} (${b.vehicle.reg_number})` : '—'}`,
    `Trip: ${route} | ${params.scheduleLabel}`,
    `Booking Amount: ${formatINR(params.totalFare)}`,
  ];
  if (params.bookingFee > 0) {
    lines.push(
      `Booking Fee (Non-Adjustable): ${formatINR(params.bookingFee)} (Paid: ${formatINR(params.bookingFeePaid)})`,
    );
  }
  lines.push(`Payment Received: ${formatINR(params.totalReceived)}`);
  lines.push(`Balance Pending: ${formatINR(params.balanceDue)}`);
  if (params.receiptUrl?.trim()) {
    lines.push(`Booking Receipt Link: ${params.receiptUrl.trim()}`);
  }
  return lines.join('\n');
}

export function buildThreeDayReminderText(params: {
  businessName: string;
  booking: BookingWithRelations;
  balanceDue: number;
  upiId?: string | null;
}): string {
  const b = params.booking;
  const ref = b.booking_number || `#${b.id.slice(0, 6).toUpperCase()}`;
  const lines = [
    `${params.businessName} — Payment Reminder`,
    `Hello ${b.customer?.name ?? 'Customer'},`,
    `Pending balance for Booking ${ref} (${b.pickup}${b.drop_place ? ` → ${b.drop_place}` : ''}) is ${formatINR(params.balanceDue)}.`,
  ];
  if (b.payment_due_date) {
    lines.push(`Due Date: ${formatDateDDMMYYYY(b.payment_due_date)}`);
  }
  if (params.upiId?.trim()) {
    lines.push(`UPI ID: ${params.upiId.trim()}`);
  }
  lines.push(`Please share payment confirmation once settled. Thank you!`);
  return lines.join('\n');
}

const THREE_DAY_REMINDER_KEY = 'safarbook.payment_reminder_3d.';

/**
 * Checks whether a 3-day recurring payment reminder is due for an unsettled booking.
 * Automatically stops returning true once `bookingBalance(b) <= 0` or cancelled.
 */
export function isThreeDayPaymentReminderDue(
  booking: BookingWithRelations,
  todayYmd: string = toISTDateInput(),
  lastRemindedYmd?: string | null,
): boolean {
  if (booking.status === 'cancelled' || booking.booking_status === 'cancelled') {
    return false;
  }
  if (
    booking.archived_at ||
    booking.status !== 'completed' ||
    booking.journey_status !== 'completed'
  )
    return false;
  const bal = bookingBalance(booking);
  if (bal <= 0) return false;

  const anchorYmd =
    booking.payment_due_date ||
    (booking.completed_at ? toISTDateInput(booking.completed_at) : null) ||
    toISTDateInput(booking.end_at);

  if (!anchorYmd || anchorYmd > todayYmd) {
    return false;
  }

  let storedLast = lastRemindedYmd ?? null;
  if (!storedLast && typeof window !== 'undefined') {
    try {
      storedLast = window.localStorage.getItem(`${THREE_DAY_REMINDER_KEY}${booking.id}`);
    } catch {
      storedLast = null;
    }
  }
  if (!storedLast) {
    return diffDaysYmd(todayYmd, anchorYmd) >= 0;
  }
  return diffDaysYmd(todayYmd, storedLast) >= 3;
}

export function markPaymentReminderSentToday(
  bookingId: string,
  todayYmd: string = toISTDateInput(),
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${THREE_DAY_REMINDER_KEY}${bookingId}`, todayYmd);
  } catch {
    // ignore storage errors
  }
}

export function getThreeDayReminderCandidates(
  bookings: BookingWithRelations[],
  todayYmd: string = toISTDateInput(),
): Array<{
  booking: BookingWithRelations;
  total: number;
  received: number;
  balance: number;
}> {
  return bookings
    .filter((b) => isThreeDayPaymentReminderDue(b, todayYmd))
    .map((b) => ({
      booking: b,
      total: bookingTotal(b),
      received: bookingReceived(b),
      balance: bookingBalance(b),
    }))
    .sort((a, b) => b.balance - a.balance);
}
