import { checkReset, locked, readLocal, storeLocal, vaultOwner } from './localVault';
import { getDbErrorKind } from './dbErrors';
import { recordBookingPayment, type RecordPaymentPayload } from './paymentService';
import { supabase } from './supabase';
import type { ExpenseType, PaymentMode, BookingWithRelations, Customer } from '../types/database';

const DRAFT_STORAGE_KEY = 'safarbook.booking_form_draft.v3';
const QUEUE_STORAGE_KEY = 'safarbook.offline_sync_queue.v3';

export type OfflineMutationKind =
  'create_booking' | 'record_payment' | 'record_expense' | 'trip_action';

export type OfflineMutationStatus = 'pending' | 'syncing' | 'conflict' | 'failed';

export interface OfflineBookingPayload {
  idempotencyKey: string;
  editId?: string;
  version?: string;
  bookingRow: Record<string, unknown>;
  vehicleIds: string[];
  bookingDate: string;
  initialPayments: Omit<RecordPaymentPayload, 'bookingId'>[];
  customerLookupData?: {
    existingCustomerId?: string | null;
    newCustomer?: {
      name: string;
      phone: string | null;
      alternate_phone: string | null;
      address: string | null;
      notes: string | null;
      gstin: string | null;
    };
  };
}

export interface OfflineExpensePayload {
  idempotencyKey: string;
  owner_id: string;
  vehicle_id: string;
  booking_id?: string | null;
  type: ExpenseType;
  amount: number;
  spent_on: string;
  payment_method: PaymentMode;
  recoverable_from_customer: boolean;
  note: string | null;
}

export interface OfflineQueueItem {
  id: string;
  idempotencyKey: string;
  kind: OfflineMutationKind;
  summary: string;
  createdAt: string;
  status: OfflineMutationStatus;
  error?: string | null;
  conflictDetails?: string | null;
  payload: OfflineBookingPayload | RecordPaymentPayload | OfflineExpensePayload | TripAction;
}

export type TripAction = {
  bookingId: string;
  action: 'start' | 'reschedule' | 'cancel' | 'settle';
  data: Record<string, unknown>;
  version?: string;
};
export async function submitTrip(input: OfflineBookingPayload) {
  if (!supabase) throw new Error('Database unavailable');
  const { data, error } = await supabase.rpc('save_trip_v4', { p_input: input });
  if (error) throw error;
  if (!data?.booking?.id) throw new Error('Booking not confirmed');
  return data as { booking: BookingWithRelations; customer: Customer };
}
export async function tripAction(input: TripAction, key: string, summary: string) {
  if (!navigator.onLine) {
    await enqueueOfflineMutation({
      id: key,
      idempotencyKey: key,
      kind: 'trip_action',
      payload: input,
      summary,
    });
    return true;
  }
  await sendAction(input, key);
  return false;
}
async function sendAction(p: TripAction, key: string) {
  if (!supabase) throw new Error('Database unavailable');
  const { error } = await supabase.rpc('trip_action_v4', {
    p_booking: p.bookingId,
    p_action: p.action,
    p_data: p.data,
    p_key: key,
    p_version: p.version ?? null,
  });
  if (error) throw new Error(error.message);
}
export async function saveBookingDraft<T>(draft: T) {
  await storeLocal(DRAFT_STORAGE_KEY, draft);
}
export async function loadBookingDraft<T>() {
  return readLocal<T>(DRAFT_STORAGE_KEY);
}
export async function clearBookingDraft() {
  await storeLocal(DRAFT_STORAGE_KEY, null);
}
export async function listOfflineQueue() {
  return (await readLocal<OfflineQueueItem[]>(QUEUE_STORAGE_KEY)) ?? [];
}
async function write(items: OfflineQueueItem[], owner: string) {
  await storeLocal(QUEUE_STORAGE_KEY, items, owner);
  if (typeof window !== 'undefined')
    window.dispatchEvent(new Event('safarbook:sync-queue-updated'));
}
export function enqueueOfflineMutation(item: Omit<OfflineQueueItem, 'createdAt' | 'status'>) {
  const owner = vaultOwner();
  return locked('mutations', async () => {
    const q = await listOfflineQueue();
    if (!q.some((x) => x.idempotencyKey === item.idempotencyKey)) {
      q.push({ ...item, createdAt: new Date().toISOString(), status: 'pending' });
      await write(q, owner);
    }
    return q;
  });
}
export function removeOfflineMutation(id: string) {
  const owner = vaultOwner();
  return locked('mutations', async () => {
    const q = (await listOfflineQueue()).filter((x) => x.id !== id);
    await write(q, owner);
    return q;
  });
}
export interface SyncQueueResult {
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  remaining: OfflineQueueItem[];
}
export function syncOfflineQueue(actor?: string | null): Promise<SyncQueueResult> {
  const owner = vaultOwner();
  return locked('mutations', async () => {
    let queue = await listOfflineQueue();
    if(queue.length && owner && typeof window!=='undefined' && navigator.onLine && supabase){
      const result=await supabase.rpc('reset_epoch_v8')
      if(result.error)throw Error('Check reset status before sync. Install migration 008.')
      if(await checkReset(owner,result.data)){
        window.location.reload()
        throw Error('Account reset. Old queue cleared.')
      }
    }
    let syncedCount = 0;
    for (const item of [...queue]) {
      if (!supabase || !owner || vaultOwner() !== owner || !navigator.onLine) break;
      try {
        if (item.kind === 'create_booking') await submitTrip(item.payload as OfflineBookingPayload);
        else if (item.kind === 'trip_action')
          await sendAction(item.payload as TripAction, item.idempotencyKey);
        else if (item.kind === 'record_payment') {
          const pay = item.payload as RecordPaymentPayload;
          const res = await recordBookingPayment({
            ...pay,
            idempotencyKey: item.idempotencyKey,
            actor: actor ?? pay.actor,
          });
          if (res.error || !res.payment) throw new Error(res.error || 'Payment not saved');
        } else if (item.kind === 'record_expense') {
          const { idempotencyKey, ...exp } = item.payload as OfflineExpensePayload;
          const { error } = await supabase
            .from('expenses')
            .upsert(
              { ...exp, submission_key: idempotencyKey },
              { onConflict: 'owner_id,submission_key', ignoreDuplicates: true },
            );
          if (error) throw error;
        } else throw new Error('Unknown queued change');
        queue = queue.filter((x) => x.id !== item.id);
        syncedCount++;
      } catch (e) {
        item.status = getDbErrorKind(e) === 'doubleBooking' ? 'conflict' : 'failed';
        item.error = (e as Error)?.message || String(e);
        await write(queue, owner);
        break;
      }
      await write(queue, owner);
    }
    return {
      syncedCount,
      conflictCount: queue.filter((i) => i.status === 'conflict').length,
      failedCount: queue.filter((i) => i.status === 'failed').length,
      remaining: queue,
    };
  });
}
