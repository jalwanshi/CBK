import { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { Icon } from './Icon';
import { usePreferences } from '../context/PreferencesContext';
import { vaultOwner } from '../lib/localVault';
import {
  getNotificationStatus,
  requestNotificationAccess,
  dismissNotificationPrompt,
  setLocalAlerts,
} from '../lib/notifications';
import { managePush, pushKey, pushSupported } from '../lib/webPush';

const installed = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const iosBrowser = () =>
  !installed() &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const preference = (owner: string) => 'sb.setup.v1.' + owner + (iosBrowser() ? '.browser' : '');
export function setupDone(owner: string) {
  try {
    return localStorage.getItem(preference(owner)) === 'done';
  } catch {
    return false;
  }
}
type Status =
  | 'ask'
  | 'on'
  | 'denied'
  | 'unsupported'
  | 'busy'
  | 'failed'
  | 'local'
  | 'checking'
  | 'install'
  | 'queued';
export function DevicePermissions({ owner, onFinish }: { owner: string; onFinish: () => void }) {
  const { lang } = usePreferences();
  const t = (en: string, hi: string, mix = en) =>
    lang === 'hi' ? hi : lang === 'hinglish' ? mix : en;
  const push = !!pushKey && pushSupported();
  const [notice, notify] = useState<Status>(() => {
    const state = getNotificationStatus();
    if (iosBrowser()) return 'install';
    if (state === 'unsupported' || !window.isSecureContext) return 'unsupported';
    if (state === 'denied') return 'denied';
    return push && state === 'granted' ? 'checking' : 'ask';
  });
  const [gps, locate] = useState<Status>(() =>
    window.isSecureContext && navigator.geolocation ? 'ask' : 'unsupported',
  );
  const [started, setStarted] = useState(false);
  const busy = notice === 'busy' || gps === 'busy';
  // An unanswered OS dialog or a stalled network must not block booking indefinitely.
  useEffect(() => {
    if (!busy) return;
    const timeout = window.setTimeout(() => {
      notify((old) => (old === 'busy' ? 'failed' : old));
      locate((old) => (old === 'busy' ? 'failed' : old));
    }, 20000);
    return () => window.clearTimeout(timeout);
  }, [busy]);
  useEffect(() => {
    let live = true;
    if (notice !== 'checking') return;
    const timer = setTimeout(() => {
      if (live) notify('ask');
    }, 3500);
    void managePush('status', lang)
      .then((s) => {
        if (live) notify(s.enabled ? (s.pending ? 'queued' : 'on') : 'ask');
      })
      .catch(() => {
        if (live) notify('ask');
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [notice, lang]);
  useEffect(() => {
    let live = true;
    if (navigator.permissions?.query && navigator.geolocation && window.isSecureContext)
      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((p) => {
          if (live && p.state !== 'prompt')
            locate((old) => (old === 'ask' ? (p.state === 'granted' ? 'on' : 'denied') : old));
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  async function askNotice() {
    if (busy || vaultOwner() !== owner) return;
    notify('busy');
    setStarted(true);
    try {
      if (push) {
        const result = await managePush('enable', lang);
        notify(result.enabled ? (result.pending ? 'queued' : 'on') : 'failed');
      } else {
        const answer = await requestNotificationAccess();
        notify(answer === 'granted' ? 'local' : answer === 'denied' ? 'denied' : 'ask');
      }
    } catch (e) {
      notify(
        getNotificationStatus() === 'denied'
          ? 'denied'
          : e instanceof Error && e.message === 'dismissed'
            ? 'ask'
            : 'failed',
      );
    }
  }
  function askGps() {
    if (busy || vaultOwner() !== owner) return;
    setStarted(true);
    locate('busy');
    try {
      // Only verify permission. Do not store coordinates or send them to a server.
      navigator.geolocation.getCurrentPosition(
        () => locate('on'),
        (err) => locate(err.code === 1 ? 'denied' : 'failed'),
        { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 },
      );
    } catch {
      locate('failed');
    }
  }
  function done() {
    if (busy || vaultOwner() !== owner) return;
    if (notice !== 'checking') setLocalAlerts(['queued', 'on', 'local'].includes(notice), owner);
    dismissNotificationPrompt();
    try {
      localStorage.setItem(preference(owner), 'done');
    } catch {}
    onFinish();
  }
  const stateText: Record<Status, string> = {
    ask: t('Allow', 'अनुमति दें', 'Allow'),
    checking: t('Checking…', 'जाँच रहे हैं…', 'Check ho raha hai…'),
    busy: t('Please wait…', 'कृपया प्रतीक्षा करें', 'Please wait…'),
    queued: t('Enabled · Test queued', 'चालू · टेस्ट भेजा जाएगा', 'On · Test queued'),
    on: t('Allowed', 'अनुमति मिली', 'Allowed'),
    denied: t(
      'Blocked in device settings',
      'डिवाइस सेटिंग में बंद है',
      'Device settings mein blocked hai',
    ),
    local: t('On while app is open', 'ऐप खुलने पर चालू', 'App khulne par on'),
    unsupported: t(
      'Unavailable in this browser',
      'इस ब्राउज़र में उपलब्ध नहीं',
      'Is browser mein available nahi',
    ),
    failed: t('Try again', 'फिर कोशिश करें', 'Retry'),
    install: t(
      'Safari → Share → Add to Home Screen. Open the app from its icon.',
      'Safari → शेयर → होम स्क्रीन पर जोड़ें। फिर आइकन से खोलें।',
      'Safari → Share → Add to Home Screen. Phir icon se app kholein.',
    ),
  };
  function card(
    type: 'bell' | 'mapPin',
    title: string,
    body: string,
    status: Status,
    action: () => void,
  ) {
    const ok = ['on', 'queued', 'local'].includes(status);
    return (
      <section className="sb-section" data-permission={type}>
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--radius-md)] bg-[var(--panel)] text-[var(--sb-gold)]">
            <Icon name={type} />
          </span>
          <div className="min-w-0 flex-1">
            <h2>{title}</h2>
            <p className="mt-1">{body}</p>
          </div>
        </div>
        {status === 'failed' && (
          <p role="alert">
            {type === 'bell'
              ? t(
                  'Check your connection and retry.',
                  'इंटरनेट जाँचकर फिर कोशिश करें।',
                  'Internet check karke retry karein.',
                )
              : t(
                  'Could not get a location. Check GPS.',
                  'लोकेशन नहीं मिली। GPS जाँचें।',
                  'Location nahi mili. GPS check karein.',
                )}
          </p>
        )}
        {status === 'ask' || status === 'failed' ? (
          <button
            type="button"
            disabled={busy}
            onClick={action}
            aria-label={stateText[status] + ' · ' + title}
            className="sb-action w-full gap-2 disabled:opacity-50"
          >
            {stateText[status]}
            <Icon name="arrowRight" size={16} />
          </button>
        ) : (
          <div
            role="status"
            className={
              'flex items-center gap-2 text-sm font-semibold ' +
              (ok ? 'text-[var(--success)]' : 'text-[var(--text-muted)]')
            }
          >
            <Icon name={ok ? 'checkCircle' : 'info'} size={18} />
            {stateText[status]}
          </div>
        )}
      </section>
    );
  }
  return (
    <main
      className="h-dvh overflow-y-auto overscroll-contain bg-[var(--bg)] px-4 text-[var(--text)]"
      data-testid="device-permissions"
      style={{
        paddingTop: 'max(env(safe-area-inset-top),20px)',
        paddingBottom: 'max(env(safe-area-inset-bottom),24px)',
      }}
    >
      <div className="mx-auto grid w-full max-w-md gap-4 motion-safe:animate-[sb-in_220ms_ease-out]">
        <div className="flex items-center justify-between gap-3">
          <BrandLogo className="h-7 w-auto" />
          <button
            type="button"
            disabled={busy}
            onClick={done}
            className="min-h-11 px-2 text-sm font-bold disabled:opacity-50"
          >
            {t('Skip', 'छोड़ें', 'Skip')}
          </button>
        </div>
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight">
            {t('Set up this device', 'डिवाइस सेट करें', 'Device setup')}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {t(
              'Both permissions are optional. You can keep booking without them.',
              'दोनों अनुमतियाँ आपकी मर्ज़ी पर हैं। इनके बिना भी बुकिंग कर सकते हैं।',
              'Dono optional hain. Bina permission ke bhi booking kar sakte hain.',
            )}
          </p>
        </div>
        {card(
          'bell',
          t('Notifications', 'सूचनाएँ'),
          push
            ? t(
                'Get trip, payment and vehicle reminders even when the app is closed.',
                'ऐप बंद हो तब भी यात्रा, भुगतान और गाड़ी के रिमाइंडर पाएँ।',
                'App band ho tab bhi trip, payment aur gaadi ke reminders paayein.',
              )
            : t(
                'Get reminders while using the app.',
                'ऐप इस्तेमाल करते समय रिमाइंडर पाएँ।',
                'App khuli ho tab reminders paayein.',
              ),
          notice,
          askNotice,
        )}
        {card(
          'mapPin',
          t('Location', 'लोकेशन'),
          t(
            'Check your location once for map pickup. No background tracking.',
            'मैप पर पिकअप के लिए अभी एक बार लोकेशन जाँचें। बैकग्राउंड ट्रैकिंग नहीं होगी।',
            'Map pickup ke liye abhi ek baar location check karein. Background tracking nahi hogi.',
          ),
          gps,
          askGps,
        )}
        <button
          type="button"
          className="sb-action primary w-full gap-2 disabled:opacity-50"
          onClick={done}
          disabled={busy}
        >
          {busy
            ? t('Please wait…', 'कृपया प्रतीक्षा करें')
            : started
              ? t('Continue', 'आगे बढ़ें', 'Aage badhein')
              : t(
                  'Continue with current choices',
                  'इन विकल्पों के साथ आगे बढ़ें',
                  'In choices ke saath aage badhein',
                )}
          <Icon name="arrowRight" size={18} />
        </button>
        <p className="text-center text-xs leading-relaxed text-[var(--text-muted)]">
          {t(
            'You can change permissions later in your device settings.',
            'अनुमतियाँ बाद में डिवाइस सेटिंग से बदल सकते हैं।',
            'Permissions baad mein device settings se badal sakte hain.',
          )}
        </p>
      </div>
    </main>
  );
}
