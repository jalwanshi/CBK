import { useEffect, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { managePush, pushKey, pushSupported, type PushState } from '../lib/webPush';
export function PushSettings() {
  const { lang } = usePreferences();
  const t = (e: string, h: string, m: string) => (lang === 'hi' ? h : lang === 'hinglish' ? m : e);
  const [state, set] = useState<PushState>({ enabled: false });
  const [busy, lock] = useState(false),
    [error, fail] = useState('');
  async function run(action: Parameters<typeof managePush>[0]) {
    lock(true);
    fail('');
    try {
      set(await managePush(action, lang));
    } catch (err) {
      fail(
        err instanceof Error && err.message === 'denied'
          ? t(
              'Allow notifications in device settings.',
              'फोन की सेटिंग में अनुमति दें।',
              'Phone settings mein permission dein.',
            )
          : t(
              'Check internet, installed app and server setup.',
              'इंटरनेट, इंस्टॉल ऐप और सर्वर जाँचें।',
              'Internet, installed app aur server setup check karein.',
            ),
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (!pushKey || !pushSupported()) return;
    void run('status');
    const refresh = () => void run('sync');
    window.addEventListener('sb-alerts', refresh);
    return () => window.removeEventListener('sb-alerts', refresh);
  }, [lang]);
  return (
    <section className="sb-section push-card">
      <h2>{t('Background reminders', 'ऐप बंद होने पर सूचनाएँ', 'Background reminders')}</h2>
      <p>
        {t(
          'Trips, dues and vehicle documents. On iPhone, open from the Home Screen.',
          'यात्रा, बकाया और वाहन दस्तावेज़। iPhone में होम स्क्रीन से खोलें।',
          'Trips, dues aur gaadi ke documents. iPhone par Home Screen se kholein.',
        )}
      </p>
      {!pushKey ? (
        <p>
          {t(
            'Server setup required. In-app reminders still work.',
            'सर्वर सेटअप बाकी है। ऐप में रिमाइंडर उपलब्ध हैं।',
            'Server setup baaki hai. App ke reminders available hain.',
          )}
        </p>
      ) : !pushSupported() ? (
        <p>
          {t(
            'Use a supported HTTPS browser or installed app.',
            'HTTPS ब्राउज़र या इंस्टॉल ऐप से खोलें।',
            'HTTPS browser ya installed app use karein.',
          )}
        </p>
      ) : (
        <>
          <p role="status">
            {state.enabled
              ? state.pending
                ? t(
                    'Test queued. Refresh status in a minute.',
                    'परीक्षण कतार में है। एक मिनट बाद स्थिति देखें।',
                    'Test queued. Ek minute baad status check karein.',
                  )
                : t('Registered on this device', 'इस डिवाइस पर पंजीकृत', 'Is device par registered')
              : t('Off', 'बंद', 'Off')}
          </p>
          {state.enabled && state.ok && (
            <small>
              {t(
                'Last accepted by push service',
                'पुश सेवा की पिछली स्वीकृति',
                'Push service ne accept kiya',
              )}{' '}
              · {new Date(state.ok).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
            </small>
          )}
          <div className="flex flex-wrap gap-2">
            {state.enabled ? (
              <>
                <button
                  className="sb-action primary"
                  disabled={busy || state.pending}
                  onClick={() => run('test')}
                >
                  {t('Test push', 'पुश जाँचें', 'Test push')}
                </button>
                <button className="sb-action" disabled={busy} onClick={() => run('remove')}>
                  {t('Turn off', 'बंद करें', 'Band karein')}
                </button>
              </>
            ) : (
              <button className="sb-action primary" disabled={busy} onClick={() => run('enable')}>
                {t('Enable on this device', 'इस डिवाइस पर चालू करें', 'Is device par chalu karein')}
              </button>
            )}
            <button className="sb-action" disabled={busy} onClick={() => run('sync')}>
              {t('Refresh status', 'स्थिति देखें', 'Status dekhein')}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
