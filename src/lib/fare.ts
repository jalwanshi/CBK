// Kiraye, GST, Discount, Booking Fee aur Balance ka poora hisab sirf is file me (integer paise math).
export type FareType = 'per_km' | 'base_km' | 'fixed';
export type GstType = 'cgst_sgst' | 'igst';
export type DiscountType = 'fixed' | 'percentage';
export type PaymentBillStatus = 'paid' | 'partly_paid' | 'pending' | 'cancelled';

export type DetailedPaymentStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'fully_paid'
  | 'overpaid'
  | 'refund_due'
  | 'refunded';

export type DetailedInvoiceStatus =
  | 'not_generated'
  | 'draft'
  | 'finalized'
  | 'adjusted'
  | 'cancelled';

export type OperationalBookingLabel =
  | 'draft'
  | 'upcoming'
  | 'today_journey'
  | 'in_progress'
  | 'overdue_completion'
  | 'completed'
  | 'payment_pending'
  | 'overpaid'
  | 'cancelled';

/** Field names database ke bookings columns jaise hi hain. */
export interface FareInput {
  fare_type: FareType;
  rate: number;
  min_km: number;
  base_price: number;
  free_km: number;
  fixed_price: number;
  estimated_km: number;
  start_odo: number | null;
  end_odo: number | null;
  chargeable_distance?: number | null;
  final_approved_fare?: number | null;
  driver_charge: number;
  toll: number;
  parking: number;
  night_halt: number;
  waiting_charges?: number;
  extra_km_charges?: number;
  other_charge?: number;
  discount: number;
  discount_type?: DiscountType;
  discount_value?: number;
  booking_fee?: number;
  gst_enabled?: boolean;
  gst_rate?: number;
}

export interface FareResult {
  km: number;
  fare: number;
  extras: number;
  discount: number;
  subtotal: number;
  gst: number;
  total: number;
}

export interface FarePayment {
  amount: number;
  adjusts_bill?: boolean;
  is_advance?: boolean;
  allocation?: 'fare' | 'booking_fee';
  category?:
    | 'adjustable_advance'
    | 'booking_fee'
    | 'pre_journey'
    | 'during_journey'
    | 'completion'
    | 'partial_payment'
    | 'balance_settlement'
    | 'refund'
    | 'reversal';
  transaction_status?: 'completed' | 'reversed' | 'pending_sync' | 'failed';
}

/** Converts rupees to exact integer paise (avoids floating-point drift). */
export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/** Converts integer paise back to rupees with 2-decimal precision. */
export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

const cleanKm = (km: number): number =>
  Number.isFinite(km) ? Math.max(0, Math.round(km * 10) / 10) : 0;

export function tripKm(
  b: Pick<FareInput, 'start_odo' | 'end_odo' | 'estimated_km' | 'chargeable_distance'>,
): number {
  if (b.start_odo != null && b.end_odo != null) {
    return cleanKm(b.end_odo - b.start_odo);
  }
  if (b.chargeable_distance != null && Number.isFinite(b.chargeable_distance)) {
    return cleanKm(b.chargeable_distance);
  }
  return cleanKm(b.estimated_km);
}

/**
 * Computes chargeable distance cleanly for Local / One Way / Two Way trips.
 * Doubles ONLY entered route distance when journeyType === 'two_way' AND
 * distanceInputMode === 'one_way'. Never doubles repositioningKm.
 */
