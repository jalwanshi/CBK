import { describe, expect, it } from 'vitest';
import {
  buildDateWiseAvailability,
  isBlockingStatus,
  partitionVehiclesByAvailability,
  rangesOverlap,
  type BookingSlot,
} from './bookingAvailability';
import type { Vehicle } from '../types/database';

function makeVehicle(id: string, name: string, active = true): Vehicle {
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
    active,
    created_at: '2026-04-01T00:00:00Z',
  };
}

function makeSlot(overrides: Partial<BookingSlot> = {}): BookingSlot {
  return {
    id: 'b-1',
    vehicle_id: 'v-ertiga',
    start_at: '2026-04-03T09:00:00+05:30',
    end_at: '2026-04-03T20:00:00+05:30',
    status: 'confirmed',
    pickup: 'Bhiti',
    drop_place: 'Lucknow',
    customer_name: 'Ramesh',
    ...overrides,
  };
}

describe('bookingAvailability', () => {
  it('treats enquiry and cancelled as non-blocking', () => {
    expect(isBlockingStatus('enquiry')).toBe(false);
    expect(isBlockingStatus('cancelled')).toBe(false);
    expect(isBlockingStatus('confirmed')).toBe(true);
    expect(isBlockingStatus('ongoing')).toBe(true);
    expect(isBlockingStatus('completed')).toBe(true);
  });

  it('matches Postgres half-open tstzrange overlap semantics', () => {
    // Exact overlap
    expect(
      rangesOverlap(
        '2026-04-03T09:00:00+05:30',
        '2026-04-03T20:00:00+05:30',
        '2026-04-03T10:00:00+05:30',
        '2026-04-03T15:00:00+05:30',
      ),
    ).toBe(true);

    // Back-to-back (end == next start) does NOT overlap
    expect(
      rangesOverlap(
        '2026-04-03T09:00:00+05:30',
        '2026-04-03T13:00:00+05:30',
        '2026-04-03T13:00:00+05:30',
        '2026-04-03T20:00:00+05:30',
      ),
    ).toBe(false);
  });

  it('marks vehicles with overlapping confirmed bookings as busy and explains why', () => {
    const ertiga = makeVehicle('v-ertiga', 'Ertiga');
    const dzire = makeVehicle('v-dzire', 'Dzire');
    const inactive = makeVehicle('v-old', 'Bolero', false);

    const bookings: BookingSlot[] = [
      makeSlot({ id: 'b-confirmed', vehicle_id: 'v-ertiga', status: 'confirmed' }),
      makeSlot({ id: 'b-enquiry', vehicle_id: 'v-dzire', status: 'enquiry' }),
    ];

    const res = partitionVehiclesByAvailability(
      [ertiga, dzire, inactive],
      bookings,
      '2026-04-03T10:00:00+05:30',
      '2026-04-03T18:00:00+05:30',
    );

    expect(res.freeVehicles.map((v) => v.id)).toEqual(['v-dzire']);
    expect(res.busyVehicles).toHaveLength(1);
    expect(res.busyVehicles[0].vehicle.id).toBe('v-ertiga');
    expect(res.busyVehicles[0].conflicts[0].customer_name).toBe('Ramesh');
  });

  it('excludes current booking when editing', () => {
    const ertiga = makeVehicle('v-ertiga', 'Ertiga');
    const bookings = [makeSlot({ id: 'b-self', vehicle_id: 'v-ertiga' })];

    const res = partitionVehiclesByAvailability(
      [ertiga],
      bookings,
      '2026-04-03T09:00:00+05:30',
      '2026-04-03T20:00:00+05:30',
      { excludeBookingId: 'b-self', currentVehicleId: 'v-ertiga' },
    );

    expect(res.freeVehicles.map((v) => v.id)).toEqual(['v-ertiga']);
    expect(res.busyVehicles).toHaveLength(0);
  });

  it('builds date-wise availability and marks conflicting days clearly', () => {
    const ertiga = makeVehicle('v-ertiga', 'Ertiga');
    const dzire = makeVehicle('v-dzire', 'Dzire');
    const slots: BookingSlot[] = [
      makeSlot({
        id: 'b-busy-18',
        vehicle_id: 'v-ertiga',
        start_at: '2026-12-18T00:00:00+05:30',
        end_at: '2026-12-19T00:00:00+05:30',
        customer_name: 'Kiran',
        pickup: 'Bhiti',
        drop_place: 'Ayodhya',
      }),
    ];

    const res = buildDateWiseAvailability(
      [ertiga, dzire],
      slots,
      '2026-12-17',
      '2026-12-19',
      { referenceTodayYmd: '2026-12-16' },
    );

    expect(res.days.map((d) => d.ymd)).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ]);
    expect(res.days[0].busyEntries).toHaveLength(0);
    expect(res.days[0].freeVehicles.map((v) => v.id)).toEqual(['v-ertiga', 'v-dzire']);
    expect(res.days[1].busyEntries).toHaveLength(1);
    expect(res.days[1].busyEntries[0].vehicle.id).toBe('v-ertiga');
    expect(res.days[1].freeVehicles.map((v) => v.id)).toEqual(['v-dzire']);
    expect(res.days[2].busyEntries).toHaveLength(0);
    expect(res.upcomingBooked).toHaveLength(1);
    expect(res.upcomingBooked[0].overlapsSelected).toBe(true);
  });
});

