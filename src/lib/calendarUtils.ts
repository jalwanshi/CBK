import {
  partitionVehiclesByAvailability,
  rangesOverlap,
  type BookingSlot,
} from './bookingAvailability';
import type { Vehicle } from '../types/database';

export interface CalendarCell {
  ymd: string; // YYYY-MM-DD
  day: number;
  inCurrentMonth: boolean;
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const [ty, tm, td] = targetYmd.split('-').map(Number);
  const [by, bm, bd] = baseYmd.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

export function istDayBounds(ymd: string): { startIso: string; endIso: string } {
  return {
    startIso: `${ymd}T00:00:00+05:30`,
    endIso: `${addDaysYmd(ymd, 1)}T00:00:00+05:30`,
  };
}

export function getMonthGridCells(year: number, monthIndex0: number): CalendarCell[] {
  const firstDayUtc = new Date(Date.UTC(year, monthIndex0, 1));
  const startWeekday = firstDayUtc.getUTCDay(); // 0=Sun .. 6=Sat
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();

  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  const firstCellYmd = addDaysYmd(
    `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-01`,
    -startWeekday,
  );

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const ymd = addDaysYmd(firstCellYmd, i);
    const [cy, cm, cd] = ymd.split('-').map(Number);
    cells.push({
      ymd,
      day: cd,
      inCurrentMonth: cy === year && cm === monthIndex0 + 1,
    });
  }
  return cells;
}

export function bookingsForIstDay<T extends BookingSlot>(
  bookings: T[],
  ymd: string,
): T[] {
  const { startIso, endIso } = istDayBounds(ymd);
  return bookings.filter((b) => rangesOverlap(b.start_at, b.end_at, startIso, endIso));
}

export function calendarDaySummary<T extends BookingSlot>(
  vehicles: Vehicle[],
  bookings: T[],
  ymd: string,
): {
  dayBookings: T[];
  freeVehicles: Vehicle[];
  busyVehicles: ReturnType<typeof partitionVehiclesByAvailability>['busyVehicles'];
} {
  const { startIso, endIso } = istDayBounds(ymd);
  const dayBookings = bookingsForIstDay(bookings, ymd);
  const availability = partitionVehiclesByAvailability(
    vehicles,
    bookings,
    startIso,
    endIso,
  );
  return {
    dayBookings,
    freeVehicles: availability.freeVehicles,
    busyVehicles: availability.busyVehicles,
  };
}

export function monthIndicatorBookings<T extends BookingSlot>(
  bookings: T[],
  ymd: string,
): T[] {
  return bookingsForIstDay(bookings, ymd);
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD date string. */
export function weekdayIndexOfYmd(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Returns the 7 YYYY-MM-DD days (Sun..Sat) containing anchorYmd. */
export function getWeekDatesYmd(anchorYmd: string): string[] {
  const wd = weekdayIndexOfYmd(anchorYmd);
  const sunday = addDaysYmd(anchorYmd, -wd);
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(sunday, i));
}

/**
 * Summarizes active (non-cancelled) bookings and booked days within a given month.
 */
export function monthCalendarStats<T extends BookingSlot>(
  bookings: T[],
  year: number,
  monthIndex0: number,
): {
  activeBookings: T[];
  bookedDaysCount: number;
  totalDaysInMonth: number;
} {
  const totalDaysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const mm = String(monthIndex0 + 1).padStart(2, '0');
  const monthStartYmd = `${year}-${mm}-01`;
  const monthEndYmd = `${year}-${mm}-${String(totalDaysInMonth).padStart(2, '0')}`;
  const monthStartIso = `${monthStartYmd}T00:00:00+05:30`;
  const monthEndIso = `${addDaysYmd(monthEndYmd, 1)}T00:00:00+05:30`;

  const activeInMonth = bookings.filter(
    (b) => b.status !== 'cancelled' && rangesOverlap(b.start_at, b.end_at, monthStartIso, monthEndIso),
  );

  let bookedDaysCount = 0;
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const ymd = `${year}-${mm}-${String(day).padStart(2, '0')}`;
    const { startIso, endIso } = istDayBounds(ymd);
    if (activeInMonth.some((b) => rangesOverlap(b.start_at, b.end_at, startIso, endIso))) {
      bookedDaysCount += 1;
    }
  }

  return {
    activeBookings: activeInMonth,
    bookedDaysCount,
    totalDaysInMonth,
  };
}

