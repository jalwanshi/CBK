import { describe, expect, it } from 'vitest';
import { partitionVehiclesByAvailability, type BookingSlot } from './bookingAvailability';
import { buildBillSnapshot } from './billSnapshot';
import { calendarDaySummary, getWeekDatesYmd, monthCalendarStats } from './calendarUtils';
import {
  customerPendingBalance,
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
  resolveInvoiceStatus,
} from './customerBalance';
import { scheduleRangeIso } from './dateRangeIst';
import {
  calculateBookingFinance,
  calculateChargeableDistance,
  calculateFare,
  calculateJourneyProfit,
  deriveOperationalStatus,
  type FareInput,
} from './fare';
import {
  buildFinancialReport,
  computeDashboardMetrics,
  resolveReportDateRange,
} from './financialReports';
import {
  isThreeDayPaymentReminderDue,
  makeIdempotencyKey,
} from './paymentService';
import type {
  BillRecord,
  BookingWithRelations,
  Expense,
  Profile,
  Vehicle,
} from '../types/database';

function baseFareInput(overrides: Partial<FareInput> = {}): FareInput {
  return {
    fare_type: 'fixed',
    rate: 10,
    min_km: 0,
    base_price: 1000,
    free_km: 0,
    fixed_price: 3000,
    estimated_km: 200,
    start_odo: null,
    end_odo: null,
    driver_charge: 0,
    toll: 0,
    parking: 0,
    night_halt: 0,
    discount: 0,
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-ertiga',
    owner_id: 'owner-1',
    name: 'Ertiga',
    reg_number: 'UP45AB1234',
    fuel_type: 'diesel',
    seats: 7,
    color: '#0B1F3A',
    per_km_rate: 10,
    base_price: 1000,
    insurance_expiry: null,
    puc_expiry: null,
    permit_expiry: null,
    active: true,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function makeBooking(overrides: Partial<BookingWithRelations> = {}): BookingWithRelations {
  return {
    id: 'bk-1',
    booking_number: 'BK-2026-0001',
    booking_date: '2026-12-15',
    vehicle_id: 'veh-ertiga',
    customer_id: 'cust-1',
    start_at: '2026-12-16T08:00:00+05:30',
    end_at: '2026-12-17T18:00:00+05:30',
    pickup: 'Bhiti',
    drop_place: 'Lucknow',
    status: 'confirmed',
    booking_status: 'confirmed',
    journey_status: 'not_started',
    fare_type: 'fixed',
    rate: 10,
    min_km: 0,
    base_price: 1000,
    free_km: 0,
    fixed_price: 3000,
    estimated_km: 200,
    start_odo: null,
    end_odo: null,
    driver_charge: 0,
    toll: 0,
    parking: 0,
    night_halt: 0,
    discount: 0,
    vehicle: makeVehicle(),
    customer: {
      id: 'cust-1',
      name: 'Ramesh',
      phone: '9876543210',
      address: 'Bhiti',
    },
    payments: [],
    ...overrides,
  };
}

const sampleProfile: Profile = {
  id: 'owner-1',
  full_name: 'Ankit Nishad',
  phone: '9876543210',
  business_name: 'Ankit Tour & Travels',
  garage_location: 'Bhiti',
  upi_id: 'ankit@okicici',
  next_bill_no: 1,
  gst_enabled: true,
  gstin: '09ABCDE1234F1Z5',
  gst_rate: 5,
  sac_code: '9964',
  created_at: '2026-01-01T00:00:00Z',
};

describe('SafarBook v3 Mandatory 30-Scenario End-to-End Verification', () => {
  it('Scenarios 1-5: No advance, Adjustable advance, Booking fee, Both types, Full prepaid', () => {
    // 1. Booking without advance
    const s1 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [],
    });
    expect(s1.totalOutstanding).toBe(3000);
    expect(s1.paymentStatus).toBe('unpaid');

    // 2. Adjustable advance (deducted from fare)
    const s2 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [{ amount: 500, category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true }],
    });
    expect(s2.adjustableFarePayments).toBe(500);
    expect(s2.totalOutstanding).toBe(2500);
    expect(s2.paymentStatus).toBe('partially_paid');

    // 3. Non-adjustable booking fee (separate charge, NOT deducted from 3000 fare)
    const s3 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000, booking_fee: 500 }),
      payments: [{ amount: 500, category: 'booking_fee', allocation: 'booking_fee', adjusts_bill: false }],
    });
    expect(s3.separateBookingFee).toBe(500);
    expect(s3.grandTotalPayable).toBe(3500);
    expect(s3.bookingFeePayments).toBe(500);
    expect(s3.outstandingFare).toBe(3000);
    expect(s3.totalOutstanding).toBe(3000);

    // 4. Both booking fee (500) + adjustable advance (1000)
    const s4 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000, booking_fee: 500 }),
      payments: [
        { amount: 500, category: 'booking_fee', allocation: 'booking_fee', adjusts_bill: false },
        { amount: 1000, category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true },
      ],
    });
    expect(s4.netPaymentsReceived).toBe(1500);
    expect(s4.totalOutstanding).toBe(2000);

    // 5. Fully prepaid upcoming booking stays Upcoming even when fully paid
    const s5 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [{ amount: 3000, category: 'pre_journey', allocation: 'fare', adjusts_bill: true }],
    });
    expect(s5.paymentStatus).toBe('fully_paid');
    expect(s5.totalOutstanding).toBe(0);
    expect(
      deriveOperationalStatus({
        bookingStatus: 'confirmed',
        journeyStatus: 'not_started',
        paymentStatus: s5.paymentStatus,
        startYmd: '2027-02-12',
        endAtIso: '2027-02-13T18:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('upcoming');
  });

  it('Scenarios 6-11: Partial payments, Completed-unpaid, Later settlement, Excess/Refund, Cancellation', () => {
    // 6 & 7. Completed journey with partial payment (500 + 1500 = 2000 paid, 1000 pending)
    const s6 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      bookingStatus: 'confirmed',
      journeyStatus: 'completed',
      payments: [
        { amount: 500, category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true },
        { amount: 1500, category: 'completion', allocation: 'fare', adjusts_bill: true },
      ],
    });
    expect(s6.paymentStatus).toBe('partially_paid');
    expect(s6.totalOutstanding).toBe(1000);
    expect(
      deriveOperationalStatus({
        bookingStatus: 'confirmed',
        journeyStatus: 'completed',
        paymentStatus: s6.paymentStatus,
        startYmd: '2026-12-10',
        endAtIso: '2026-12-11T18:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('payment_pending');

    // 8. Settled later in installment -> stops 3-day reminder
    const settledBooking = makeBooking({
      status: 'completed',
      journey_status: 'completed',
      payment_due_date: '2026-12-12',
      payments: [
        { id: 'p1', amount: 500, mode: 'upi', paid_on: '2026-12-10', allocation: 'fare', adjusts_bill: true },
        { id: 'p2', amount: 1500, mode: 'cash', paid_on: '2026-12-11', allocation: 'fare', adjusts_bill: true },
        { id: 'p3', amount: 1000, mode: 'upi', paid_on: '2026-12-16', allocation: 'fare', adjusts_bill: true },
      ],
    });
    expect(isThreeDayPaymentReminderDue(settledBooking, '2026-12-16', null)).toBe(false);

    // 9. Excess payment + refund
    const s9Over = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [{ amount: 3500, category: 'completion', allocation: 'fare', adjusts_bill: true }],
    });
    expect(s9Over.excessPayment).toBe(500);
    expect(s9Over.paymentStatus).toBe('overpaid');

    const s9Refunded = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [
        { amount: 3500, category: 'completion', allocation: 'fare', adjusts_bill: true },
        { amount: -500, category: 'refund', allocation: 'fare', adjusts_bill: true },
      ],
    });
    expect(s9Refunded.excessPayment).toBe(0);
    expect(s9Refunded.paymentStatus).toBe('fully_paid');

    // 10. Cancelled with retained advance -> 0 outstanding
    const s10 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000, booking_fee: 500 }),
      bookingStatus: 'cancelled',
      journeyStatus: 'cancelled',
      retainedAdvance: 500,
      retainedBookingFee: 500,
      refundStatus: 'none',
      payments: [
        { amount: 500, category: 'booking_fee', allocation: 'booking_fee', adjusts_bill: false },
        { amount: 500, category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true },
      ],
    });
    expect(s10.totalOutstanding).toBe(0);
    expect(s10.refundDue).toBe(0);

    // 11. Cancelled with refund due (1500 paid - 500 retained = 1000 refund due)
    const s11 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      bookingStatus: 'cancelled',
      journeyStatus: 'cancelled',
      retainedAdvance: 500,
      retainedBookingFee: 0,
      refundStatus: 'due',
      payments: [{ amount: 1500, category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true }],
    });
    expect(s11.refundDue).toBe(1000);
    expect(s11.paymentStatus).toBe('refund_due');
  });

  it('Scenarios 12-19: Base+KM, Only KM, Fixed lock, Two-Way no double count, Actual dist, Extras, Discounts, GST', () => {
    // 12. Base + KM
    const f12 = calculateFare(
      baseFareInput({ fare_type: 'base_km', base_price: 1000, free_km: 0, rate: 10, estimated_km: 200 }),
    );
    expect(f12.fare).toBe(3000);

    // 13. Only KM
    const f13 = calculateFare(
      baseFareInput({ fare_type: 'per_km', rate: 10, estimated_km: 200 }),
    );
    expect(f13.fare).toBe(2000);

    // 14 & 16. Fixed price remains fixed even if actual odometer distance jumps from 150 to 400
    const f14 = calculateFare(
      baseFareInput({
        fare_type: 'fixed',
        fixed_price: 3000,
        estimated_km: 400,
        start_odo: 1000,
        end_odo: 1400,
      }),
    );
    expect(f14.fare).toBe(3000);

    // 15. Two Way distance avoids double counting & does not double repositioning KM
    const dOneWayEntered = calculateChargeableDistance({
      journeyType: 'two_way',
      distanceInputMode: 'one_way',
      enteredKm: 100,
      repositioningKm: 15,
    });
    expect(dOneWayEntered.totalChargeableKm).toBe(215);
    expect(dOneWayEntered.wasDoubled).toBe(true);

    const dTotalEntered = calculateChargeableDistance({
      journeyType: 'two_way',
      distanceInputMode: 'total',
      enteredKm: 200,
      repositioningKm: 15,
    });
    expect(dTotalEntered.totalChargeableKm).toBe(215);
    expect(dTotalEntered.wasDoubled).toBe(false);

    // 17 & 18. Extras (extra km, waiting, toll, driver) + Fixed & Percentage discounts
    const f18Fixed = calculateFare(
      baseFareInput({
        fare_type: 'fixed',
        fixed_price: 3000,
        extra_km_charges: 400,
        waiting_charges: 200,
        toll: 300,
        driver_charge: 100,
        discount_type: 'fixed',
        discount_value: 500,
      }),
    );
    expect(f18Fixed.subtotal).toBe(3500);

    const f18Pct = calculateFare(
      baseFareInput({
        fare_type: 'fixed',
        fixed_price: 4000,
        discount_type: 'percentage',
        discount_value: 10,
      }),
    );
    expect(f18Pct.discount).toBe(400);
    expect(f18Pct.subtotal).toBe(3600);

    // 19. GST on vs off
    const fGstOff = calculateFare(
      baseFareInput({ fixed_price: 4000, gst_enabled: false, gst_rate: 5 }),
    );
    expect(fGstOff.gst).toBe(0);
    expect(fGstOff.total).toBe(4000);

    const fGstOn = calculateFare(
      baseFareInput({ fixed_price: 4000, gst_enabled: true, gst_rate: 5 }),
    );
    expect(fGstOn.gst).toBe(200);
    expect(fGstOn.total).toBe(4200);
  });

  it('Scenarios 20-30: Idempotency, Double booking, Reschedule, Combined Bill, Calendar, Reversals, Profit & Reports', () => {
    // 20. Unique idempotency keys
    expect(makeIdempotencyKey('tx')).not.toBe(makeIdempotencyKey('tx'));

    // 21 & 22. Vehicle double booking detection & rescheduling (excludeBookingId)
    const v = makeVehicle();
    const existingSlot: BookingSlot = {
      id: 'bk-1',
      vehicle_id: v.id,
      start_at: '2027-02-12T08:00:00+05:30',
      end_at: '2027-02-13T18:00:00+05:30',
      status: 'confirmed',
      pickup: 'Bhiti',
      drop_place: 'Varanasi',
      customer_name: 'Suresh',
    };
    const conflictCheck = partitionVehiclesByAvailability(
      [v],
      [existingSlot],
      '2027-02-12T10:00:00+05:30',
      '2027-02-13T12:00:00+05:30',
    );
    expect(conflictCheck.busyVehicles).toHaveLength(1);

    const selfReschedule = partitionVehiclesByAvailability(
      [v],
      [existingSlot],
      '2027-02-12T10:00:00+05:30',
      '2027-02-13T20:00:00+05:30',
      { excludeBookingId: 'bk-1' },
    );
    expect(selfReschedule.freeVehicles).toHaveLength(1);

    // 23 & 26. Multi-vehicle combined bill + separate booking fee bill without double billing
    const multiBooking = makeBooking({
      fixed_price: 5000,
      booking_fee: 500,
      booking_vehicles: [
        {
          id: 'bv-1',
          booking_id: 'bk-1',
          vehicle_id: 'veh-ertiga',
          assigned_start_at: '2026-12-16T08:00:00+05:30',
          assigned_end_at: '2026-12-17T18:00:00+05:30',
          status: 'confirmed',
          vehicle: makeVehicle({ id: 'veh-ertiga', name: 'Ertiga', reg_number: 'UP45AB1234' }),
        },
        {
          id: 'bv-2',
          booking_id: 'bk-1',
          vehicle_id: 'veh-dzire',
          assigned_start_at: '2026-12-16T08:00:00+05:30',
          assigned_end_at: '2026-12-17T18:00:00+05:30',
          status: 'confirmed',
          vehicle: makeVehicle({ id: 'veh-dzire', name: 'Dzire', reg_number: 'UP45CD5678' }),
        },
      ],
    });
    const feeBill = buildBillSnapshot({
      booking: multiBooking,
      profile: sampleProfile,
      invoiceKind: 'booking_fee',
    });
    expect(feeBill.snapshot.amounts.total).toBe(500);
    const finalBill = buildBillSnapshot({
      booking: multiBooking,
      profile: sampleProfile,
      invoiceKind: 'final',
    });
    expect(finalBill.snapshot.vehicles).toHaveLength(2);
    expect(finalBill.snapshot.amounts.booking_fee).toBe(500);

    // 24. Conservative unknown return range extends safety window
    const openEndRange = scheduleRangeIso({
      journeyDate: '2027-02-12',
      journeyTime: '08:00',
      returnTimeKnown: false,
    });
    expect(openEndRange.endIso > openEndRange.startIso).toBe(true);

    // 25. Legacy v2 booking without v3 columns works seamlessly
    const legacyV2Booking = makeBooking({
      booking_status: undefined,
      journey_status: undefined,
      booking_fee: undefined,
      payments: [{ id: 'p-leg', amount: 500, mode: 'cash', paid_on: '2026-12-10' }],
    });
    expect(resolveIndependentBookingStatus(legacyV2Booking)).toBe('confirmed');
    expect(resolveIndependentJourneyStatus(legacyV2Booking)).toBe('not_started');
    expect(customerPendingBalance([legacyV2Booking])).toBe(2500);

    // Invoice status resolution
    const bills: BillRecord[] = [];
    expect(resolveInvoiceStatus(bills)).toBe('not_generated');

    // 27. Calendar week helper & stats
    expect(getWeekDatesYmd('2026-12-16')).toHaveLength(7);
    const mStats = monthCalendarStats([makeBooking()], 2026, 11);
    expect(mStats.activeBookings).toHaveLength(1);
    expect(calendarDaySummary([v], [makeBooking()], '2026-12-16').dayBookings).toHaveLength(1);

    // 28. Payment reversal exclusion
    const s28 = calculateBookingFinance({
      fareInput: baseFareInput({ fixed_price: 3000 }),
      payments: [
        { amount: 1000, adjusts_bill: true, transaction_status: 'reversed' },
        { amount: 1000, adjusts_bill: true, transaction_status: 'completed' },
      ],
    });
    expect(s28.netPaymentsReceived).toBe(1000);
    expect(s28.totalOutstanding).toBe(2000);

    // 29 & 30. Profit excludes GST, unearned advance is NOT counted as earned revenue in Dashboard/Reports
    expect(
      calculateJourneyProfit({
        earnedJourneyRevenue: 4000,
        earnedBookingFeeRevenue: 500,
        journeyExpenses: 1200,
      }),
    ).toBe(3300);

    const upcomingWithAdvance = makeBooking({
      id: 'bk-up',
      status: 'confirmed',
      journey_status: 'not_started',
      fixed_price: 4000,
      gst_enabled: true,
      gst_rate: 5,
      payments: [{ id: 'p-adv', amount: 1000, mode: 'upi', paid_on: '2026-12-15', category: 'adjustable_advance', allocation: 'fare', adjusts_bill: true }],
    });
    const completedWithGst = makeBooking({
      id: 'bk-done',
      status: 'completed',
      journey_status: 'completed',
      actual_return_at: '2026-12-15T18:00:00+05:30',
      fixed_price: 5000,
      gst_enabled: true,
      gst_rate: 5,
      payments: [{ id: 'p-fin', amount: 5250, mode: 'cash', paid_on: '2026-12-15', category: 'completion', allocation: 'fare', adjusts_bill: true }],
    });
    const exp: Expense[] = [
      {
        id: 'exp-1',
        owner_id: 'owner-1',
        vehicle_id: 'veh-ertiga',
        type: 'diesel',
        amount: 1500,
        spent_on: '2026-12-15',
        note: 'Diesel',
      },
    ];

    const metrics = computeDashboardMetrics({
      bookings: [upcomingWithAdvance, completedWithGst],
      vehicles: [v],
      expenses: exp,
      todayYmd: '2026-12-15',
    });
    expect(metrics.earnedRevenue).toBe(5000); // Excludes GST (250) and unearned advance (1000)
    expect(metrics.adjustableAdvancesReceived).toBe(1000);
    expect(metrics.cashReceived).toBe(6250);
    expect(metrics.netProfit).toBe(3500); // 5000 - 1500 diesel

    const rng = resolveReportDateRange({
      period: 'daily',
      todayYmd: '2026-12-15',
    });
    const report = buildFinancialReport({
      vehicles: [v],
      bookings: [upcomingWithAdvance, completedWithGst],
      expenses: exp,
      fromYmd: rng.fromYmd,
      toYmd: rng.toYmd,
    });
    expect(report.gstCollected).toBe(250);
    expect(report.earnedRevenue).toBe(5000);
    expect(report.netProfit).toBe(3500);
  });
});