export function calculateChargeableDistance(params: {
  journeyType: 'local' | 'one_way' | 'two_way';
  distanceInputMode: 'one_way' | 'total';
  enteredKm: number;
  repositioningKm?: number;
  actualOdoKm?: number | null;
}): {
  routeKm: number;
  repositioningKm: number;
  totalChargeableKm: number;
  wasDoubled: boolean;
} {
  const repoKm = cleanKm(params.repositioningKm ?? 0);
  if (params.actualOdoKm != null && Number.isFinite(params.actualOdoKm)) {
    const actual = cleanKm(params.actualOdoKm);
    return {
      routeKm: actual,
      repositioningKm: repoKm,
      totalChargeableKm: cleanKm(actual + repoKm),
      wasDoubled: false,
    };
  }

  const baseEntered = cleanKm(params.enteredKm);
  const shouldDouble =
    params.journeyType === 'two_way' && params.distanceInputMode === 'one_way';
  const routeKm = shouldDouble ? cleanKm(baseEntered * 2) : baseEntered;

  return {
    routeKm,
    repositioningKm: repoKm,
    totalChargeableKm: cleanKm(routeKm + repoKm),
    wasDoubled: shouldDouble,
  };
}

export function resolveDiscountPaise(params: {
  grossPaise: number;
  discount: number;
  discountType?: DiscountType;
  discountValue?: number;
}): number {
  const gross = Math.max(0, Math.round(params.grossPaise));
  if (params.discountType === 'percentage') {
    const pct = Math.min(
      100,
      Math.max(0, Number.isFinite(params.discountValue) ? Number(params.discountValue) : 0),
    );
    return Math.min(gross, Math.round((gross * pct) / 100));
  }
  const rawFixed =
    params.discountValue != null &&
    Number.isFinite(params.discountValue) &&
    params.discountValue > 0 &&
    (!params.discount || params.discount === 0)
      ? params.discountValue
      : params.discount;
  return Math.max(0, toPaise(rawFixed));
}

export function calculateFare(b: FareInput): FareResult {
  const km = tripKm(b);
  const ratePaise = Math.max(0, toPaise(b.rate));
  const basePaise = Math.max(0, toPaise(b.base_price));
  const fixedPaise = Math.max(0, toPaise(b.fixed_price));

  let farePaise: number;
  if (b.final_approved_fare != null && Number.isFinite(b.final_approved_fare)) {
    farePaise = Math.max(0, toPaise(b.final_approved_fare));
  } else {
    switch (b.fare_type) {
      case 'per_km': {
        const billableKm = Math.max(km, Math.max(0, cleanKm(b.min_km)));
        farePaise = Math.round(billableKm * ratePaise);
        break;
      }
      case 'base_km': {
        const freeKm = Math.max(0, cleanKm(b.free_km ?? 0));
        const extraKm = Math.max(0, km - freeKm);
        farePaise = basePaise + Math.round(extraKm * ratePaise);
        break;
      }
      case 'fixed':
        farePaise = fixedPaise;
        break;
    }
  }

  const extrasPaise =
    Math.max(0, toPaise(b.driver_charge)) +
    Math.max(0, toPaise(b.toll)) +
    Math.max(0, toPaise(b.parking)) +
    Math.max(0, toPaise(b.night_halt)) +
    Math.max(0, toPaise(b.waiting_charges ?? 0)) +
    Math.max(0, toPaise(b.extra_km_charges ?? 0)) +
    Math.max(0, toPaise(b.other_charge ?? 0));

  const discountPaise = resolveDiscountPaise({
    grossPaise: farePaise + extrasPaise,
    discount: b.discount,
    discountType: b.discount_type,
    discountValue: b.discount_value,
  });
  const subtotalPaise = Math.max(0, farePaise + extrasPaise - discountPaise);

  const gstRate = b.gst_enabled
    ? Math.min(100, Math.max(0, Number.isFinite(b.gst_rate) ? Number(b.gst_rate) : 0))
    : 0;
  const gstPaise = b.gst_enabled ? Math.round((subtotalPaise * gstRate) / 100) : 0;
  const totalPaise = subtotalPaise + gstPaise;

  return {
    km,
    fare: fromPaise(farePaise),
    extras: fromPaise(extrasPaise),
    discount: fromPaise(discountPaise),
    subtotal: fromPaise(subtotalPaise),
    gst: fromPaise(gstPaise),
    total: fromPaise(totalPaise),
  };
}

