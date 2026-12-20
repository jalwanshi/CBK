import { it, expect, vi } from 'vitest';
import { enqueueOfflineMutation, syncOfflineQueue, listOfflineQueue } from './offlineSync';
const memory = vi.hoisted(() => new Map());
const rpc = vi.hoisted(() => vi.fn());
vi.mock('./localVault', () => ({
  vaultOwner: () => 'owner1',
  locked: (_: string, f: () => unknown) => f(),
  readLocal: (k: string) => memory.get(k),
  storeLocal: (k: string, v: unknown) => memory.set(k, v),
}));
vi.mock('./supabase', () => ({ supabase: { rpc } }));
it('preserves advance on failure, replays the same key and only clears after success', async () => {
  vi.stubGlobal('navigator', { onLine: true });
  const item = {
    kind: 'create_booking' as const,
    id: 'm1',
    idempotencyKey: 'k1',
    summary: 'A',
    payload: {
      bookingDate: '2026-12-17',
      idempotencyKey: 'k1',
      bookingRow: { owner_id: 'owner1' },
      vehicleIds: ['v1'],
      initialPayments: [
        {
          category: 'adjustable_advance' as const,
          allocation: 'fare' as const,
          mode: 'cash' as const,
          amount: 500,
          paidOn: '2026-12-17',
        },
      ],
    },
  };
  await enqueueOfflineMutation(item);
  await enqueueOfflineMutation(item);
  expect(await listOfflineQueue()).toHaveLength(1);
  rpc.mockResolvedValueOnce({ error: { message: 'Payment failed' } });
  expect(await syncOfflineQueue()).toMatchObject({ failedCount: 1, syncedCount: 0 });
  expect((await listOfflineQueue())[0].payload).toEqual(item.payload);
  rpc.mockResolvedValueOnce({ data: { booking: { id: 'b1' } } });
  expect(await syncOfflineQueue()).toMatchObject({ syncedCount: 1, remaining: [] });
  expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  vi.unstubAllGlobals();
});
