import { setLocalAlerts } from './notifications';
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
// Only restore a previously opted-in subscription after an explicit logout.
function rememberPush(owner: string, on: boolean) {
  try {
    localStorage.setItem('sb.push.opt.v1.' + owner, on ? 'yes' : 'no');
  } catch {}
}
function shouldRestore(owner: string) {
  try {
    return localStorage.getItem('sb.push.opt.v1.' + owner) === 'yes';
  } catch {
    return false;
  }
}
let active = '';
export function pushReady(owner: string) {
  return !!owner && active === owner && pushSupported() && Notification.permission === 'granted';
}
export async function managePush(
  action: 'enable' | 'sync' | 'remove' | 'test' | 'status',
  lang: string,
  logout = false,
): Promise<PushState> {
  const owner = vaultOwner();
  if (!owner || !pushKey || !pushSupported() || !supabase) throw Error('setup');
  if (action === 'remove' && !logout) rememberPush(owner, false);
  if (action === 'enable' && Notification.permission !== 'granted') {
    if (Notification.permission === 'denied') throw Error('denied');
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') throw Error(answer === 'denied' ? 'denied' : 'dismissed');
  }
  if (owner !== vaultOwner()) throw Error('owner');
  let registration = await navigator.serviceWorker.getRegistration();
  if (action === 'enable' && !registration?.active) {
    registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 4500)),
    ]);
  }
  if (!registration?.active) throw Error('install');
  let sub = await registration.pushManager.getSubscription();
  if (owner !== vaultOwner()) throw Error('owner');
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
  if (
    (action === 'enable' || action === 'status') &&
    data.enabled &&
    Notification.permission === 'granted'
  ) {
    rememberPush(owner, true);
    setLocalAlerts(true, owner);
  }
  active = data.enabled && data.ok && Date.now() - Date.parse(data.ok) < 86400000 * 3 ? owner : '';
  return data;
}
let stopping = false;
export async function stopPush() {
  stopping = true;
  try {
    await syncing?.task;
    active = '';
    syncing = undefined;
    if (pushKey && pushSupported()) {
      try {
        await managePush('remove', 'en', true);
      } catch {
        const reg = await navigator.serviceWorker.getRegistration();
        await (await reg?.pushManager.getSubscription())?.unsubscribe();
      }
    }
  } finally {
    stopping = false;
    syncing = undefined;
    active = '';
  }
}
let syncing: { key: string; started: number; task: Promise<void> } | undefined;
export async function syncPush(lang: string) {
  if (stopping || !pushKey || !pushSupported() || !navigator.onLine) return;
  const owner = vaultOwner();
  const key = owner + '/' + lang;
  if (syncing?.key === key && Date.now() - syncing.started < 30000) return syncing.task;
  const task = managePush('sync', lang)
    .then(async (status) => {
      if (
        !stopping &&
        !status.enabled &&
        owner === vaultOwner() &&
        shouldRestore(owner) &&
        Notification.permission === 'granted'
      ) {
        await managePush('enable', lang);
      }
    })
    .catch(() => {});
  syncing = { key, started: Date.now(), task };
  return task;
}
