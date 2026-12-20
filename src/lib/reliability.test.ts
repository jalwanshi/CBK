import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildFinancialReport } from './financialReports';
import { bookingFinance } from './customerBalance';
import {
  assignedIds,
  allocateVehiclePaise,
  partitionVehiclesByAvailability,
} from './bookingAvailability';
import { protect, unprotect } from './backup';
import { scheduleRangeIso } from './dateRangeIst';
import type { BookingWithRelations, Vehicle } from '../types/database';
const vehicles = [
  { id: 'a', active: true },
  { id: 'b', active: true },
] as Vehicle[];
const booking = {
  id: 'one',
  status: 'confirmed',
  vehicle_id: 'a',
  booking_vehicles: [{ vehicle_id: 'a' }, { vehicle_id: 'b' }],
  booking_status: 'confirmed',
  journey_status: 'not_started',
  fare_type: 'fixed',
  fixed_price: 3000,
  pickup: 'A',
  drop_place: 'B',
  start_at: '2027-02-12T09:00:00+05:30',
  end_at: '2027-02-12T16:00:00+05:30',
} as BookingWithRelations;
const report = (b: BookingWithRelations) =>
  buildFinancialReport({
    bookings: [b],
    vehicles,
    expenses: [],
    fromYmd: '2027-02-01',
    toYmd: '2027-02-28',
  });
describe('SafarBook v4', () => {
  it('blocks both cars but not an adjacent slot', () => {
    expect(assignedIds(booking)).toEqual(['a', 'b']);
    expect(
      partitionVehiclesByAvailability(vehicles, [booking], booking.start_at, booking.end_at)
        .freeVehicles,
    ).toHaveLength(0);
    expect(
      partitionVehiclesByAvailability(vehicles, [booking], booking.end_at, '2027-02-13T10:00:00Z')
        .freeVehicles,
    ).toHaveLength(2);
  });
  it('keeps every paisa after splitting odd and negative amounts', () => {
    for (const p of [35, -35, 10001])
      expect(allocateVehiclePaise(booking, p).reduce((s, x) => s + x.paise, 0)).toBe(p);
    expect(report(booking).rows.map((r) => r.bookedFare)).toEqual([1500, 1500]);
  });
  it('does not count a reversal as negative cash or a refund', () => {
    const b = {
      ...booking,
      payments: [
        { amount: 500, transaction_status: 'reversed', paid_on: '2027-02-12' },
        { amount: -500, category: 'reversal', paid_on: '2027-02-12' },
      ],
    } as BookingWithRelations;
    expect(bookingFinance(b).netPaymentsReceived).toBe(0);
    expect(report(b)).toMatchObject({ cashReceived: 0, refunds: 0 });
  });
  it('shows an unpaid cancellation refund even if nothing was retained', () => {
    const b = {
      ...booking,
      booking_status: 'cancelled',
      status: 'cancelled',
      refund_status: 'due',
      payments: [{ amount: 500, allocation: 'fare' }],
    } as BookingWithRelations;
    expect(bookingFinance(b)).toMatchObject({ refundDue: 500, totalOutstanding: 0 });
  });
  it('supports two precise trips on the same day in IST', () => {
    const slot = scheduleRangeIso({
      journeyDate: '2027-01-01',
      journeyTime: '12:30',
      returnDate: '2027-01-01',
      returnTime: '13:30',
    });
    expect(Date.parse(slot.endIso) - Date.parse(slot.startIso)).toBe(3600000);
  });
  it('authenticates encrypted backups', async () => {
    const data = { owner: 'example', tables: { bookings: [] } };
    const file = await protect(data, 'Owner pass test');
    expect(await unprotect(file, 'Owner pass test')).toEqual(data);
    await expect(unprotect(file, 'different pass')).rejects.toThrow();
  });
});
afterEach(() => vi.unstubAllGlobals());
