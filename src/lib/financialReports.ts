import { allocateVehiclePaise, assignedIds, rangesOverlap } from './bookingAvailability';
import { addDaysYmd, getWeekDatesYmd, istDayBounds } from './calendarUtils';
import {
  bookingFinance,
  buildFareInputFromBooking,
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
} from './customerBalance';
import { calculateFare, calculateJourneyProfit, fromPaise, toPaise } from './fare';
import { toISTDateInput } from './format';
import type { BookingWithRelations, Expense, Vehicle } from '../types/database';

export type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface DashboardMetrics {
  todaysBookingsCount: number;
  upcomingJourneysCount: number;
  activeJourneysCount: number;
  completedJourneysCount: number;
  availableVehiclesCount: number;
  totalBookedFare: number;
  earnedRevenue: number;
  bookingFeeRevenue: number;
  adjustableAdvancesReceived: number;
  cashReceived: number;
  outstandingReceivables: number;
  journeyExpenses: number;
  refunds: number;
  netProfit: number;
}

export interface VehicleFinancialRow {
  vehicle: Vehicle;
  tripCount: number;
  earnedRevenue: number;
  bookingFeeRevenue: number;
  cashReceived: number;
  bookedFare: number;
  expense: number;
  profit: number;
  outstanding: number;
}

export interface FinancialReportSummary {
  fromYmd: string;
  toYmd: string;
  totalBookedFare: number;
  earnedRevenue: number;
  bookingFeeRevenue: number;
  adjustableAdvances: number;
  cashReceived: number;
  gstCollected: number;
  refunds: number;
  outstandingReceivables: number;
  journeyExpenses: number;
  netProfit: number;
  rows: VehicleFinancialRow[];
}

export function resolveReportDateRange(params: {
  period: ReportPeriodType;
  todayYmd: string;
  anchorMonthYm?: string;
  customFromYmd?: string;
  customToYmd?: string;
}): { fromYmd: string; toYmd: string } {
  const { period, todayYmd, anchorMonthYm, customFromYmd, customToYmd } = params;
  if (period === 'daily') {
    return { fromYmd: todayYmd, toYmd: todayYmd };
  }
  if (period === 'weekly') {
    const week = getWeekDatesYmd(todayYmd);
    return { fromYmd: week[0], toYmd: week[6] };
  }
  if (period === 'yearly') {
    const year = (anchorMonthYm ?? todayYmd).slice(0, 4);
    return { fromYmd: `${year}-01-01`, toYmd: `${year}-12-31` };
  }
  if (period === 'custom') {
    const from = customFromYmd || todayYmd;
    const to = customToYmd || from;
    return from <= to ? { fromYmd: from, toYmd: to } : { fromYmd: to, toYmd: from };
  }
  // Monthly default
  const ym = anchorMonthYm || todayYmd.slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    fromYmd: `${ym}-01`,
    toYmd: `${ym}-${String(lastDay).padStart(2, '0')}`,
  };
}

function resolveEarnedDateYmd(b: BookingWithRelations): string {
  const raw = b.actual_return_at || b.completed_at || b.end_at || b.start_at;
  return raw ? toISTDateInput(raw) : '';
}

function resolveBookingDateYmd(b: BookingWithRelations): string {
  if (b.booking_date) return b.booking_date.slice(0, 10);
  if (b.created_at) return toISTDateInput(b.created_at);
  return toISTDateInput(b.start_at);
}

/**
 * Computes separated operational & financial dashboard KPIs.
 * Unearned advances & GST are never counted as earned revenue or profit.
 */
