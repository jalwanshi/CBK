import {DevicePermissions, setupDone} from './DevicePermissions'
import {localAlertsAllowed} from '../lib/notifications'
import {syncPush,pushReady,defaultMinutes} from '../lib/webPush'
import { useEffect, useState, type ReactNode } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { dailySnapshot } from '../lib/backup';
import { readLocal, storeLocal, vaultOwner } from '../lib/localVault';
import { supabase } from '../lib/supabase';
import { syncOfflineQueue } from '../lib/offlineSync';
import { dispatchBrowserNotification, getNotificationStatus } from '../lib/notifications';
import { toISTDateInput, formatDateTimeIST } from '../lib/format';
import { getThreeDayReminderCandidates } from '../lib/paymentService';
import type { BookingWithRelations } from '../types/database';
import { Outlet } from 'react-router-dom';

export const minutes = defaultMinutes;
export async function remind(owner: string, lang: string) {
  if(!localAlertsAllowed()||pushReady(owner))return;
  if (
    !supabase ||
    getNotificationStatus() !== 'granted' ||
    !navigator.onLine ||
    owner !== vaultOwner()
  )
    return;
  const { data, error } = await supabase
    .from('bookings')
    .select('*, payments(*)')
    .eq('booking_status', 'confirmed');
  if (error || vaultOwner() !== owner) return;
  const trips = (data ?? []) as BookingWithRelations[];
  const now = Date.now();
  const delivered = (await readLocal<Record<string, number>>('delivered')) ?? {};
  const chosen = (await readLocal<number[]>('alerts')) ?? minutes;
  for (const b of trips) {
    const wait = (Date.parse(b.start_at) - now) / 60000;
    const min = chosen
      .slice()
      .sort((a, b) => a - b)
      .find((n) => n >= wait);
    if (b.archived_at || !min || wait <= 0 || b.journey_status !== 'not_started') continue;
    const tag = b.id + '/' + b.start_at + '/' + min;
    if (delivered[tag]) continue;
    if (
      await dispatchBrowserNotification({
        title: 'SafarBook',
        body:
          (lang === 'hi'
            ? 'यात्रा शुरू होगी '
            : lang === 'hinglish'
              ? 'Trip shuru hogi '
              : 'Trip starts ') + formatDateTimeIST(b.start_at),
        tag,
        url: '/bookings/' + b.id,
      })
    )
      delivered[tag] = now;
  }
  const due = getThreeDayReminderCandidates(trips, toISTDateInput()).filter(
    ({ booking }) => now - (delivered[booking.id] || 0) >= 259200000,
  );
  if (
    due.length &&
    (await dispatchBrowserNotification({
      title: 'SafarBook',
      body: due.length + (lang === 'hi' ? ' भुगतान बाकी' : ' pending payments'),
      tag: 'payments-due',
      url: '/',
    }))
  )
    due.forEach(({ booking }) => (delivered[booking.id] = now));
  await storeLocal(
    'delivered',
    Object.fromEntries(Object.entries(delivered).filter(([, time]) => now - time < 7776000000)),
    owner,
  );
}
export function OwnerSession({ children }: { children?: ReactNode }) {
  const { lang, t } = usePreferences();
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [issue, error] = useState(''),
    [ready, enable] = useState(false);
  const id = user?.id;
  const [configured,finishSetup]=useState(()=>!!id&&setupDone(id))

  useEffect(() => {
    if (!id) return;
    let active = true;
    async function verify() {
      if (!supabase || !id) return;
      try {
        if (navigator.onLine) {
          const result = await supabase.rpc('app_schema_version');
          if (result.error || result.data !== 4)
            throw new Error(result.error?.message || 'Database v4 required');
          await storeLocal('schema', 4, id).catch(() =>
            window.dispatchEvent(new Event('safarbook:storage-error')),
          );
        } else if ((await readLocal('schema')) !== 4)
          throw new Error('Open SafarBook online once before using offline mode.');
        if (active) enable(true);
      } catch (e) {
        if (active) error((e as Error).message);
      }
    }
    void verify();
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (!ready || !id || !configured) return;
    let retired = false,
      last = 0;
    const storage = () =>
      showToast({
        message:
          lang === 'hi'
            ? 'ऑफलाइन स्टोरेज उपलब्ध नहीं है'
            : 'Local storage unavailable. Check device space.',
        tone: 'danger',
      });
    const resume = async () => {
      if (retired || !navigator.onLine || vaultOwner() !== id) return;
      try {
        const { syncedCount, remaining } = await syncOfflineQueue();
        if (retired) return;
        if (syncedCount) showToast({ message: t.common.save + ' · ' + syncedCount, tone: 'info' });
        if (remaining.length)
          showToast({
            message: remaining[0].error || t.bookingV3.sync.pendingBanner,
            tone: 'danger',
          });
      } catch {
        storage();
      }
      await dailySnapshot().catch(() => {
        if (!retired)
          showToast({ message: t.settings.backupTitle + ' · ' + t.states.retry, tone: 'danger' });
      });
    };
    const tick = () => {
      if (retired || Date.now() - last < 55000 || vaultOwner() !== id) return;
      last = Date.now();
      void remind(id, lang).catch(() => {});
    };
    const start = setTimeout(() => {
      void resume();
      void syncPush(lang).then(tick);
    }, 350);
    const timer = setInterval(tick, 60000);
    window.addEventListener('online', resume);
    window.addEventListener('focus', tick);
    window.addEventListener('safarbook:storage-error', storage);
    return () => {
      retired = true;
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', tick);
      window.removeEventListener('safarbook:storage-error', storage);
    };
  }, [ready, id, lang, t, showToast,configured]);
  if (issue)
    return (
      <main className="grid min-h-dvh place-items-center p-5">
        <section className="sb-section max-w-lg">
          <h2>SafarBook · Database</h2>
          <p role="alert">{issue}</p>
          <p>Check connection and migration 004_reliability.sql.</p>
          <button className="sb-action primary" onClick={() => location.reload()}>
            {t.states.retry}
          </button>
          <button className="sb-action" onClick={() => void signOut()}>
            {t.auth.logout}
          </button>
        </section>
      </main>
    );
  if (!ready)
    return (
      <div role="status" className="grid min-h-dvh place-items-center font-heading">
        {t.auth.checkingSession}
      </div>
    );
  if(id&&!configured)return <DevicePermissions owner={id} onFinish={()=>finishSetup(true)} />
  return children ?? <Outlet />;
}

