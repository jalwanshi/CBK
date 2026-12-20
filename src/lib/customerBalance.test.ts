import { describe, expect, it } from 'vitest';
import {
  bookingBalance,
  bookingFullyPaid,
  bookingTotal,
  customerPendingBalance,
} from './customerBalance';
import type { BookingWithRelations } from '../types/database';

function makeBooking(
  overrides: Partial<BookingWithRelations> = {},
): BookingWithRelations {
  return {
    id: 'b-1',
    vehicle_id: 'v-1',
    customer_id: 'c-1',
    start_at: '2026-04-03T09:00:00+05:30',
    end_at: '2026-04-03T20:00:00+05:30',
    pickup: 'Bhiti',
    drop_place: 'Lucknow',
    status: 'confirmed',
    fare_type: 'fixed',
    rate: 0,
    min_km: 0,
    base_price: 0,
    free_km: 0,
    fixed_price: 4000,
    estimated_km: 180,
    start_odo: null,
    end_odo: null,
    driver_charge: 0,
    toll: 0,
    parking: 0,
    night_halt: 0,
    discount: 0,
    vehicle: null,
    payments: [],
    ...overrides,
  };
}

describe('customerBalance helper', () => {
  it('delegates total and balance math to fare.ts', () => {
    const b = makeBooking({
      toll: 300,
      discount: 100,
      payments: [{ id: 'p-1', amount: 1500, mode: 'upi', paid_on: '2026-04-01' }],
    });
    expect(bookingTotal(b)).toBe(4200);
    expect(bookingBalance(b)).toBe(2700);
  });

  it('ignores enquiry and cancelled bookings in pending balance', () => {
    const bookings = [
      makeBooking({ id: 'b1', status: 'confirmed', fixed_price: 4000 }),
      makeBooking({ id: 'b2', status: 'enquiry', fixed_price: 5000 }),
      makeBooking({ id: 'b3', status: 'cancelled', fixed_price: 3000 }),
      makeBooking({
        id: 'b4',
        status: 'completed',
        fixed_price: 2000,
        payments: [{ id: 'p2', amount: 2000, mode: 'cash', paid_on: '2026-04-02' }],
      }),
    ];
    expect(customerPendingBalance(bookings)).toBe(4000);
  });

  it('handles GST, non-adjusted advances, and cancelled bookings per v2 rules', () => {
    const gstWithUnadjusted = makeBooking({
      fixed_price: 0,
      fare_type: 'base_km',
      base_price: 2000,
      rate: 10,
      estimated_km: 100,
      gst_enabled: true,
      gst_rate: 5,
      payments: [
        { id: 'p1', amount: 500, mode: 'cash', paid_on: '2026-04-01', adjusts_bill: false },
      ],
    });
    expect(bookingTotal(gstWithUnadjusted)).toBe(3150);
    expect(bookingBalance(gstWithUnadjusted)).toBe(3150);

    const cancelledWithAdvance = makeBooking({
      status: 'cancelled',
      fixed_price: 3000,
      payments: [
        { id: 'p2', amount: 500, mode: 'upi', paid_on: '2026-04-01', adjusts_bill: true },
      ],
    });
    expect(bookingBalance(cancelledWithAdvance)).toBe(0);
  });

  it('marks bookingFullyPaid true once full adjusted payment is collected', () => {
    const partial = makeBooking({
      fixed_price: 2500,
      payments: [{ id: 'p1', amount: 1000, mode: 'cash', paid_on: '2026-04-01' }],
    });
    expect(bookingFullyPaid(partial)).toBe(false);

    const paidFull = makeBooking({
      fixed_price: 2500,
      payments: [
        { id: 'p1', amount: 1000, mode: 'cash', paid_on: '2026-04-01' },
        { id: 'p2', amount: 1500, mode: 'upi', paid_on: '2026-04-02' },
      ],
    });
    expect(bookingFullyPaid(paidFull)).toBe(true);
  });
});

