import { describe, expect, it } from 'vitest';
import { buildMonthlyAccountsSummary } from './accountsSummary';
import type { BookingWithRelations, Expense, Vehicle } from '../types/database';

function makeVehicle(id: string, name: string, active = true): Vehicle {
  return {
    id,
    owner_id: 'o-1',
    name,
    reg_number: `UP45-${id}`,
    seats: 7,
    color: '#2563eb',
    per_km_rate: 14,
    base_price: 0,
    insurance_expiry: null,
    puc_expiry: null,
    permit_expiry: null,
    active,
    created_at: '2026-04-01T00:00:00Z',
  };
}

describe('accountsSummary', () => {
  it('computes per-vehicle monthly received income, booked fare, expense and profit', () => {
    const ertiga = makeVehicle('v-ertiga', 'Ertiga');
    const dzire = makeVehicle('v-dzire', 'Dzire');

    const bookings: BookingWithRelations[] = [
      {
        id: 'b-1',
        vehicle_id: 'v-ertiga',
        customer_id: 'c-1',
        start_at: '2026-04-03T09:00:00+05:30',
        end_at: '2026-04-03T20:00:00+05:30',
        pickup: 'Bhiti',
        drop_place: 'Lucknow',
        status: 'completed',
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
        payments: [
          { id: 'p-1', amount: 1500, mode: 'upi', paid_on: '2026-04-01' },
          { id: 'p-2', amount: 2500, mode: 'cash', paid_on: '2026-04-03' },
        ],
      },
      {
        id: 'b-other-month',
        vehicle_id: 'v-ertiga',
        customer_id: 'c-1',
        start_at: '2026-05-01T09:00:00+05:30',
        end_at: '2026-05-01T18:00:00+05:30',
        pickup: 'Bhiti',
        drop_place: 'Ayodhya',
        status: 'confirmed',
        fare_type: 'fixed',
        rate: 0,
        min_km: 0,
        base_price: 0,
        free_km: 0,
        fixed_price: 3000,
        estimated_km: 100,
        start_odo: null,
        end_odo: null,
        driver_charge: 0,
        toll: 0,
        parking: 0,
        night_halt: 0,
        discount: 0,
        vehicle: null,
        payments: [{ id: 'p-3', amount: 1000, mode: 'cash', paid_on: '2026-05-01' }],
      },
    ];

    const expenses: Expense[] = [
      {
        id: 'e-1',
        owner_id: 'o-1',
        vehicle_id: 'v-ertiga',
        type: 'diesel',
        amount: 1200,
        spent_on: '2026-04-03',
        note: 'Diesel',
      },
      {
        id: 'e-2',
        owner_id: 'o-1',
        vehicle_id: 'v-dzire',
        type: 'service',
        amount: 800,
        spent_on: '2026-04-10',
        note: 'Wash & oil',
      },
    ];

    const summary = buildMonthlyAccountsSummary(
      [ertiga, dzire],
      bookings,
      expenses,
      '2026-04',
    );

    expect(summary.totalReceivedIncome).toBe(4000);
    expect(summary.totalBookedFare).toBe(4000);
    expect(summary.totalExpense).toBe(2000);
    expect(summary.totalProfit).toBe(2000);

    expect(summary.rows[0]).toMatchObject({
      receivedIncome: 4000,
      bookedFare: 4000,
      expense: 1200,
      profit: 2800,
    });
    expect(summary.rows[1]).toMatchObject({
      receivedIncome: 0,
      bookedFare: 0,
      expense: 800,
      profit: -800,
    });
  });
});

