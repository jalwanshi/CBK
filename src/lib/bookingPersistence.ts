import { buildPublicReceiptUrl } from './billLinks';
import { buildBillSnapshot } from './billSnapshot';
import { toISTDateInput } from './format';
import { supabase } from './supabase';
import type {
  AuditLogRecord,
  BillRecord,
  BookingWithRelations,
  Profile,
} from '../types/database';

/**
 * Checks whether a Postgres / PostgREST error indicates missing v3 columns or tables
 * (for example before running `supabase/migrations/003_booking_module_v3.sql`).
 */
export function isMissingSchemaError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = err.message ?? '';
  return (
    err.code === '42703' ||
    err.code === '42P01' ||
    err.code === 'PGRST204' ||
    /column .* does not exist/i.test(msg) ||
    /relation .* does not exist/i.test(msg) ||
    /could not find .* in the schema cache/i.test(msg) ||
    /function .* does not exist/i.test(msg)
  );
}

/** Filters payload down to strict v2 bookings columns if migration 003 is not yet applied. */
export function extractV2BookingPayload(full: Record<string, unknown>): Record<string, unknown> {
  const V2_KEYS = [
    'owner_id',
    'vehicle_id',
    'customer_id',
    'created_at',
    'start_at',
    'end_at',
    'pickup',
    'drop_place',
    'trip_type',
    'status',
    'fare_type',
    'rate',
    'min_km',
    'base_price',
    'free_km',
    'fixed_price',
    'estimated_km',
    'start_odo',
    'end_odo',
    'driver_charge',
    'toll',
    'parking',
    'night_halt',
    'other_charge_name',
    'other_charge',
    'discount',
    'gst_enabled',
    'gst_rate',
    'gst_type',
    'started_at',
    'completed_at',
    'cancelled_at',
    'cancel_reason',
    'note',
  ];
  const out: Record<string, unknown> = {};
  for (const k of V2_KEYS) {
    if (k in full) out[k] = full[k];
  }
  return out;
}

export async function allocateBookingNumberSafe(bookingDate: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('allocate_booking_number', {
    p_date: bookingDate,
  });
  if (!error && typeof data === 'string' && data.trim()) {
    return data.trim();
  }
  const yr = bookingDate.slice(0, 4) || String(new Date().getFullYear());
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BK-${yr}-${rand}`;
}

export async function logAuditEntrySafe(params: {
  ownerId: string;
  entityType: string;
  entityId: string;
  action: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  performedBy?: string | null;
}): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('audit_logs').insert({
      owner_id: params.ownerId,
      entity_type: params.entityType,
      entity_id: params.entityId,
      action: params.action,
      previous_value: params.previousValue ?? null,
      new_value: params.newValue ?? null,
      reason: params.reason ?? null,
      performed_by: params.performedBy ?? null,
    });
  } catch {
    // Non-blocking if migration 003 audit_logs table not installed yet
  }
}

export async function fetchBookingAuditLogsSafe(
  bookingId: string,
): Promise<AuditLogRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('entity_id', bookingId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data as AuditLogRecord[];
}

/**
 * Ensures an unauthenticated customer-facing public receipt link exists for a confirmed booking,
 * reusing an existing bill/token when available or creating the draft receipt safely via RPC.
 */
export async function ensureBookingPublicReceiptUrl(params: {
  booking: BookingWithRelations;
  profile: Profile | null;
  actor: string;
  existingBill?: Pick<BillRecord, 'id' | 'public_token' | 'link_revoked' | 'link_expires_at'> | null;
}): Promise<string | null> {
  if(params.existingBill?.link_revoked|| (params.existingBill?.link_expires_at && Date.parse(params.existingBill.link_expires_at)<=Date.now()))return null;
  if (params.existingBill?.id && params.existingBill.public_token) {
    return buildPublicReceiptUrl(
      params.existingBill.id,
      params.existingBill.public_token,
      undefined,
      true,
    );
  }
  if (!supabase || !params.booking.id) return null;

  try {
    const built = buildBillSnapshot({
      booking: params.booking,
      profile: params.profile,
      invoiceKind: 'final',
    });
    const billDate = toISTDateInput(
      params.booking.booking_date ?? params.booking.created_at ?? new Date(),
    );

    let res = await supabase.rpc('get_or_create_bill_for_booking', {
      p_booking: params.booking.id,
      p_snapshot: built.snapshot,
      p_total: built.total,
      p_bill_date: billDate,
      p_actor: params.actor,
      p_invoice_kind: 'final',
    });

    if (res.error && isMissingSchemaError(res.error)) {
      res = await supabase.rpc('get_or_create_bill_for_booking', {
        p_booking: params.booking.id,
        p_snapshot: built.snapshot,
        p_total: built.total,
        p_bill_date: billDate,
        p_actor: params.actor,
      });
    }

    if (res.error || !res.data) return null;
    const row = res.data as Partial<Pick<BillRecord, 'id' | 'public_token' | 'link_revoked' | 'link_expires_at'>>;
    if (!row.id || !row.public_token || row.link_revoked || !row.link_expires_at || Date.parse(row.link_expires_at)<=Date.now()) return null;

    return buildPublicReceiptUrl(row.id, row.public_token, undefined, true);
  } catch {
    return null;
  }
}

