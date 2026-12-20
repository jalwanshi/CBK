import {
  addDaysYmd,
  bookingsForIstDay,
  diffDaysYmd,
  istDayBounds,
} from './calendarUtils';
import { allocateVehiclePaise,rangesOverlap } from './bookingAvailability';
import {
  bookingBalance,
  bookingReceived,
  bookingTotal,
  customerPendingBalance,
} from './customerBalance';
import { fromPaise, toPaise } from './fare';
import { toISTDateInput } from './format';
import type { BillRecord, BookingWithRelations, Vehicle } from '../types/database';

export type OverviewPeriod = 'this_month' | 'last_30_days' | 'all_time';

export interface BusinessOverviewStats {
  totalEarnings: number;
  totalBookings: number;
  tripsCompleted: number;
}

export type DocType = 'insurance' | 'puc' | 'permit';

export interface ExpiryWarning {
  vehicleId: string;
  vehicleName: string;
  regNumber: string;
  vehicleColor: string;
  docType: DocType;
  expiryDate: string; // YYYY-MM-DD
  daysRemaining: number; // < 0 expired, 0 today, 1..30 upcoming
}

export interface PendingBookingEntry {
  booking: BookingWithRelations;
  total: number;
  received: number;
  balance: number;
}

export interface MonthlyIncomePoint {
  monthYm: string;
  label: string;
  income: number;
}

export interface VehicleIncomePoint {
  vehicleId: string;
  name: string;
  color: string;
  income: number;
}

