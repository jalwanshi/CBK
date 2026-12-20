import { describe, expect, it } from 'vitest';
import {
  adjustedPaidTotal,
  balanceDue,
  calculateBookingFinance,
  calculateChargeableDistance,
  calculateFare,
  calculateJourneyProfit,
  calculateSettlementSummary,
  calculateTripFareComponentBreakdown,
  deriveOperationalStatus,
  fromPaise,
  isBookingFullyPaid,
  receivedTotal,
  splitGst,
  toPaise,
  type FareInput,
} from './fare';

const base: FareInput = {
  fare_type: 'per_km', rate: 0, min_km: 0, base_price: 0, free_km: 0, fixed_price: 0,
  estimated_km: 0, start_odo: null, end_odo: null,
  driver_charge: 0, toll: 0, parking: 0, night_halt: 0, discount: 0,
};

describe('calculateFare', () => {
  it('per km', () => {
    expect(calculateFare({ ...base, rate: 14, estimated_km: 150 }).total).toBe(2100);
  });
  it('per km me minimum km lagta hai', () => {
    expect(calculateFare({ ...base, rate: 14, min_km: 100, estimated_km: 15 }).total).toBe(1400);
  });
  it('base + km', () => {
    const b = { ...base, fare_type: 'base_km' as const, base_price: 2000, rate: 10, estimated_km: 150 };
    expect(calculateFare(b).total).toBe(3500);
    expect(calculateFare({ ...b, free_km: 50 }).total).toBe(3000);
    expect(calculateFare({ ...b, free_km: 200 }).total).toBe(2000);
  });
  it('fixed route, extras aur discount ke saath', () => {
    const r = calculateFare({ ...base, fare_type: 'fixed', fixed_price: 4000, toll: 300, driver_charge: 500, discount: 200 });
    expect(r).toMatchObject({ fare: 4000, extras: 800, total: 4600 });
  });
  it('meter reading ho to andaze ki jagah wahi', () => {
    const r = calculateFare({ ...base, rate: 10, estimated_km: 100, start_odo: 45000, end_odo: 45180 });
    expect(r).toMatchObject({ km: 180, total: 1800 });
  });
  it('total kabhi minus nahi', () => {
    expect(calculateFare({ ...base, fare_type: 'fixed', fixed_price: 100, discount: 500 }).total).toBe(0);
  });
  it('baaki paisa', () => {
    expect(balanceDue(4600, [{ amount: 1000 }, { amount: 600 }])).toBe(3000);
  });

  // v2 required tests
  it('v2: base 2000 + 100 km x 10 = 3000', () => {
    const r = calculateFare({
      ...base,
      fare_type: 'base_km',
      base_price: 2000,
      free_km: 0,
      rate: 10,
      estimated_km: 100,
    });
    expect(r.total).toBe(3000);
  });

  it('v2: fixed 2000 = 2000', () => {
    const r = calculateFare({
      ...base,
      fare_type: 'fixed',
      fixed_price: 2000,
    });
    expect(r.total).toBe(2000);
  });

  it('v2: per km 100 x 14 = 1400', () => {
    const r = calculateFare({
      ...base,
      fare_type: 'per_km',
      rate: 14,
      estimated_km: 100,
    });
    expect(r.total).toBe(1400);
  });

  it('v2: total 3000 with advance 500 adjusted -> pending 2500', () => {
    const payments = [{ amount: 500, adjusts_bill: true }];
    expect(receivedTotal(payments)).toBe(500);
    expect(adjustedPaidTotal(payments)).toBe(500);
    expect(balanceDue(3000, payments, 'confirmed')).toBe(2500);
  });

  it('v2: total 3000 with advance 500 not adjusted -> pending 3000', () => {
    const payments = [{ amount: 500, adjusts_bill: false }];
    expect(receivedTotal(payments)).toBe(500);
    expect(adjustedPaidTotal(payments)).toBe(0);
    expect(balanceDue(3000, payments, 'confirmed')).toBe(3000);
  });

  it('v2: cancelled with 500 advance -> received 500, pending 0', () => {
    const payments = [{ amount: 500, adjusts_bill: true }];
    expect(receivedTotal(payments)).toBe(500);
    expect(balanceDue(3000, payments, 'cancelled')).toBe(0);
  });

  it('v2: subtotal 3000 with 5% GST -> total 3150', () => {
    const r = calculateFare({
      ...base,
      fare_type: 'base_km',
      base_price: 2000,
      free_km: 0,
      rate: 10,
      estimated_km: 100,
      gst_enabled: true,
      gst_rate: 5,
    });
    expect(r).toMatchObject({ subtotal: 3000, gst: 150, total: 3150 });
    expect(splitGst(r.gst, 'cgst_sgst')).toEqual({ cgst: 75, sgst: 75, igst: 0 });
    expect(splitGst(r.gst, 'igst')).toEqual({ cgst: 0, sgst: 0, igst: 150 });
  });

  // Integer paise precision & complete settlement flow tests
  it('avoids floating point errors using integer paise arithmetic', () => {
    expect(toPaise(0.1) + toPaise(0.2)).toBe(30);
    expect(fromPaise(30)).toBe(0.3);

    const r = calculateFare({
      ...base,
      fare_type: 'fixed',
      fixed_price: 2000.1,
      toll: 0.2,
      other_charge: 150.5,
      discount: 0.8,
      gst_enabled: true,
      gst_rate: 5,
    });
    expect(r.subtotal).toBe(2150);
    expect(r.gst).toBe(107.5);
    expect(r.total).toBe(2257.5);
  });

  it('settlement: fixed fare with no advance', () => {
    const fare = calculateFare({ ...base, fare_type: 'fixed', fixed_price: 2000 });
    const s = calculateSettlementSummary({
      total: fare.total,
      existingPayments: [],
      newPayments: [{ amount: 2000 }],
      status: 'completed',
    });
    expect(s).toEqual({
      total: 2000,
      deductedAdvance: 0,
      nonDeductedAdvance: 0,
      amountPayableAfterAdvance: 2000,
      receivedNow: 2000,
      totalReceived: 2000,
      balancePending: 0,
      paymentStatus: 'paid',
    });
  });

  it('settlement: base + km with advance deducted and partial payment', () => {
    const fare = calculateFare({
      ...base,
      fare_type: 'base_km',
      base_price: 2000,
      free_km: 50,
      rate: 10,
      estimated_km: 150,
      toll: 300,
      other_charge: 200,
      discount: 100,
      gst_enabled: true,
      gst_rate: 5,
    });
    // fare = 2000 + 100*10 = 3000; extras = 500; discount = 100 -> subtotal = 3400; gst = 170; total = 3570
    expect(fare.total).toBe(3570);

    const partial = calculateSettlementSummary({
      total: fare.total,
      existingPayments: [{ amount: 1000, adjusts_bill: true }],
      newPayments: [{ amount: 1500 }],
      status: 'completed',
    });
    expect(partial.amountPayableAfterAdvance).toBe(2570);
    expect(partial.balancePending).toBe(1070);
    expect(partial.totalReceived).toBe(2500);
    expect(partial.paymentStatus).toBe('partly_paid');
  });

  it('settlement: per-km with advance NOT deducted, GST off, then later payment', () => {
    const fare = calculateFare({
      ...base,
      fare_type: 'per_km',
      rate: 14,
      start_odo: 1000,
      end_odo: 1100,
      gst_enabled: false,
    });
    expect(fare.total).toBe(1400);

    const first = calculateSettlementSummary({
      total: fare.total,
      existingPayments: [{ amount: 500, adjusts_bill: false }],
      newPayments: [{ amount: 400 }],
      status: 'completed',
    });
    expect(first.deductedAdvance).toBe(0);
    expect(first.nonDeductedAdvance).toBe(500);
    expect(first.amountPayableAfterAdvance).toBe(1400);
    expect(first.balancePending).toBe(1000);
    expect(first.totalReceived).toBe(900);
    expect(first.paymentStatus).toBe('partly_paid');

    const later = calculateSettlementSummary({
      total: fare.total,
      existingPayments: [
        { amount: 500, adjusts_bill: false },
        { amount: 400, adjusts_bill: true },
        { amount: 1000, adjusts_bill: true },
      ],
      newPayments: [],
      status: 'completed',
    });
    expect(later.balancePending).toBe(0);
    expect(later.totalReceived).toBe(1900);
    expect(later.paymentStatus).toBe('paid');
  });

  it('settlement: cancelled booking retains advance as income and balance stays 0', () => {
    const s = calculateSettlementSummary({
      total: 3000,
      existingPayments: [{ amount: 500, adjusts_bill: true }],
      newPayments: [],
      status: 'cancelled',
    });
    expect(s.totalReceived).toBe(500);
    expect(s.balancePending).toBe(0);
    expect(s.paymentStatus).toBe('cancelled');
  });

  it('isBookingFullyPaid detects full payment accurately across states', () => {
    expect(
      isBookingFullyPaid({
        status: 'confirmed',
        total: 2000,
        payments: [{ amount: 2000, adjusts_bill: true }],
      }),
    ).toBe(true);

    expect(
      isBookingFullyPaid({
        status: 'ongoing',
        total: 3150,
        payments: [
          { amount: 1000, adjusts_bill: true },
          { amount: 2150, adjusts_bill: true },
        ],
      }),
    ).toBe(true);

    expect(
      isBookingFullyPaid({
        status: 'confirmed',
        total: 2000,
        payments: [{ amount: 2000, adjusts_bill: false }],
      }),
    ).toBe(false);

    expect(
      isBookingFullyPaid({
        status: 'cancelled',
        total: 2000,
        payments: [{ amount: 2000, adjusts_bill: true }],
      }),
    ).toBe(false);

    expect(
      isBookingFullyPaid({
        status: 'confirmed',
        total: 0,
        payments: [],
      }),
    ).toBe(false);

    expect(
      isBookingFullyPaid({
        status: 'completed',
        total: 0,
        payments: [],
      }),
    ).toBe(true);
  });
});

