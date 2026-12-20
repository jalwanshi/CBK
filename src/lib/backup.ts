import { supabase } from './supabase';
import { locked, storeLocal, readLocal, vaultOwner } from './localVault';
import { toISTDateInput } from './format';
import { ALL_TABLES } from './csvExport';
export const tables = ALL_TABLES;
type Data = Record<(typeof tables)[number], Array<Record<string, unknown>>>;
interface Backup {
  owner: string;
  date: string;
  tables: Data;
  media: Record<string, string>;
}
const bytes = new TextEncoder();
export async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const raw = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
const b64 = (buf: ArrayBuffer) => {
  const arr = new Uint8Array(buf);
  let str = '';
  for (let i = 0; i < arr.length; i += 24576)
    str += String.fromCharCode(...arr.subarray(i, i + 24576));
  return btoa(str);
};
export async function protect(value: unknown, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await passwordKey(password, salt),
    bytes.encode(JSON.stringify(value)),
  );
  return JSON.stringify({
    format: 'SafarBook-v4',
    salt: [...salt],
    iv: [...iv],
    data: b64(encrypted),
  });
}
export async function unprotect(text: string, password: string) {
  const v = JSON.parse(text);
  if (v.format !== 'SafarBook-v4') throw new Error('Invalid file');
  const raw = Uint8Array.from(atob(v.data), (c) => c.charCodeAt(0));
  const decoded = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(v.iv) },
    await passwordKey(password, new Uint8Array(v.salt)),
    raw,
  );
  return JSON.parse(new TextDecoder().decode(decoded)) as Backup;
}
function check(data: Backup) {
  if (
    !data.owner ||
    data.owner !== vaultOwner() ||
    !tables.every((name) => Array.isArray(data.tables[name]))
  )
    throw new Error('Invalid backup or different owner');
}
export async function exportSnapshot(withMedia = true): Promise<Backup> {
  const owner = vaultOwner();
  if (!owner || !supabase || !navigator.onLine)
    throw new Error('Connect to the internet to back up synced records');
  const { data, error } = await supabase.rpc('export_owner_v4');
  if (error) throw new Error(error.message);
  const result: Backup = { owner, date: toISTDateInput(), tables: data, media: {} };
  check(result);
  if (withMedia) {
    const paths = new Set<string>();
    for (const row of [...data.profiles, ...data.vehicles, ...data.expenses])
      for (const col of ['logo_path', 'signature_path', 'photo_path', 'receipt_path'])
        if (row[col]) paths.add(row[col]);
    for (const path of paths) {
      if (!path.startsWith(owner + '/')) continue;
      const res = await supabase.storage.from('media').download(path);
      if (res.error) throw new Error(path + ' · ' + res.error.message);
      result.media[path] = res.data.type + ';' + b64(await res.data.arrayBuffer());
    }
  }
  return result;
}
export async function restoreSnapshot(snap: Backup) {
  check(snap);
  if (!supabase || !navigator.onLine) throw new Error('Connect to restore');
  const { data, error } = await supabase.rpc('restore_owner_v4', { p_tables: snap.tables });
  if (error) throw new Error(error.message);
  let skipped = 0;
  for (const [path, file] of Object.entries(snap.media)) {
    const [type, body] = file.split(';');
    if (
      !path.startsWith(snap.owner + '/') ||
      path.includes('..') ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(type)
    ) {
      skipped++;
      continue;
    }
    const blob = new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type });
    const res = await supabase.storage
      .from('media')
      .upload(path, blob, { upsert: false, contentType: type });
    if (res.error) skipped++;
  }
  return { data, skipped };
}
export const history = async () => (await readLocal<string[]>('backup-days')) ?? [];
export function dailySnapshot() {
  const owner = vaultOwner();
  return locked('backup', async () => {
    if (!owner || !navigator.onLine || owner !== vaultOwner()) return;
    const days = await history();
    const today = toISTDateInput();
    if (days.includes(today)) return;
    const snap = await exportSnapshot(false);
    if (!snap.tables.profiles.length) return;
    await storeLocal('copy/' + today, snap, owner);
    const keep = [today, ...days];
    await storeLocal('backup-days', keep.slice(0, 7), owner);
    for (const day of keep.slice(7)) await storeLocal('copy/' + day, null, owner);
    window.dispatchEvent(new Event('safarbook:backup'));
  });
}

// Remove this booking from on-device daily snapshots without dropping other records.
export async function redactLocalTrip(owner: string, booking: string) {
  await locked('backup', async () => {
    if (vaultOwner() !== owner) throw Error('Account changed');
    for (const day of await history()) {
      const snap = await readLocal<Backup>('copy/' + day, owner);
      if (!snap || snap.owner !== owner) continue;
      const ids = new Set([booking]);
      for (const k of [
        'bills',
        'expenses',
        'payments',
        'booking_vehicles',
        'invoice_adjustments',
      ] as const) {
        snap.tables[k] = snap.tables[k].filter((record) => {
          if (record.booking_id !== booking) return true;
          if (typeof record.id === 'string') ids.add(record.id);
          return false;
        });
      }
      snap.tables.bookings = snap.tables.bookings.filter((record) => record.id !== booking);
      snap.tables.audit_logs = snap.tables.audit_logs.filter(
        (record) => !ids.has(String(record.entity_id)),
      );
      await storeLocal('copy/' + day, snap, owner);
    }
  });
}
