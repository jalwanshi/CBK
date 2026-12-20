import {
  calculateBookingFinance,
  calculateFare,
  deriveOperationalStatus,
  receivedTotal,
  type BookingFinancialSummary,
  type DetailedInvoiceStatus,
  type OperationalBookingLabel,
} from './fare';
import { toISTDateInput } from './format';
import type { BillRecord, BookingWithRelations } from '../types/database';

export function buildFareInputFromBooking(booking: BookingWithRelations) {
  return {
    fare_type: booking.fare_type,
    rate: Number(booking.rate ?? 0),
    min_km: Number(booking.min_km ?? 0),
    base_price: Number(booking.base_price ?? 0),
    free_km: Number(booking.free_km ?? 0),
    fixed_price: Number(booking.fixed_price ?? 0),
    estimated_km: Number(booking.estimated_km ?? 0),
    start_odo: booking.start_odo != null ? Number(booking.start_odo) : null,
    end_odo: booking.end_odo != null ? Number(booking.end_odo) : null,
    chargeable_distance:
      booking.chargeable_distance != null ? Number(booking.chargeable_distance) : null,
    final_approved_fare:
      booking.final_approved_fare != null ? Number(booking.final_approved_fare) : null,
    driver_charge: Number(booking.driver_charge ?? 0),
    toll: Number(booking.toll ?? 0),
    parking: Number(booking.parking ?? 0),
    night_halt: Number(booking.night_halt ?? 0),
    waiting_charges: Number(booking.waiting_charges ?? 0),
    extra_km_charges: Number(booking.extra_km_charges ?? 0),
    other_charge: Number(booking.other_charge ?? 0),
    discount: Number(booking.discount ?? 0),
    discount_type: booking.discount_type ?? 'fixed',
    discount_value: Number(booking.discount_value ?? booking.discount ?? 0),
    booking_fee: Number(booking.booking_fee ?? 0),
    gst_enabled: Boolean(booking.gst_enabled),
    gst_rate: Number(booking.gst_rate ?? 0),
  };
}

export function resolveIndependentBookingStatus(
  booking: Pick<BookingWithRelations, 'status' | 'booking_status'>,
): 'draft' | 'confirmed' | 'cancelled' {
  if (booking.booking_status) return booking.booking_status;
  if (booking.status === 'cancelled') return 'cancelled';
  if (booking.status === 'enquiry') return 'draft';
  return 'confirmed';
}

export function resolveIndependentJourneyStatus(
  booking: Pick<BookingWithRelations, 'status' | 'journey_status'>,
): 'not_started' | 'in_progress' | 'completed' | 'cancelled' {
  if (booking.journey_status) return booking.journey_status;
  if (booking.status === 'cancelled') return 'cancelled';
  if (booking.status === 'completed') return 'completed';
  if (booking.status === 'ongoing') return 'in_progress';
  return 'not_started';
}

export function resolveInvoiceStatus(
  bills?: Pick<BillRecord, 'status' | 'invoice_kind'>[] | null,
): DetailedInvoiceStatus {
  if (!bills || bills.length === 0) return 'not_generated';
  const finalBill =
    bills.find(
      (b) =>
        (b.invoice_kind ?? 'final') === 'final' &&
        b.status !== 'replaced' &&
        b.status !== 'cancelled',
    ) ?? bills.find((b) => b.status !== 'replaced');
  if (!finalBill) return 'not_generated';
  if (finalBill.status === 'adjusted') return 'adjusted';
  if (finalBill.status === 'finalized') return 'finalized';
  if (finalBill.status === 'cancelled') return 'cancelled';
  if (finalBill.status === 'draft') return 'draft';
  return 'not_generated';
}

export function bookingFinance(booking: BookingWithRelations): BookingFinancialSummary {
  return calculateBookingFinance({
    fareInput: buildFareInputFromBooking(booking),
    gstType: booking.gst_type ?? 'cgst_sgst',
    bookingStatus: resolveIndependentBookingStatus(booking),
    journeyStatus: resolveIndependentJourneyStatus(booking),
    payments: (booking.payments ?? []).map((p) => ({
      amount: Number(p.amount ?? 0),
      adjusts_bill: p.adjusts_bill,
      is_advance: p.is_advance,
      allocation: p.allocation,
      category: p.category,
      transaction_status: p.transaction_status,
    })),
    retainedAdvance: Number(booking.retained_advance ?? 0),
    retainedBookingFee: Number(booking.retained_booking_fee ?? 0),
    refundStatus: booking.refund_status,
  });
}

export function bookingOperationalStatus(
  booking: BookingWithRelations,
  todayYmd: string = toISTDateInput(),
): OperationalBookingLabel {
  const finance = bookingFinance(booking);
  return deriveOperationalStatus({
    bookingStatus: resolveIndependentBookingStatus(booking),
    journeyStatus: resolveIndependentJourneyStatus(booking),
    paymentStatus: finance.paymentStatus,
    startYmd: toISTDateInput(booking.start_at),
    endAtIso: booking.end_at,
    todayYmd,
  });
}

export function bookingJourneyTotal(booking: BookingWithRelations): number {
  return calculateFare(buildFareInputFromBooking(booking)).total;
}

export function bookingTotal(booking: BookingWithRelations): number {
  const bStatus = resolveIndependentBookingStatus(booking);
  if (bStatus === 'cancelled') {
    const fin = bookingFinance(booking);
    return fin.journeyTotal + fin.separateBookingFee;
  }
  return bookingFinance(booking).grandTotalPayable;
}

export function bookingReceived(booking: BookingWithRelations): number {
  return receivedTotal(
    (booking.payments ?? []).map((p) => ({
      amount: Number(p.amount ?? 0),
      category: p.category,
      transaction_status: p.transaction_status,
    })),
  );
}

export function bookingBalance(booking: BookingWithRelations): number {
  return bookingFinance(booking).totalOutstanding;
}

export function customerPendingBalance(bookings: BookingWithRelations[]): number {
  let sum = 0;
  for (const booking of bookings) {
    const bStatus = resolveIndependentBookingStatus(booking);
    if (bStatus === 'cancelled' || bStatus === 'draft') continue;
    sum += bookingBalance(booking);
  }
  return Math.round(sum * 100) / 100;
}

export function bookingFullyPaid(booking: BookingWithRelations): boolean {
  const bStatus = resolveIndependentBookingStatus(booking);
  if (bStatus === 'cancelled' || bStatus === 'draft') return false;
  const status = bookingFinance(booking).paymentStatus;
  return status === 'fully_paid' || status === 'overpaid';
}