describe('SafarBook v3 Centralized Financial & Distance Engine', () => {
  it('Two Way distance doubles one-way distance once without doubling repositioning or total inputs', () => {
    expect(
      calculateChargeableDistance({
        journeyType: 'two_way',
        distanceInputMode: 'one_way',
        enteredKm: 120,
        repositioningKm: 15,
      }),
    ).toEqual({
      routeKm: 240,
      repositioningKm: 15,
      totalChargeableKm: 255,
      wasDoubled: true,
    });

    expect(
      calculateChargeableDistance({
        journeyType: 'two_way',
        distanceInputMode: 'total',
        enteredKm: 240,
        repositioningKm: 15,
      }),
    ).toEqual({
      routeKm: 240,
      repositioningKm: 15,
      totalChargeableKm: 255,
      wasDoubled: false,
    });

    expect(
      calculateChargeableDistance({
        journeyType: 'one_way',
        distanceInputMode: 'one_way',
        enteredKm: 120,
        repositioningKm: 15,
        actualOdoKm: 135,
      }),
    ).toEqual({
      routeKm: 135,
      repositioningKm: 15,
      totalChargeableKm: 150,
      wasDoubled: false,
    });
  });

  it('supports Base+KM, Only KM, Fixed Price, Fixed/% Discount, Extra charges, and GST', () => {
    // Model A: Base 1000 + 200km x 10 = 3000
    expect(
      calculateFare({
        ...base,
        fare_type: 'base_km',
        base_price: 1000,
        free_km: 0,
        rate: 10,
        estimated_km: 200,
      }).total,
    ).toBe(3000);

    // Fixed fare stays fixed even when odometer distance changes
    expect(
      calculateFare({
        ...base,
        fare_type: 'fixed',
        fixed_price: 3000,
        start_odo: 1000,
        end_odo: 1450,
      }).total,
    ).toBe(3000);

    // Percentage discount + waiting + extra_km_charges + 5% GST
    const res = calculateFare({
      ...base,
      fare_type: 'fixed',
      fixed_price: 4000,
      toll: 500,
      waiting_charges: 300,
      extra_km_charges: 200,
      discount_type: 'percentage',
      discount_value: 10, // 10% of 5000 = 500 -> subtotal 4500 -> 5% GST = 225 -> total 4725
      gst_enabled: true,
      gst_rate: 5,
    });
    expect(res).toMatchObject({
      fare: 4000,
      extras: 1000,
      discount: 500,
      subtotal: 4500,
      gst: 225,
      total: 4725,
    });
  });

  it('handles Option A (No Advance), Option B (Adjustable Advance), Option C (Separate Booking Fee), and Both Combined', () => {
    const fare3000: FareInput = { ...base, fare_type: 'fixed', fixed_price: 3000 };

    // Scenario A: No Advance
    const noAdv = calculateBookingFinance({
      fareInput: fare3000,
      bookingStatus: 'confirmed',
      journeyStatus: 'not_started',
      payments: [],
    });
    expect(noAdv).toMatchObject({
      journeyTotal: 3000,
      separateBookingFee: 0,
      grandTotalPayable: 3000,
      totalOutstanding: 3000,
      paymentStatus: 'unpaid',
    });

    // Scenario B: Adjustable Advance 500
    const adjAdv = calculateBookingFinance({
      fareInput: fare3000,
      bookingStatus: 'confirmed',
      journeyStatus: 'not_started',
      payments: [{ amount: 500, allocation: 'fare', category: 'adjustable_advance' }],
    });
    expect(adjAdv).toMatchObject({
      journeyTotal: 3000,
      adjustableFarePayments: 500,
      outstandingFare: 2500,
      totalOutstanding: 2500,
      paymentStatus: 'partially_paid',
    });

    // Scenario C: Non-Adjustable Booking Fee 500 -> Grand total 3500, Booking Fee paid 500, Remaining Fare 3000
    const feeOnly = calculateBookingFinance({
      fareInput: { ...fare3000, booking_fee: 500 },
      bookingStatus: 'confirmed',
      journeyStatus: 'not_started',
      payments: [{ amount: 500, allocation: 'booking_fee', category: 'booking_fee', adjusts_bill: false }],
    });
    expect(feeOnly).toMatchObject({
      journeyTotal: 3000,
      separateBookingFee: 500,
      grandTotalPayable: 3500,
      bookingFeePayments: 500,
      adjustableFarePayments: 0,
      outstandingBookingFee: 0,
      outstandingFare: 3000,
      totalOutstanding: 3000,
      paymentStatus: 'partially_paid',
    });

    // Both Combined: Booking Fee 500 paid + Adjustable Advance 1000 paid -> Remaining Fare 2000
    const both = calculateBookingFinance({
      fareInput: { ...fare3000, booking_fee: 500 },
      bookingStatus: 'confirmed',
      journeyStatus: 'completed',
      payments: [
        { amount: 500, allocation: 'booking_fee', category: 'booking_fee', adjusts_bill: false },
        { amount: 1000, allocation: 'fare', category: 'adjustable_advance', adjusts_bill: true },
      ],
    });
    expect(both).toMatchObject({
      grandTotalPayable: 3500,
      netPaymentsReceived: 1500,
      outstandingBookingFee: 0,
      outstandingFare: 2000,
      totalOutstanding: 2000,
      paymentStatus: 'partially_paid',
    });
  });

  it('handles Fully Prepaid upcoming, Completed w/ pending, Excess payment, Reversals, Cancellation Refunds & Profit', () => {
    const fare3000: FareInput = { ...base, fare_type: 'fixed', fixed_price: 3000 };

    // Fully paid before journey starts -> operational label stays upcoming/today_journey
    const prepaid = calculateBookingFinance({
      fareInput: fare3000,
      bookingStatus: 'confirmed',
      journeyStatus: 'not_started',
      payments: [{ amount: 3000, allocation: 'fare', category: 'pre_journey' }],
    });
    expect(prepaid.paymentStatus).toBe('fully_paid');
    expect(
      deriveOperationalStatus({
        bookingStatus: 'confirmed',
        journeyStatus: 'not_started',
        paymentStatus: prepaid.paymentStatus,
        startYmd: '2027-02-12',
        endAtIso: '2027-02-13T18:00:00+05:30',
        todayYmd: '2026-12-16',
      }),
    ).toBe('upcoming');

    // Completed with pending payment -> operational status 'payment_pending'
    const completedPending = calculateBookingFinance({
      fareInput: fare3000,
      bookingStatus: 'confirmed',
      journeyStatus: 'completed',
      payments: [
        { amount: 500, allocation: 'fare', category: 'adjustable_advance' },
        { amount: 1500, allocation: 'fare', category: 'completion' },
      ],
    });
    expect(completedPending.totalOutstanding).toBe(1000);
    expect(completedPending.paymentStatus).toBe('partially_paid');
    expect(
      deriveOperationalStatus({
        bookingStatus: 'confirmed',
        journeyStatus: 'completed',
        paymentStatus: completedPending.paymentStatus,
        startYmd: '2026-12-10',
        endAtIso: '2026-12-11T18:00:00+05:30',
        todayYmd: '2026-12-16',
      }),
    ).toBe('payment_pending');

    // Excess payment + Reversal + Refund
    const overpaid = calculateBookingFinance({
      fareInput: fare3000,
      bookingStatus: 'confirmed',
      journeyStatus: 'completed',
      payments: [
        { amount: 1500, allocation: 'fare', transaction_status: 'reversed' },
        { amount: -1500, allocation: 'fare', category: 'reversal' },
        { amount: 3500, allocation: 'fare', category: 'balance_settlement' },
      ],
    });
    expect(overpaid.netPaymentsReceived).toBe(3500);
    expect(overpaid.totalOutstanding).toBe(0);
    expect(overpaid.excessPayment).toBe(500);
    expect(overpaid.paymentStatus).toBe('overpaid');

    // Cancellation with retained booking fee 500 + refund of 1000 adjustable advance
    const cancelledRefund = calculateBookingFinance({
      fareInput: { ...fare3000, booking_fee: 500 },
      bookingStatus: 'cancelled',
      journeyStatus: 'cancelled',
      retainedBookingFee: 500,
      retainedAdvance: 0,
      payments: [
        { amount: 500, allocation: 'booking_fee', category: 'booking_fee' },
        { amount: 1000, allocation: 'fare', category: 'adjustable_advance' },
        { amount: -1000, allocation: 'fare', category: 'refund' },
      ],
    });
    expect(cancelledRefund.grandTotalPayable).toBe(500);
    expect(cancelledRefund.netPaymentsReceived).toBe(500);
    expect(cancelledRefund.refundDue).toBe(0);
    expect(cancelledRefund.paymentStatus).toBe('refunded');

    // Profit calculation excludes GST and deducts journey expenses
    expect(
      calculateJourneyProfit({
        earnedJourneyRevenue: 3000,
        earnedBookingFeeRevenue: 500,
        journeyExpenses: 1200,
        revenueAdjustments: 100,
      }),
    ).toBe(2200);
  });

  it('bifurcates base and distance fare components cleanly across all models', () => {
    expect(
      calculateTripFareComponentBreakdown({
        ...base,
        fare_type: 'base_km',
        base_price: 2000,
        free_km: 100,
        rate: 12,
        estimated_km: 250,
      }),
    ).toEqual({
      baseComponent: 2000,
      distanceComponent: 1800,
      chargeableKm: 250,
      billableKm: 150,
      extraKmBeyondFree: 150,
    });

    expect(
      calculateTripFareComponentBreakdown({
        ...base,
        fare_type: 'per_km',
        rate: 11,
        min_km: 150,
        estimated_km: 100,
      }),
    ).toEqual({
      baseComponent: 0,
      distanceComponent: 1650,
      chargeableKm: 100,
      billableKm: 150,
      extraKmBeyondFree: 150,
    });

    expect(
      calculateTripFareComponentBreakdown({
        ...base,
        fare_type: 'fixed',
        fixed_price: 4500,
        estimated_km: 180,
      }),
    ).toEqual({
      baseComponent: 4500,
      distanceComponent: 0,
      chargeableKm: 180,
      billableKm: 180,
      extraKmBeyondFree: 0,
    });
  });
});

import {webFare} from './fare';
describe('Online advance',()=>{
 it('uses one base charge and credits the payment only once',()=>{
  const q=webFare(2000,10,150,true)
  expect(q).toMatchObject({total:5000,advance:250,due:4750,km:300})
  expect(webFare(2000,10,150,false)).toMatchObject({total:3500,advance:175,due:3325,km:150})
  expect(webFare(0,10.01,150.5,false).total).toBe(1506.51)
 })
})
