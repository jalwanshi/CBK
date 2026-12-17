import { describe, expect, it } from 'vitest';
import { buildHomeSummary, computeBusinessOverviewStats } from './homeSummary';
import type { BookingWithRelations, Vehicle } from '../types/database';

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'v-1',
    owner_id: 'o-1',
    name: 'Ertiga',
    reg_number: 'UP45AB1234',
    seats: 7,
    color: '#2563eb',
    per_km_rate: 14,
    base_price: 0,
    insurance_expiry: null,
    puc_expiry: null,
    permit_expiry: null,
    active: true,
    created_at: '2026-04-01T00:00:00Z',
    ...overrides,
  };
}

function makeBooking(overrides: Partial<BookingWithRelations> = {}): BookingWithRelations {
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

describe('homeSummary', () => {
  it('groups today trips, next 7 days, pending balance and 30-day doc warnings', () => {
    const vehicles: Vehicle[] = [
      makeVehicle({
        id: 'v-1',
        name: 'Ertiga',
        insurance_expiry: '2026-04-10', // +7 days
        puc_expiry: '2026-04-01', // -2 days (expired)
        permit_expiry: '2026-06-01', // >30 days (ignored)
      }),
      makeVehicle({
        id: 'v-old',
        name: 'Bolero',
        active: false,
        insurance_expiry: '2026-04-04', // inactive ignored
      }),
    ];

    const bookings: BookingWithRelations[] = [
      makeBooking({
        id: 'b-today',
        start_at: '2026-04-03T09:00:00+05:30',
        end_at: '2026-04-03T20:00:00+05:30',
        fixed_price: 4000,
        payments: [{ id: 'p-1', amount: 1000, mode: 'cash', paid_on: '2026-04-01' }],
      }),
      makeBooking({
        id: 'b-day5',
        start_at: '2026-04-08T10:00:00+05:30',
        end_at: '2026-04-09T18:00:00+05:30',
        fixed_price: 6000,
      }),
      makeBooking({
        id: 'b-day12',
        start_at: '2026-04-15T10:00:00+05:30',
        end_at: '2026-04-15T18:00:00+05:30',
        fixed_price: 2000,
      }),
      makeBooking({
        id: 'b-cancel',
        status: 'cancelled',
        start_at: '2026-04-03T11:00:00+05:30',
        end_at: '2026-04-03T15:00:00+05:30',
        fixed_price: 3000,
      }),
    ];

    const summary = buildHomeSummary(bookings, vehicles, '2026-04-03');
    expect(summary.todayTrips.map((b) => b.id)).toEqual(['b-today']);
    expect(summary.next7DaysTrips.map((b) => b.id)).toEqual(['b-day5']);
    expect(summary.totalPendingBalance).toBe(11000); // 3000 + 6000 + 2000
    expect(summary.expiryWarnings).toHaveLength(2);
    expect(summary.expiryWarnings[0]).toMatchObject({
      docType: 'puc',
      daysRemaining: -2,
    });
    expect(summary.expiryWarnings[1]).toMatchObject({
      docType: 'insurance',
      daysRemaining: 7,
    });

    const withOngoing = buildHomeSummary(
      [
        ...bookings,
        makeBooking({ id: 'b-ongoing', status: 'ongoing', fixed_price: 2500 }),
      ],
      vehicles,
      '2026-04-03',
      [
        { status: 'finalized', total_amount: 4000 },
        { status: 'replaced', total_amount: 3500 },
        { status: 'draft', total_amount: 2500 },
      ],
    );
    expect(withOngoing.ongoingTrips.map((b) => b.id)).toEqual(['b-ongoing']);
    expect(withOngoing.totalBilled).toBe(6500);
    expect(withOngoing.totalReceived).toBe(1000);
    expect(withOngoing.pendingPaymentEntries).toHaveLength(4);
    expect(withOngoing.monthlyIncomeSeries).toHaveLength(6);
    expect(withOngoing.incomePerCarSeries[0]).toMatchObject({
      vehicleId: 'v-1',
      income: 1000,
    });
  });

  it('computes Business Overview KPIs per selected timeframe', () => {
    const rows: BookingWithRelations[] = [
      makeBooking({
        id: 'b-dec',
        status: 'completed',
        start_at: '2026-12-05T00:00:00+05:30',
        end_at: '2026-12-06T00:00:00+05:30',
        completed_at: '2026-12-06T18:00:00+05:30',
        payments: [{ id: 'p1', amount: 5000, mode: 'cash', paid_on: '2026-12-06' }],
      }),
      makeBooking({
        id: 'b-nov',
        status: 'completed',
        start_at: '2026-11-20T00:00:00+05:30',
        end_at: '2026-11-21T00:00:00+05:30',
        completed_at: '2026-11-21T18:00:00+05:30',
        created_at: '2026-11-18T12:00:00+05:30',
        payments: [{ id: 'p2', amount: 3000, mode: 'upi', paid_on: '2026-11-21' }],
      }),
      makeBooking({
        id: 'b-cancel',
        status: 'cancelled',
        start_at: '2026-12-10T00:00:00+05:30',
        end_at: '2026-12-11T00:00:00+05:30',
        payments: [{ id: 'p3', amount: 1000, mode: 'cash', paid_on: '2026-12-09' }],
      }),
    ];

    expect(computeBusinessOverviewStats(rows, 'this_month', '2026-12-15')).toEqual({
      totalEarnings: 6000,
      totalBookings: 1,
      tripsCompleted: 1,
    });
    expect(computeBusinessOverviewStats(rows, 'last_30_days', '2026-12-15')).toEqual({
      totalEarnings: 9000,
      totalBookings: 2,
      tripsCompleted: 2,
    });
    expect(computeBusinessOverviewStats(rows, 'all_time', '2026-12-15')).toEqual({
      totalEarnings: 9000,
      totalBookings: 2,
      tripsCompleted: 2,
    });
  });
});

