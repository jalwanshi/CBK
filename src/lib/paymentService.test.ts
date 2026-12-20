import { describe, expect, it } from 'vitest';
import {
  buildBookingConfirmationText,
  buildPaymentReceiptText,
  buildThreeDayReminderText,
  isThreeDayPaymentReminderDue,
  makeIdempotencyKey,
} from './paymentService';
import type { BookingWithRelations, PaymentSummary } from '../types/database';

function makeBooking(overrides: Partial<BookingWithRelations> = {}): BookingWithRelations {
  return {
    id: 'bk-test-1',
    booking_number: 'BK-2026-0001',
    booking_date: '2026-12-15',
    vehicle_id: 'veh-1',
    customer_id: 'cust-1',
    start_at: '2026-12-12T08:00:00+05:30',
    end_at: '2026-12-13T18:00:00+05:30',
    pickup: 'Bhiti',
    drop_place: 'Lucknow',
    status: 'completed',
    booking_status: 'confirmed',
    journey_status: 'completed',
    fare_type: 'fixed',
    rate: 0,
    min_km: 0,
    base_price: 0,
    free_km: 0,
    fixed_price: 3000,
    estimated_km: 180,
    start_odo: null,
    end_odo: null,
    driver_charge: 0,
    toll: 0,
    parking: 0,
    night_halt: 0,
    discount: 0,
    completed_at: '2026-12-13T18:00:00+05:30',
    vehicle: { id: 'veh-1', name: 'Ertiga', reg_number: 'UP45AB1234', color: '#2563eb' },
    customer: { id: 'cust-1', name: 'Ramesh', phone: '9876543210', address: 'Bhiti' },
    payments: [],
    ...overrides,
  };
}

describe('paymentService & reminders', () => {
  it('generates unique idempotency keys and formats receipts & confirmations', () => {
    const k1 = makeIdempotencyKey('pay');
    const k2 = makeIdempotencyKey('pay');
    expect(k1).not.toBe(k2);

    const payment: PaymentSummary = {
      id: 'tx-1',
      receipt_number: 'RCP/2026-27/0001',
      category: 'booking_fee',
      allocation: 'booking_fee',
      amount: 500,
      mode: 'upi',
      paid_on: '2026-12-15',
      reference: 'UTR9988',
    };
    const rcp = buildPaymentReceiptText({
      businessName: 'Ankit Travels',
      bookingNumber: 'BK-2026-0001',
      customerName: 'Ramesh',
      vehicleLabel: 'Ertiga (UP45AB1234)',
      payment,
      remainingBalance: 3000,
      categoryLabel: 'Non-Adjustable Booking Fee',
      allocationLabel: 'Separate Booking Fee',
    });
    expect(rcp).toContain('RCP/2026-27/0001');
    expect(rcp).toContain('Separate Booking Fee');
    expect(rcp).toContain('3,000');

    const conf = buildBookingConfirmationText({
      businessName: 'Ankit Travels',
      booking: makeBooking(),
      bookingNumber: 'BK-2026-0001',
      totalFare: 3000,
      bookingFee: 500,
      adjustableAdvancePaid: 1000,
      bookingFeePaid: 500,
      totalReceived: 1500,
      balanceDue: 2000,
      scheduleLabel: '12-12-2026, 08:00 AM → 13-12-2026, 06:00 PM',
      receiptUrl: 'https://cbk-psi.vercel.app/public-bill/b1?t=tok1&doc=receipt',
    });
    expect(conf).toContain('Booking Confirmation');
    expect(conf).toContain('Non-Adjustable');
    expect(conf).toContain(
      'Booking Receipt Link: https://cbk-psi.vercel.app/public-bill/b1?t=tok1&doc=receipt',
    );
  });

  it('triggers 3-day reminders for pending balances and stops when fully settled or cancelled', () => {
    const pendingBooking = makeBooking({
      payment_due_date: '2026-12-13',
      payments: [{ id: 'p1', amount: 1000, mode: 'cash', paid_on: '2026-12-13' }],
    });
    expect(
      isThreeDayPaymentReminderDue(
        { ...pendingBooking, archived_at: '2026-12-15' },
        '2026-12-16',
        null,
      ),
    ).toBe(false);
    expect(
      isThreeDayPaymentReminderDue(
        { ...pendingBooking, status: 'confirmed', journey_status: 'not_started' },
        '2026-12-16',
        null,
      ),
    ).toBe(false);
    expect(isThreeDayPaymentReminderDue(pendingBooking, '2026-12-16', null)).toBe(true);
    expect(isThreeDayPaymentReminderDue(pendingBooking, '2026-12-16', '2026-12-14')).toBe(false);
    expect(isThreeDayPaymentReminderDue(pendingBooking, '2026-12-17', '2026-12-14')).toBe(true);

    const settledBooking = makeBooking({
      payment_due_date: '2026-12-13',
      payments: [{ id: 'p1', amount: 3000, mode: 'upi', paid_on: '2026-12-15' }],
    });
    expect(isThreeDayPaymentReminderDue(settledBooking, '2026-12-17', null)).toBe(false);

    const cancelledBooking = makeBooking({ status: 'cancelled', booking_status: 'cancelled' });
    expect(isThreeDayPaymentReminderDue(cancelledBooking, '2026-12-17', null)).toBe(false);

    const reminderText = buildThreeDayReminderText({
      businessName: 'Ankit Travels',
      booking: pendingBooking,
      balanceDue: 2000,
      upiId: 'ankit@upi',
    });
    expect(reminderText).toContain('2,000');
    expect(reminderText).toContain('ankit@upi');
  });
});
