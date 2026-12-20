import { supabase } from './supabase';
import { readLocal, vaultOwner } from './localVault';
export const pushKey = String(import.meta.env.VITE_VAPID_PUBLIC_KEY || '').trim();
export const pushSupported = () =>
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window &&
  window.isSecureContext;
export const defaultMinutes = [720, 360, 180, 60, 15];
export type PushState = { enabled: boolean; pending?: boolean; ok?: string };
let active = '';
export function pushReady(owner: string) {
  return !!owner && active === owner && pushSupported() && Notification.permission === 'granted';
}
export async function managePush(
  action: 'enable' | 'sync' | 'remove' | 'test' | 'status',
  lang: string,
): Promise<PushState> {
  const owner = vaultOwner();
  if (!owner || !pushKey || !pushSupported() || !supabase) throw Error('setup');
  if (action === 'enable' && (await Notification.requestPermission()) !== 'granted')
    throw Error('denied');
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active) throw Error('install');
  let sub = await registration.pushManager.getSubscription();
  if (!sub && action === 'enable') {
    const key = Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
      c.charCodeAt(0),
    );
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
  }
  if (!sub) {
    active = '';
    return { enabled: false };
  }
  const minutes = (await readLocal<number[]>('alerts', owner)) ?? defaultMinutes;
  if (owner !== vaultOwner()) throw Error('owner');
  const { data, error } = await supabase.rpc('device_push', {
    p_action: action,
    p_minutes: minutes,
    p_lang: lang,
    p_sub: sub.toJSON(),
  });
  if (action === 'remove') {
    active = '';
    await sub.unsubscribe();
  }
  if (error || typeof data?.enabled !== 'boolean' || owner !== vaultOwner()) throw Error('setup');
  active = data.enabled && data.ok && Date.now() - Date.parse(data.ok) < 86400000 * 3 ? owner : '';
  return data;
}
export async function stopPush() {
  active = '';
  if (pushKey && pushSupported()) {
    try {
      await managePush('remove', 'en');
    } catch {
      const reg = await navigator.serviceWorker.getRegistration();
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
    }
  }
}
let syncing: { key: string; started: number; task: Promise<void> } | undefined;
export async function syncPush(lang: string) {
  if (!pushKey || !pushSupported() || !navigator.onLine) return;
  const key = vaultOwner() + '/' + lang;
  if (syncing?.key === key && Date.now() - syncing.started < 30000) return syncing.task;
  const task = managePush('sync', lang)
    .then(() => {})
    .catch(() => {});
  syncing = { key, started: Date.now(), task };
  return task;
}