export function computeDashboardMetrics(params: {
  bookings: BookingWithRelations[];
  vehicles: Vehicle[];
  expenses: Expense[];
  todayYmd: string;
}): DashboardMetrics {
  const { bookings, vehicles, expenses, todayYmd } = params;
  const activeVehicles = vehicles.filter((v) => v.active);
  const todayBounds = istDayBounds(todayYmd);

  let todaysBookingsCount = 0;
  let upcomingJourneysCount = 0;
  let activeJourneysCount = 0;
  let completedJourneysCount = 0;

  let bookedFareP = 0;
  let earnedRevenueP = 0;
  let bookingFeeRevenueP = 0;
  let adjustableAdvancesP = 0;
  let cashReceivedP = 0;
  let outstandingP = 0;
  let refundsP = 0;

  const busyVehicleIdsToday = new Set<string>();

  for (const b of bookings) {
    const bStatus = resolveIndependentBookingStatus(b);
    const jStatus = resolveIndependentJourneyStatus(b);
    const fin = bookingFinance(b);
    const fareRes = calculateFare(buildFareInputFromBooking(b));

    if (bStatus !== 'draft' && bStatus !== 'cancelled') {
      if (resolveBookingDateYmd(b) === todayYmd) {
        todaysBookingsCount += 1;
      }
      if (jStatus === 'not_started') {
        upcomingJourneysCount += 1;
      } else if (jStatus === 'in_progress') {
        activeJourneysCount += 1;
      } else if (jStatus === 'completed') {
        completedJourneysCount += 1;
      }

      if (rangesOverlap(b.start_at, b.end_at, todayBounds.startIso, todayBounds.endIso)) {
        assignedIds(b).forEach((id) => busyVehicleIdsToday.add(id));
      }

      bookedFareP += toPaise(fin.grandTotalPayable);
      if (jStatus === 'completed') outstandingP += toPaise(fin.totalOutstanding);
      bookingFeeRevenueP += toPaise(fin.bookingFeePayments);

      if (jStatus === 'completed') {
        // Excludes GST collected on behalf of government
        earnedRevenueP += toPaise(fareRes.subtotal);
      } else {
        adjustableAdvancesP += toPaise(fin.adjustableFarePayments);
      }
    } else if (bStatus === 'cancelled') {
      // Retained fees count as booking fee revenue; refunds tracked separately
      bookingFeeRevenueP += toPaise(Number(b.retained_booking_fee ?? 0));
      earnedRevenueP += toPaise(Number(b.retained_advance ?? 0));
    }

    cashReceivedP += toPaise(fin.netPaymentsReceived);
    refundsP += toPaise(fin.refundsTotal);
  }

  let expensesP = 0;
  for (const e of expenses) {
    expensesP += toPaise(Number(e.amount ?? 0));
  }

  const availableVehiclesCount = activeVehicles.filter(
    (v) => !busyVehicleIdsToday.has(v.id),
  ).length;

  const earnedRevenue = fromPaise(earnedRevenueP);
  const bookingFeeRevenue = fromPaise(bookingFeeRevenueP);
  const journeyExpenses = fromPaise(expensesP);

  return {
    todaysBookingsCount,
    upcomingJourneysCount,
    activeJourneysCount,
    completedJourneysCount,
    availableVehiclesCount,
    totalBookedFare: fromPaise(bookedFareP),
    earnedRevenue,
    bookingFeeRevenue,
    adjustableAdvancesReceived: fromPaise(adjustableAdvancesP),
    cashReceived: fromPaise(cashReceivedP),
    outstandingReceivables: fromPaise(outstandingP),
    journeyExpenses,
    refunds: fromPaise(refundsP),
    netProfit: calculateJourneyProfit({
      earnedJourneyRevenue: earnedRevenue,
      earnedBookingFeeRevenue: bookingFeeRevenue,
      journeyExpenses,
    }),
  };
}

/**
 * Generates an accurate period report between [fromYmd, toYmd] IST:
 * - Cash received uses payment transaction dates (`paid_on`)
 * - Earned revenue uses journey completion/return date (excluding GST & unearned advances)
 * - Expenses use `spent_on`
 */