export interface HomeSummary {
  totalBilled: number;
  totalReceived: number;
  totalPendingBalance: number;
  ongoingTrips: BookingWithRelations[];
  todayTrips: BookingWithRelations[];
  next7DaysTrips: BookingWithRelations[];
  latestBookings: BookingWithRelations[];
  pendingPaymentEntries: PendingBookingEntry[];
  monthlyIncomeSeries: MonthlyIncomePoint[];
  incomePerCarSeries: VehicleIncomePoint[];
  expiryWarnings: ExpiryWarning[];
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function buildLastMonthsKeys(todayYmd: string, count = 6): string[] {
  const [y, m] = todayYmd.slice(0, 7).split('-').map(Number);
  const list: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    list.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`,
    );
  }
  return list;
}

function formatMonthShortLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Number(mStr) - 1;
  return `${MONTH_SHORT[mIdx] ?? mStr} ${yStr.slice(2)}`;
}

export function buildHomeSummary(
  bookings: BookingWithRelations[],
  vehicles: Vehicle[],
  todayYmd: string,
  bills: Pick<BillRecord, 'status' | 'total_amount'>[] = [],
): HomeSummary {
  const activeBookings = bookings.filter((b) => b.status !== 'cancelled');

  const ongoingTrips = activeBookings
    .filter((b) => b.status === 'ongoing')
    .sort((a, b) => a.start_at.localeCompare(b.start_at));

  const todayTrips = bookingsForIstDay(activeBookings, todayYmd).sort((a, b) =>
    a.start_at.localeCompare(b.start_at),
  );
  const todayIds = new Set(todayTrips.map((b) => b.id));

  const tomorrowYmd = addDaysYmd(todayYmd, 1);
  const windowEndYmd = addDaysYmd(todayYmd, 8);
  const windowStartIso = istDayBounds(tomorrowYmd).startIso;
  const windowEndIso = istDayBounds(windowEndYmd).startIso;

  const next7DaysTrips = activeBookings
    .filter(
      (b) =>
        !todayIds.has(b.id) &&
        rangesOverlap(b.start_at, b.end_at, windowStartIso, windowEndIso),
    )
    .sort((a, b) => a.start_at.localeCompare(b.start_at));

  const latestBookings = [...bookings]
    .sort((a, b) => {
      const aKey = a.created_at ?? a.start_at;
      const bKey = b.created_at ?? b.start_at;
      return bKey.localeCompare(aKey);
    })
    .slice(0, 5);

  const totalPendingBalance = customerPendingBalance(bookings);

  let totalBilledPaise = 0;
  for (const bill of bills) {
    if (bill.status === 'replaced' || bill.status === 'cancelled') continue;
    totalBilledPaise += toPaise(Number(bill.total_amount ?? 0));
  }

  let totalReceivedPaise = 0;
  const monthPaise = new Map<string, number>();
  const carPaise = new Map<string, number>();
  const pendingPaymentEntries: PendingBookingEntry[] = [];

  for (const b of bookings) {
    const rec = bookingReceived(b);
    totalReceivedPaise += toPaise(rec);

    for (const p of b.payments ?? []) {
      if(p.category==='reversal'||p.transaction_status&&p.transaction_status!=='completed')continue
      const amtP = toPaise(Number(p.amount ?? 0));
      const ym = p.paid_on?.slice(0, 7);
      if (ym) {
        monthPaise.set(ym, (monthPaise.get(ym) ?? 0) + amtP);
      }
      if (b.vehicle_id) {
        for(const {id,paise} of allocateVehiclePaise(b,amtP))carPaise.set(id,(carPaise.get(id)??0)+paise);
      }
    }

    if (b.status !== 'cancelled' && b.status !== 'enquiry') {
      const bal = bookingBalance(b);
      if (bal > 0) {
        pendingPaymentEntries.push({
          booking: b,
          total: bookingTotal(b),
          received: rec,
          balance: bal,
        });
      }
    }
  }

  pendingPaymentEntries.sort((a, b) => b.balance - a.balance);

  const monthKeys = buildLastMonthsKeys(todayYmd, 6);
  const monthlyIncomeSeries: MonthlyIncomePoint[] = monthKeys.map((ym) => ({
    monthYm: ym,
    label: formatMonthShortLabel(ym),
    income: fromPaise(monthPaise.get(ym) ?? 0),
  }));

  const incomePerCarSeries: VehicleIncomePoint[] = vehicles
    .filter((v) => v.active || (carPaise.get(v.id) ?? 0) > 0)
    .map((v) => ({
      vehicleId: v.id,
      name: v.name,
      color: v.color,
      income: fromPaise(carPaise.get(v.id) ?? 0),
    }))
    .sort((a, b) => b.income - a.income);

  const expiryWarnings: ExpiryWarning[] = [];
  const docFields: Array<{
    type: DocType;
    field: 'insurance_expiry' | 'puc_expiry' | 'permit_expiry';
  }> = [
    { type: 'insurance', field: 'insurance_expiry' },
    { type: 'puc', field: 'puc_expiry' },
    { type: 'permit', field: 'permit_expiry' },
  ];

  for (const v of vehicles) {
    if (!v.active) continue;
    for (const { type, field } of docFields) {
      const expiry = v[field];
      if (!expiry) continue;
      const daysRemaining = diffDaysYmd(expiry, todayYmd);
      if (daysRemaining <= 30) {
        expiryWarnings.push({
          vehicleId: v.id,
          vehicleName: v.name,
          regNumber: v.reg_number,
          vehicleColor: v.color,
          docType: type,
          expiryDate: expiry,
          daysRemaining,
        });
      }
    }
  }

  expiryWarnings.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    totalBilled: fromPaise(totalBilledPaise),
    totalReceived: fromPaise(totalReceivedPaise),
    totalPendingBalance,
    ongoingTrips,
    todayTrips,
    next7DaysTrips,
    latestBookings,
    pendingPaymentEntries,
    monthlyIncomeSeries,
    incomePerCarSeries,
    expiryWarnings,
  };
}

/**
 * Computes Business Overview KPI metrics for the selected timeframe on HomePage.
 */
export function computeBusinessOverviewStats(
  bookings: BookingWithRelations[],
  period: OverviewPeriod,
  todayYmd: string,
): BusinessOverviewStats {
  let startYmd: string | null = null;
  let endYmd: string | null = null;

  if (period === 'this_month') {
    const ym = todayYmd.slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startYmd = `${ym}-01`;
    endYmd = `${ym}-${String(lastDay).padStart(2, '0')}`;
  } else if (period === 'last_30_days') {
    startYmd = addDaysYmd(todayYmd, -29);
    endYmd = todayYmd;
  }

  const rangeStartIso = startYmd ? istDayBounds(startYmd).startIso : null;
  const rangeEndIso = endYmd ? istDayBounds(endYmd).endIso : null;

  let earningsPaise = 0;
  let totalBookings = 0;
  let tripsCompleted = 0;

  for (const b of bookings) {
    for (const p of b.payments ?? []) {
      if(p.category==='reversal'||p.transaction_status&&p.transaction_status!=='completed')continue
      const amtP = toPaise(Number(p.amount ?? 0));
      if (!startYmd || !endYmd) {
        earningsPaise += amtP;
      } else if (p.paid_on && p.paid_on >= startYmd && p.paid_on <= endYmd) {
        earningsPaise += amtP;
      }
    }

    if (b.status === 'cancelled') continue;

    const createdYmd = b.created_at ? toISTDateInput(b.created_at) : null;
    const completedYmd = b.completed_at ? toISTDateInput(b.completed_at) : null;

    const inPeriod =
      !startYmd ||
      !endYmd ||
      !rangeStartIso ||
      !rangeEndIso ||
      rangesOverlap(b.start_at, b.end_at, rangeStartIso, rangeEndIso) ||
      Boolean(createdYmd && createdYmd >= startYmd && createdYmd <= endYmd);

    if (inPeriod) {
      totalBookings += 1;
    }

    if (b.status === 'completed') {
      const completedInPeriod =
        !startYmd ||
        !endYmd ||
        !rangeStartIso ||
        !rangeEndIso ||
        (completedYmd
          ? completedYmd >= startYmd && completedYmd <= endYmd
          : rangesOverlap(b.start_at, b.end_at, rangeStartIso, rangeEndIso));
      if (completedInPeriod) {
        tripsCompleted += 1;
      }
    }
  }

  return {
    totalEarnings: fromPaise(earningsPaise),
    totalBookings,
    tripsCompleted,
  };
}