export function ReminderOptions() {
  const [selected, set] = useState<number[]>(minutes);
  const { lang } = usePreferences();
  useEffect(() => {
    void readLocal<number[]>('alerts')
      .then((x) => set(x ?? minutes))
      .catch(() => {});
  }, []);
  return (
    <section className="sb-section">
      <h2>
        {lang === 'hi'
          ? 'यात्रा से पहले सूचना'
          : lang === 'hinglish'
            ? 'Trip se pehle reminder'
            : 'Departure alerts'}
      </h2>
      <p>
        {lang === 'hi'
          ? 'बैकग्राउंड सूचनाएँ बंद होने पर ऐप खुला रखें।'
          : lang === 'hinglish'
            ? 'Background push ke bina app khuli rakhein.'
            : 'Select reminder times. Keep the app open unless background reminders are connected.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {minutes.map((n) => (
          <button
            key={n}
            aria-pressed={selected.includes(n)}
            className={'sb-action ' + (selected.includes(n) ? 'primary' : '')}
            onClick={async () => {
              const next = selected.includes(n)
                ? selected.filter((m) => m !== n)
                : [...selected, n];
              try {
                await storeLocal('alerts', next);
                set(next);
                window.dispatchEvent(new Event('sb-alerts'));
              } catch {
                window.dispatchEvent(new Event('safarbook:storage-error'));
              }
            }}
          >
            {n >= 60 ? n / 60 + ' h' : n + ' min'}
          </button>
        ))}
      </div>
    </section>
  );
}