export function buildFinancialReport(params: {
  vehicles: Vehicle[];
  bookings: BookingWithRelations[];
  expenses: Expense[];
  fromYmd: string;
  toYmd: string;
}): FinancialReportSummary {
  const { vehicles, bookings, expenses, fromYmd, toYmd } = params;
  const rangeStartIso = `${fromYmd}T00:00:00+05:30`;
  const rangeEndIso = `${addDaysYmd(toYmd, 1)}T00:00:00+05:30`;

  const rowMap = new Map<
    string,
    {
      vehicle: Vehicle;
      tripCount: number;
      earnedP: number;
      feeP: number;
      cashP: number;
      bookedP: number;
      expenseP: number;
      outstandingP: number;
    }
  >();

  for (const v of vehicles) {
    rowMap.set(v.id, {
      vehicle: v,
      tripCount: 0,
      earnedP: 0,
      feeP: 0,
      cashP: 0,
      bookedP: 0,
      expenseP: 0,
      outstandingP: 0,
    });
  }

  let totalBookedP = 0;
  let earnedRevenueP = 0;
  let bookingFeeRevenueP = 0;
  let adjustableAdvancesP = 0;
  let cashReceivedP = 0;
  let gstCollectedP = 0;
  let refundsP = 0;
  let outstandingP = 0;
  let expensesP = 0;

  for (const b of bookings) {
    const bStatus = resolveIndependentBookingStatus(b);
    if (bStatus === 'draft') continue;

    const jStatus = resolveIndependentJourneyStatus(b);
    const fin = bookingFinance(b);
    const fareRes = calculateFare(buildFareInputFromBooking(b));
    const assign = (
      field: 'feeP' | 'earnedP' | 'cashP' | 'bookedP' | 'outstandingP',
      amount: number,
    ) => {
      for (const { id, paise } of allocateVehiclePaise(b, amount)) {
        const row = rowMap.get(id);
        if (row) row[field] += paise;
      }
    };

    // 1. Transaction-date cash flow inside range
    for (const p of b.payments ?? []) {
      if (
        p.category === 'reversal' ||
        p.transaction_status === 'pending_sync' ||
        p.transaction_status === 'reversed' ||
        p.transaction_status === 'failed'
      ) {
        continue;
      }
      const paidOn = (p.paid_on ?? '').slice(0, 10);
      if (paidOn < fromYmd || paidOn > toYmd) continue;

      const amt = Number(p.amount ?? 0);
      const amtP = toPaise(amt);

      if (p.category === 'refund' || amt < 0) {
        const refAbsP = Math.abs(amtP);
        refundsP += refAbsP;
        if (p.allocation === 'booking_fee' && bStatus !== 'cancelled') {
          bookingFeeRevenueP -= refAbsP;
          assign('feeP', -refAbsP);
        }
        cashReceivedP -= refAbsP;
        assign('cashP', -refAbsP);
        continue;
      }

      cashReceivedP += amtP;
      assign('cashP', amtP);

      if (bStatus === 'cancelled') continue;
      if (p.allocation === 'booking_fee' || p.category === 'booking_fee') {
        bookingFeeRevenueP += amtP;
        assign('feeP', amtP);
      } else if (jStatus !== 'completed') {
        adjustableAdvancesP += amtP;
      }
    }

    // 2. Journey schedule overlap -> booked fare & outstanding in period
    if (
      bStatus !== 'cancelled' &&
      rangesOverlap(b.start_at, b.end_at, rangeStartIso, rangeEndIso)
    ) {
      totalBookedP += toPaise(fin.grandTotalPayable);
      if (jStatus === 'completed') outstandingP += toPaise(fin.totalOutstanding);
      assignedIds(b).forEach((id) => {
        const row = rowMap.get(id);
        if (row) row.tripCount++;
      });
      assign('bookedP', toPaise(fin.grandTotalPayable));
      if (jStatus === 'completed') assign('outstandingP', toPaise(fin.totalOutstanding));
    }

    // 3. Earned revenue recognition on journey completion date (excluding GST)
    if (bStatus !== 'cancelled' && jStatus === 'completed') {
      const earnedYmd = resolveEarnedDateYmd(b);
      if (earnedYmd >= fromYmd && earnedYmd <= toYmd) {
        const subP = toPaise(fareRes.subtotal);
        const gstP = toPaise(fareRes.gst);
        earnedRevenueP += subP;
        gstCollectedP += gstP;
        assign('earnedP', subP);
      }
    } else if (bStatus === 'cancelled') {
      const cancelYmd = b.cancelled_at ? toISTDateInput(b.cancelled_at) : resolveBookingDateYmd(b);
      if (cancelYmd >= fromYmd && cancelYmd <= toYmd) {
        const fee = toPaise(Number(b.retained_booking_fee ?? 0));
        bookingFeeRevenueP += fee;
        assign('feeP', fee);
        const retAdvP = toPaise(Number(b.retained_advance ?? 0));
        earnedRevenueP += retAdvP;
        assign('earnedP', retAdvP);
      }
    }
  }

  for (const e of expenses) {
    const spentOn = (e.spent_on ?? '').slice(0, 10);
    if (spentOn < fromYmd || spentOn > toYmd) continue;
    const expP = toPaise(Number(e.amount ?? 0));
    expensesP += expP;
    const vRow = rowMap.get(e.vehicle_id);
    if (vRow) vRow.expenseP += expP;
  }

  const earnedRevenue = fromPaise(earnedRevenueP);
  const bookingFeeRevenue = fromPaise(bookingFeeRevenueP);
  const journeyExpenses = fromPaise(expensesP);

  const rows: VehicleFinancialRow[] = Array.from(rowMap.values()).map((r) => ({
    vehicle: r.vehicle,
    tripCount: r.tripCount,
    earnedRevenue: fromPaise(r.earnedP),
    bookingFeeRevenue: fromPaise(r.feeP),
    cashReceived: fromPaise(r.cashP),
    bookedFare: fromPaise(r.bookedP),
    expense: fromPaise(r.expenseP),
    profit: calculateJourneyProfit({
      earnedJourneyRevenue: fromPaise(r.earnedP),
      earnedBookingFeeRevenue: fromPaise(r.feeP),
      journeyExpenses: fromPaise(r.expenseP),
    }),
    outstanding: fromPaise(r.outstandingP),
  }));

  return {
    fromYmd,
    toYmd,
    totalBookedFare: fromPaise(totalBookedP),
    earnedRevenue,
    bookingFeeRevenue,
    adjustableAdvances: fromPaise(adjustableAdvancesP),
    cashReceived: fromPaise(cashReceivedP),
    gstCollected: fromPaise(gstCollectedP),
    refunds: fromPaise(refundsP),
    outstandingReceivables: fromPaise(outstandingP),
    journeyExpenses,
    netProfit: calculateJourneyProfit({
      earnedJourneyRevenue: earnedRevenue,
      earnedBookingFeeRevenue: bookingFeeRevenue,
      journeyExpenses,
    }),
    rows,
  };
}