export interface TripFareComponentBreakdown {
  baseComponent: number;
  distanceComponent: number;
  chargeableKm: number;
  billableKm: number;
  extraKmBeyondFree: number;
}

/**
 * Bifurcates core trip fare into its base/fixed component and distance component
 * using integer-paise arithmetic matching `calculateFare`.
 */
export function calculateTripFareComponentBreakdown(
  b: FareInput,
): TripFareComponentBreakdown {
  const km = tripKm(b);
  if (b.final_approved_fare != null && Number.isFinite(b.final_approved_fare)) {
    return {
      baseComponent: fromPaise(Math.max(0, toPaise(b.final_approved_fare))),
      distanceComponent: 0,
      chargeableKm: km,
      billableKm: km,
      extraKmBeyondFree: 0,
    };
  }

  const ratePaise = Math.max(0, toPaise(b.rate));
  if (b.fare_type === 'base_km') {
    const basePaise = Math.max(0, toPaise(b.base_price));
    const freeKm = Math.max(0, cleanKm(b.free_km ?? 0));
    const extraKm = Math.max(0, cleanKm(km - freeKm));
    const distancePaise = Math.round(extraKm * ratePaise);
    return {
      baseComponent: fromPaise(basePaise),
      distanceComponent: fromPaise(distancePaise),
      chargeableKm: km,
      billableKm: extraKm,
      extraKmBeyondFree: extraKm,
    };
  }

  if (b.fare_type === 'per_km') {
    const billableKm = Math.max(km, Math.max(0, cleanKm(b.min_km)));
    const distancePaise = Math.round(billableKm * ratePaise);
    return {
      baseComponent: 0,
      distanceComponent: fromPaise(distancePaise),
      chargeableKm: km,
      billableKm,
      extraKmBeyondFree: billableKm,
    };
  }

  const fixedPaise = Math.max(0, toPaise(b.fixed_price));
  return {
    baseComponent: fromPaise(fixedPaise),
    distanceComponent: 0,
    chargeableKm: km,
    billableKm: km,
    extraKmBeyondFree: 0,
  };
}

/** Splits total GST into CGST/SGST (exact paise sum) or full IGST. */
export function splitGst(
  gst: number,
  gstType: GstType = 'cgst_sgst',
): {
  cgst: number;
  sgst: number;
  igst: number;
} {
  const gstPaise = Math.max(0, toPaise(gst));
  if (gstType === 'igst') {
    return { cgst: 0, sgst: 0, igst: fromPaise(gstPaise) };
  }
  const cgstPaise = Math.round(gstPaise / 2);
  const sgstPaise = gstPaise - cgstPaise;
  return {
    cgst: fromPaise(cgstPaise),
    sgst: fromPaise(sgstPaise),
    igst: 0,
  };
}

/** Filters out voided/reversed original transactions while preserving completed & refund entries. */
function isActiveTransaction(p: FarePayment): boolean {
  return p.transaction_status !== 'pending_sync' && p.transaction_status !== 'reversed' && p.transaction_status !== 'failed';
}

/** Total money already received from customer (net of refunds & excluding reversed rows). */
export function receivedTotal(payments: FarePayment[]): number {
  const paise = payments.reduce((sum, p) => {
    if (!isActiveTransaction(p) || p.category === 'reversal') return sum;
    return sum + toPaise(p.amount);
  }, 0);
  return fromPaise(paise);
}

/** Sum of payments marked with adjusts_bill = true (default true when omitted). */
export function adjustedPaidTotal(payments: FarePayment[]): number {
  const paise = payments.reduce((sum, p) => {
    if (!isActiveTransaction(p) || p.category === 'reversal') return sum;
    if (p.allocation === 'booking_fee' || p.adjusts_bill === false) return sum;
    return sum + toPaise(p.amount);
  }, 0);
  return fromPaise(paise);
}

/**
 * Positive = customer se lena baaki, negative = customer ko lautana.
 * Cancelled booking me pending hamesha 0 hota hai (adjusts_bill=true legacy behavior preserved).
 */
