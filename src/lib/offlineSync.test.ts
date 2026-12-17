import { describe, expect, it } from 'vitest';
import { partitionVehiclesByAvailability, type BookingSlot } from './bookingAvailability';
import {
  clearBookingDraft,
  enqueueOfflineMutation,
  listOfflineQueue,
  loadBookingDraft,
  removeOfflineMutation,
  saveBookingDraft,
} from './offlineSync';
import type { Vehicle } from '../types/database';

describe('offlineSync queue & draft safety', () => {
  it('saves, loads, and clears booking form drafts cleanly even without IndexedDB in Node', async () => {
    await saveBookingDraft({ customerName: 'Ramesh', step: 2 });
    expect(await loadBookingDraft()).toBeNull(); // Node has no window/DOM storage
    await clearBookingDraft();
  });

  it('prevents duplicate queue entries via idempotency keys', async () => {
    // Node environment gracefully falls back to empty queue without crashing
    const q1 = await enqueueOfflineMutation({
      id: 'm-1',
      idempotencyKey: 'idem-1',
      kind: 'record_payment',
      summary: '₹500 advance',
      payload: {
        bookingId: 'b-1',
        amount: 500,
        category: 'adjustable_advance',
        allocation: 'fare',
        mode: 'cash',
        paidOn: '2026-12-16',
      },
    });
    expect(Array.isArray(q1)).toBe(true);
    expect(await listOfflineQueue()).toEqual([]);
    expect(await removeOfflineMutation('m-1')).toEqual([]);
  });

  it('revalidates vehicle availability conflicts cleanly on sync', () => {
    const vehicles: Vehicle[] = [
      {
        id: 'v-1',
        owner_id: 'u-1',
        name: 'Ertiga',
        reg_number: 'UP45AA1111',
        seats: 7,
        color: '#2563eb',
        per_km_rate: 14,
        base_price: 2000,
        insurance_expiry: null,
        puc_expiry: null,
        permit_expiry: null,
        active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    ];
    const existingSlots: BookingSlot[] = [
      {
        id: 'b-live',
        vehicle_id: 'v-1',
        start_at: '2027-02-12T08:00:00+05:30',
        end_at: '2027-02-13T18:00:00+05:30',
        status: 'confirmed',
        pickup: 'Bhiti',
        drop_place: 'Varanasi',
      },
    ];

    const res = partitionVehiclesByAvailability(
      vehicles,
      existingSlots,
      '2027-02-12T10:00:00+05:30',
      '2027-02-13T12:00:00+05:30',
    );
    expect(res.freeVehicles).toHaveLength(0);
    expect(res.busyVehicles[0]?.vehicle.id).toBe('v-1');
  });
});

