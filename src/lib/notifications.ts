import { vaultOwner } from './localVault';

// Browser permission is shared by users of this origin. Keep automatic local
// reminders opt-in for each account on shared devices.
export function setLocalAlerts(enabled:boolean, owner=vaultOwner()){
 if(!owner || owner!==vaultOwner())return
 try{localStorage.setItem('sb.alerts.v1.'+owner,enabled?'on':'off')}catch{}
}
export function localAlertsAllowed(){
 try{return localStorage.getItem('sb.alerts.v1.'+vaultOwner())!=='off'}catch{return true}
}
export type NotificationStatus = NotificationPermission | 'unsupported';

const PROMPT_DISMISSED_KEY = 'safarbook.notifications.dismissed.v1';
const SENT_TAG_PREFIX = 'safarbook.notifications.sent.';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getSafeStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationStatus(): NotificationStatus {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function isNotificationPromptDismissed(storage?: StorageLike): boolean {
  const store = getSafeStorage(storage);
  if (!store) return false;
  return store.getItem(PROMPT_DISMISSED_KEY) === '1';
}

export function dismissNotificationPrompt(storage?: StorageLike): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(PROMPT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage quota errors
  }
}

export async function requestNotificationAccess(): Promise<NotificationStatus> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const owner=vaultOwner()
    const result = await window.Notification.requestPermission();
    if(result==='granted')setLocalAlerts(true,owner)
    return result;
  } catch {
    return getNotificationStatus();
  }
}

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

export async function dispatchBrowserNotification(
  payload: BrowserNotificationPayload,
): Promise<boolean> {
  if (getNotificationStatus() !== 'granted') return false;

  const icon = '/brand/generated/icon-192.png';

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(payload.title, {
          body: payload.body,
          tag: payload.tag,
          icon,
          badge: icon,
          data: { url: payload.url || '/' },
        });
        return true;
      }
    }
  } catch {
    // fallback to Notification constructor
  }

  try {
    const note = new window.Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon,
    });
    if (payload.url) {
      note.onclick = () => {
        window.focus();
        window.location.assign(payload.url!);
      };
    }
    return true;
  } catch {
    return false;
  }
}

export function shouldSendDailyAlert(
  alertKey: string,
  todayYmd: string,
  storage?: StorageLike,
): boolean {
  const store = getSafeStorage(storage);
  if (!store) return false;
  return store.getItem(`${SENT_TAG_PREFIX}${alertKey}`) !== todayYmd;
}

export function markDailyAlertSent(
  alertKey: string,
  todayYmd: string,
  storage?: StorageLike,
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(`${SENT_TAG_PREFIX}${alertKey}`, todayYmd);
  } catch {
    // ignore storage errors
  }
}

import type { Language } from '../i18n/translations';

export interface ReminderDigestInput {
  todayTripsCount: number;
  overdueCount: number;
  overdueAmountText?: string;
  expiryCount: number;
  todayYmd: string;
  lang: Language;
}

export async function checkAndNotifyOwnerReminders(
  input: ReminderDigestInput,
): Promise<number> {
  if (!localAlertsAllowed() || getNotificationStatus() !== 'granted') return 0;

  let sentCount = 0;

  if (
    input.todayTripsCount > 0 &&
    shouldSendDailyAlert('today_trips', input.todayYmd)
  ) {
    const ok = await dispatchBrowserNotification({
      title:
        input.lang === 'hi'
          ? `SafarBook: आज ${input.todayTripsCount} ट्रिप`
          : input.lang === 'hinglish'
            ? `SafarBook: Aaj ${input.todayTripsCount} trip`
            : `SafarBook: ${input.todayTripsCount} trip${input.todayTripsCount > 1 ? 's' : ''} today`,
      body:
        input.lang === 'hi'
          ? 'आज की बुकिंग, ड्राइवर और गाड़ी की डिटेल चेक करें।'
          : input.lang === 'hinglish'
            ? 'Aaj ki booking aur gaadi ki detail check karein.'
            : 'Tap to review today’s trip schedule and vehicle status.',
      tag: `safarbook-trips-${input.todayYmd}`,
      url: '/bookings',
    });
    if (ok) {
      markDailyAlertSent('today_trips', input.todayYmd);
      sentCount += 1;
    }
  }

  if (
    input.overdueCount > 0 &&
    shouldSendDailyAlert('overdue_bills', input.todayYmd)
  ) {
    const ok = await dispatchBrowserNotification({
      title:
        input.lang === 'hi'
          ? `SafarBook: ${input.overdueCount} बकाया पेमेंट`
          : input.lang === 'hinglish'
            ? `SafarBook: ${input.overdueCount} baki payment`
            : `SafarBook: ${input.overdueCount} overdue payment${input.overdueCount > 1 ? 's' : ''}`,
      body:
        input.lang === 'hi'
          ? 'बकाया भुगतान जाँचें।'
          : input.lang === 'hinglish'
            ? 'Baaki payments check karein.'
            : 'Review outstanding payments.',
      tag: `safarbook-overdue-${input.todayYmd}`,
      url: '/bills',
    });
    if (ok) {
      markDailyAlertSent('overdue_bills', input.todayYmd);
      sentCount += 1;
    }
  }

  if (
    input.expiryCount > 0 &&
    shouldSendDailyAlert('doc_expiry', input.todayYmd)
  ) {
    const ok = await dispatchBrowserNotification({
      title:
        input.lang === 'hi'
          ? `SafarBook: ${input.expiryCount} डॉक्यूमेंट एक्सपायर हो रहे हैं`
          : input.lang === 'hinglish'
            ? `SafarBook: ${input.expiryCount} gaadi document expire ho rahe hain`
            : `SafarBook: ${input.expiryCount} vehicle doc${input.expiryCount > 1 ? 's' : ''} expiring`,
      body:
        input.lang === 'hi'
          ? 'बीमा, PUC या परमिट रिन्यूअल की तारीख चेक करें।'
          : input.lang === 'hinglish'
            ? 'Gaadiyon mein Insurance, PUC ya Permit expiry tarikh check karein.'
            : 'Check Insurance, PUC or Permit expiry dates in Vehicles.',
      tag: `safarbook-expiry-${input.todayYmd}`,
      url: '/vehicles',
    });
    if (ok) {
      markDailyAlertSent('doc_expiry', input.todayYmd);
      sentCount += 1;
    }
  }

  return sentCount;
}