export function balanceDue(
  total: number,
  payments: FarePayment[],
  status?: string,
): number {
  if (status === 'cancelled') return 0;
  const totalPaise = toPaise(total);
  const adjustedPaise = toPaise(adjustedPaidTotal(payments));
  return fromPaise(totalPaise - adjustedPaise);
}

export interface BookingFinancialSummary {
  km: number;
  estimatedFare: number;
  finalApprovedFare: number;
  additionalCharges: number;
  discount: number;
  subtotal: number;
  gst: number;
  cgst: number;
  sgst: number;
  igst: number;
  journeyTotal: number;
  separateBookingFee: number;
  grandTotalPayable: number;
  adjustableFarePayments: number;
  bookingFeePayments: number;
  legacyNonAdjustedPayments: number;
  grossPositiveReceived: number;
  refundsTotal: number;
  netPaymentsReceived: number;
  outstandingFare: number;
  outstandingBookingFee: number;
  totalOutstanding: number;
  excessPayment: number;
  refundDue: number;
  paymentStatus: DetailedPaymentStatus;
}

/**
 * Centralized financial engine (integer paise math) handling:
 * - Fare + Additional charges - Fixed/% Discount + GST
 * - Separate Non-Adjustable Booking Fee vs Adjustable Advance & Fare Payments
 * - Refunds, Reversals, Overpayments, and Cancellations with Retention
 */
