import { describe, expect, it } from 'vitest';
import {
  addDaysYmd,
  bookingsForIstDay,
  calendarDaySummary,
  getMonthGridCells,
  monthCalendarStats,
  weekdayIndexOfYmd,
} from './calendarUtils';
import type { BookingSlot } from './bookingAvailability';
import type { Vehicle } from '../types/database';

function makeVehicle(id: string, name: string): Vehicle {
  return {
    id,
    owner_id: 'owner-1',
    name,
    reg_number: `UP45-${id}`,
    seats: 7,
    color: '#2563eb',
    per_km_rate: 14,
    base_price: 0,
    insurance_expiry: null,
    puc_expiry: null,
    permit_expiry: null,
    active: true,
    created_at: '2026-04-01T00:00:00Z',
  };
}

describe('calendarUtils', () => {
  it('shows a 3-day wedding booking on every day in Asia/Kolkata', () => {
    const wedding: BookingSlot = {
      id: 'b-wed',
      vehicle_id: 'v-ertiga',
      start_at: '2026-04-03T16:00:00+05:30',
      end_at: '2026-04-05T22:00:00+05:30',
      status: 'confirmed',
      pickup: 'Bhiti',
      drop_place: 'Ayodhya',
      customer_name: 'Tiwari ji',
    };

    expect(bookingsForIstDay([wedding], '2026-04-02')).toHaveLength(0);
    expect(bookingsForIstDay([wedding], '2026-04-03')).toHaveLength(1);
    expect(bookingsForIstDay([wedding], '2026-04-04')).toHaveLength(1);
    expect(bookingsForIstDay([wedding], '2026-04-05')).toHaveLength(1);
    expect(bookingsForIstDay([wedding], '2026-04-06')).toHaveLength(0);
  });

  it('handles UTC timestamps near IST midnight correctly', () => {
    // 2026-04-02T19:00:00Z = 2026-04-03T00:30:00+05:30 (April 3 in IST)
    const lateUtc: BookingSlot = {
      id: 'b-ist',
      vehicle_id: 'v-ertiga',
      start_at: '2026-04-02T19:00:00Z',
      end_at: '2026-04-03T12:00:00Z',
      status: 'confirmed',
      pickup: 'Bhiti',
      drop_place: 'Lucknow',
    };

    expect(bookingsForIstDay([lateUtc], '2026-04-02')).toHaveLength(0);
    expect(bookingsForIstDay([lateUtc], '2026-04-03')).toHaveLength(1);
  });

  it('computes free vehicles per day excluding cancelled and enquiry', () => {
    const ertiga = makeVehicle('v-ertiga', 'Ertiga');
    const dzire = makeVehicle('v-dzire', 'Dzire');

    const bookings: BookingSlot[] = [
      {
        id: 'b-1',
        vehicle_id: 'v-ertiga',
        start_at: '2026-04-03T09:00:00+05:30',
        end_at: '2026-04-05T20:00:00+05:30',
        status: 'confirmed',
        pickup: 'Bhiti',
        drop_place: 'Lucknow',
      },
      {
        id: 'b-2',
        vehicle_id: 'v-dzire',
        start_at: '2026-04-04T10:00:00+05:30',
        end_at: '2026-04-04T18:00:00+05:30',
        status: 'enquiry',
        pickup: 'Bhiti',
        drop_place: 'Sultanpur',
      },
    ];

    const day4 = calendarDaySummary([ertiga, dzire], bookings, '2026-04-04');
    expect(day4.dayBookings).toHaveLength(2);
    expect(day4.freeVehicles.map((v) => v.id)).toEqual(['v-dzire']);
  });

  it('builds 7-column month grids and increments dates cleanly', () => {
    expect(addDaysYmd('2026-04-30', 1)).toBe('2026-05-01');
    const april2026 = getMonthGridCells(2026, 3); // April = 3
    expect(april2026.length % 7).toBe(0);
    expect(april2026.filter((c) => c.inCurrentMonth)).toHaveLength(30);
  });

  it('computes active monthly trip count, booked days, and weekday index', () => {
    expect(weekdayIndexOfYmd('2026-12-15')).toBe(2); // Tuesday
    const rows: BookingSlot[] = [
      {
        id: 'b-1',
        vehicle_id: 'v1',
        start_at: '2026-12-10T00:00:00+05:30',
        end_at: '2026-12-13T00:00:00+05:30', // Dec 10, 11, 12 (3 days)
        status: 'confirmed',
        pickup: 'Bhiti',
        drop_place: 'Lucknow',
      },
      {
        id: 'b-2',
        vehicle_id: 'v2',
        start_at: '2026-12-12T00:00:00+05:30',
        end_at: '2026-12-13T00:00:00+05:30', // overlaps Dec 12
        status: 'completed',
        pickup: 'Bhiti',
        drop_place: 'Ayodhya',
      },
      {
        id: 'b-cancel',
        vehicle_id: 'v1',
        start_at: '2026-12-20T00:00:00+05:30',
        end_at: '2026-12-21T00:00:00+05:30',
        status: 'cancelled',
        pickup: 'Bhiti',
        drop_place: 'Varanasi',
      },
    ];

    const stats = monthCalendarStats(rows, 2026, 11); // Dec = 11
    expect(stats.activeBookings.map((b) => b.id)).toEqual(['b-1', 'b-2']);
    expect(stats.bookedDaysCount).toBe(3);
    expect(stats.totalDaysInMonth).toBe(31);
  });
});