export function calculateBookingFinance(params: {
  fareInput: FareInput;
  gstType?: GstType;
  bookingStatus?: 'draft' | 'confirmed' | 'cancelled' | string;
  journeyStatus?: 'not_started' | 'in_progress' | 'completed' | 'cancelled' | string;
  payments: FarePayment[];
  retainedAdvance?: number;
  retainedBookingFee?: number;
  refundStatus?: 'none' | 'due' | 'partial' | 'refunded';
}): BookingFinancialSummary {
  const { fareInput } = params;
  const estimatedResult = calculateFare({
    ...fareInput,
    final_approved_fare: null,
  });
  const finalResult = calculateFare(fareInput);
  const gstParts = splitGst(finalResult.gst, params.gstType ?? 'cgst_sgst');

  const journeyTotalPaise = toPaise(finalResult.total);
  const bookingFeePaise = Math.max(0, toPaise(fareInput.booking_fee ?? 0));
  const isCancelled =
    params.bookingStatus === 'cancelled' || params.journeyStatus === 'cancelled';

  let farePaidPaise = 0;
  let bookingFeePaidPaise = 0;
  let legacyNonAdjustedPaise = 0;
  let grossPositivePaise = 0;
  let refundsPaise = 0;

  for (const p of params.payments) {
    if (!isActiveTransaction(p) || p.category === 'reversal') continue;
    const amtPaise = toPaise(p.amount);

    if (amtPaise < 0 || p.category === 'refund') {
      const absRefund = Math.abs(amtPaise);
      refundsPaise += absRefund;
      if (p.allocation === 'booking_fee') {
        bookingFeePaidPaise -= absRefund;
      } else {
        farePaidPaise -= absRefund;
      }
      continue;
    }

    grossPositivePaise += amtPaise;
    if (p.allocation === 'booking_fee' || p.category === 'booking_fee') {
      bookingFeePaidPaise += amtPaise;
    } else if (p.adjusts_bill === false) {
      if (bookingFeePaise > 0) {
        bookingFeePaidPaise += amtPaise;
      } else {
        legacyNonAdjustedPaise += amtPaise;
      }
    } else {
      farePaidPaise += amtPaise;
    }
  }

  const netPaymentsPaise = grossPositivePaise - refundsPaise;

  if (isCancelled) {
    const retFeePaise = Math.max(0, toPaise(params.retainedBookingFee ?? 0));
    const retAdvPaise = Math.max(0, toPaise(params.retainedAdvance ?? 0));
    const retainedTotalPaise =
      retFeePaise + retAdvPaise > 0 || params.refundStatus==='due' || params.refundStatus==='partial' ? retFeePaise + retAdvPaise : Math.max(0, netPaymentsPaise);
    const excessAfterRetention = Math.max(0, netPaymentsPaise - retainedTotalPaise);

    let paymentStatus: DetailedPaymentStatus = 'unpaid';
    if (refundsPaise > 0 && excessAfterRetention === 0) {
      paymentStatus = 'refunded';
    } else if (excessAfterRetention > 0 || params.refundStatus === 'due') {
      paymentStatus = 'refund_due';
    } else if (netPaymentsPaise > 0) {
      paymentStatus = 'fully_paid';
    }

    return {
      km: finalResult.km,
      estimatedFare: estimatedResult.fare,
      finalApprovedFare: finalResult.fare,
      additionalCharges: finalResult.extras,
      discount: finalResult.discount,
      subtotal: finalResult.subtotal,
      gst: finalResult.gst,
      cgst: gstParts.cgst,
      sgst: gstParts.sgst,
      igst: gstParts.igst,
      journeyTotal: fromPaise(journeyTotalPaise),
      separateBookingFee: fromPaise(bookingFeePaise),
      grandTotalPayable: fromPaise(retainedTotalPaise),
      adjustableFarePayments: fromPaise(Math.max(0, farePaidPaise)),
      bookingFeePayments: fromPaise(Math.max(0, bookingFeePaidPaise)),
      legacyNonAdjustedPayments: fromPaise(legacyNonAdjustedPaise),
      grossPositiveReceived: fromPaise(grossPositivePaise),
      refundsTotal: fromPaise(refundsPaise),
      netPaymentsReceived: fromPaise(netPaymentsPaise),
      outstandingFare: 0,
      outstandingBookingFee: 0,
      totalOutstanding: 0,
      excessPayment: fromPaise(excessAfterRetention),
      refundDue: fromPaise(excessAfterRetention),
      paymentStatus,
    };
  }

  const grandTotalPaise = journeyTotalPaise + bookingFeePaise;
  const outstandingFarePaise = Math.max(0, journeyTotalPaise - farePaidPaise);
  const outstandingBookingFeePaise = Math.max(0, bookingFeePaise - bookingFeePaidPaise);

  // Total obligation reduces only by fare payments + booking fee payments (never legacy non-adjusted if bookingFeePaise===0)
  const appliedTowardObligationPaise = farePaidPaise + bookingFeePaidPaise;
  const rawBalancePaise = grandTotalPaise - appliedTowardObligationPaise;
  const totalOutstandingPaise = Math.max(0, rawBalancePaise);
  const excessPaise = Math.max(0, -rawBalancePaise);

  let paymentStatus: DetailedPaymentStatus = 'unpaid';
  if (excessPaise > 0) {
    paymentStatus = params.refundStatus === 'due' ? 'refund_due' : 'overpaid';
  } else if (grandTotalPaise === 0) {
    paymentStatus =
      params.journeyStatus === 'completed' || appliedTowardObligationPaise > 0
        ? 'fully_paid'
        : 'unpaid';
  } else if (totalOutstandingPaise === 0) {
    paymentStatus = 'fully_paid';
  } else if (appliedTowardObligationPaise > 0 || legacyNonAdjustedPaise > 0) {
    paymentStatus =
      appliedTowardObligationPaise > 0 ? 'partially_paid' : 'unpaid';
  }

  return {
    km: finalResult.km,
    estimatedFare: estimatedResult.fare,
    finalApprovedFare: finalResult.fare,
    additionalCharges: finalResult.extras,
    discount: finalResult.discount,
    subtotal: finalResult.subtotal,
    gst: finalResult.gst,
    cgst: gstParts.cgst,
    sgst: gstParts.sgst,
    igst: gstParts.igst,
    journeyTotal: fromPaise(journeyTotalPaise),
    separateBookingFee: fromPaise(bookingFeePaise),
    grandTotalPayable: fromPaise(grandTotalPaise),
    adjustableFarePayments: fromPaise(farePaidPaise),
    bookingFeePayments: fromPaise(bookingFeePaidPaise),
    legacyNonAdjustedPayments: fromPaise(legacyNonAdjustedPaise),
    grossPositiveReceived: fromPaise(grossPositivePaise),
    refundsTotal: fromPaise(refundsPaise),
    netPaymentsReceived: fromPaise(netPaymentsPaise),
    outstandingFare: fromPaise(outstandingFarePaise),
    outstandingBookingFee: fromPaise(outstandingBookingFeePaise),
    totalOutstanding: fromPaise(totalOutstandingPaise),
    excessPayment: fromPaise(excessPaise),
    refundDue: fromPaise(excessPaise),
    paymentStatus,
  };
}

/**
 * Journey Profit = Earned Journey Revenue + Earned Booking Fee Revenue - Journey Expenses - Adjustments.
 * Never counts GST collected for government as business profit.
 */
export function calculateJourneyProfit(params: {
  earnedJourneyRevenue: number; // ex-GST earned revenue
  earnedBookingFeeRevenue: number;
  journeyExpenses: number;
  revenueAdjustments?: number;
}): number {
  const profitPaise =
    toPaise(params.earnedJourneyRevenue) +
    toPaise(params.earnedBookingFeeRevenue) -
    toPaise(params.journeyExpenses) -
    toPaise(params.revenueAdjustments ?? 0);
  return fromPaise(profitPaise);
}

export interface SettlementSummary {
  total: number;
  deductedAdvance: number;
  nonDeductedAdvance: number;
  amountPayableAfterAdvance: number;
  receivedNow: number;
  totalReceived: number;
  balancePending: number;
  paymentStatus: PaymentBillStatus;
}

/** Full settlement breakdown using integer paise arithmetic. */
export function calculateSettlementSummary(params: {
  total: number;
  bookingFee?: number;
  existingPayments: FarePayment[];
  newPayments: Pick<FarePayment, 'amount' | 'allocation'>[];
  status?: string;
}): SettlementSummary {
  const bookingFeePaise = Math.max(0, toPaise(params.bookingFee ?? 0));
  const totalPaise = Math.max(0, toPaise(params.total)) + bookingFeePaise;
  let deductedAdvPaise = 0;
  let nonDeductedAdvPaise = 0;

  for (const p of params.existingPayments) {
    if (!isActiveTransaction(p) || p.category === 'reversal') continue;
    const amtP = toPaise(p.amount);
    if (p.allocation === 'booking_fee') {
      if (bookingFeePaise > 0) {
        deductedAdvPaise += amtP;
      } else {
        nonDeductedAdvPaise += amtP;
      }
    } else if (p.adjusts_bill === false) {
      if (bookingFeePaise > 0) {
        deductedAdvPaise += amtP;
      } else {
        nonDeductedAdvPaise += amtP;
      }
    } else {
      deductedAdvPaise += amtP;
    }
  }

  const receivedNowPaise = params.newPayments.reduce(
    (sum, p) => sum + Math.max(0, toPaise(p.amount)),
    0,
  );

  const totalReceivedPaise =
    deductedAdvPaise + nonDeductedAdvPaise + receivedNowPaise;

  if (params.status === 'cancelled') {
    return {
      total: fromPaise(totalPaise),
      deductedAdvance: fromPaise(deductedAdvPaise),
      nonDeductedAdvance: fromPaise(nonDeductedAdvPaise),
      amountPayableAfterAdvance: 0,
      receivedNow: fromPaise(receivedNowPaise),
      totalReceived: fromPaise(totalReceivedPaise),
      balancePending: 0,
      paymentStatus: 'cancelled',
    };
  }

  const payableAfterAdvancePaise = totalPaise - deductedAdvPaise;
  const balancePendingPaise = payableAfterAdvancePaise - receivedNowPaise;

  let paymentStatus: PaymentBillStatus = 'pending';
  if (balancePendingPaise <= 0) {
    paymentStatus = 'paid';
  } else if (deductedAdvPaise + receivedNowPaise > 0) {
    paymentStatus = 'partly_paid';
  }

  return {
    total: fromPaise(totalPaise),
    deductedAdvance: fromPaise(deductedAdvPaise),
    nonDeductedAdvance: fromPaise(nonDeductedAdvPaise),
    amountPayableAfterAdvance: fromPaise(payableAfterAdvancePaise),
    receivedNow: fromPaise(receivedNowPaise),
    totalReceived: fromPaise(totalReceivedPaise),
    balancePending: fromPaise(balancePendingPaise),
    paymentStatus,
  };
}

/**
 * True when full billable payment is settled for an active/completed booking.
 */
export function isBookingFullyPaid(params: {
  status?: string;
  total: number;
  bookingFee?: number;
  payments: FarePayment[];
}): boolean {
  if (params.status === 'cancelled' || params.status === 'enquiry') {
    return false;
  }
  const finance = calculateBookingFinance({
    fareInput: {
      fare_type: 'fixed',
      rate: 0,
      min_km: 0,
      base_price: 0,
      free_km: 0,
      fixed_price: params.total,
      estimated_km: 0,
      start_odo: null,
      end_odo: null,
      driver_charge: 0,
      toll: 0,
      parking: 0,
      night_halt: 0,
      discount: 0,
      booking_fee: params.bookingFee ?? 0,
    },
    bookingStatus: params.status === 'enquiry' ? 'draft' : 'confirmed',
    journeyStatus: params.status === 'completed' ? 'completed' : 'not_started',
    payments: params.payments,
  });
  return (
    finance.paymentStatus === 'fully_paid' || finance.paymentStatus === 'overpaid'
  );
}

/** Derives user-friendly operational status while preserving independent status models. */
export function deriveOperationalStatus(params: {
  bookingStatus: 'draft' | 'confirmed' | 'cancelled';
  journeyStatus: 'not_started' | 'in_progress' | 'completed' | 'cancelled';
  paymentStatus: DetailedPaymentStatus;
  startYmd: string;
  endAtIso: string;
  todayYmd: string;
  nowMs?: number;
}): OperationalBookingLabel {
  if (params.bookingStatus === 'cancelled' || params.journeyStatus === 'cancelled') {
    return 'cancelled';
  }
  if (params.bookingStatus === 'draft') {
    return 'draft';
  }
  if (params.journeyStatus === 'in_progress') {
    return 'in_progress';
  }
  if (params.journeyStatus === 'completed') {
    if (params.paymentStatus === 'overpaid' || params.paymentStatus === 'refund_due') {
      return 'overpaid';
    }
    if (params.paymentStatus === 'unpaid' || params.paymentStatus === 'partially_paid') {
      return 'payment_pending';
    }
    return 'completed';
  }
  const nowMs = params.nowMs ?? Date.now();
  const endMs = Date.parse(params.endAtIso);
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return 'overdue_completion';
  }
  if (params.startYmd === params.todayYmd) {
    return 'today_journey';
  }
  return 'upcoming';
}

/** Bill snapshots already include their fee. The settlement engine expects trip-only total. */
export function separateInvoiceTotal(total:number,fee:number){
  return fromPaise(Math.max(0,toPaise(total)-toPaise(fee)))
}

// Prices are shown locally and checked again at the point of reservation.
export function webFare(base:number,rate:number,distance:number,round:boolean){
 const km=cleanKm(distance*(round?2:1))
 const variable=fromPaise(Math.round(Math.round(km*10)*toPaise(rate)/10))
 const paise=toPaise(base)+toPaise(variable)
 const deposit=Math.round(paise/20)
 return {km,base,rate,total:fromPaise(paise),advance:fromPaise(deposit),due:fromPaise(paise-deposit)}
}
