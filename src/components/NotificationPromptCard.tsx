import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { usePreferences } from '../context/PreferencesContext';
import {
  dismissNotificationPrompt,
  getNotificationStatus,
  isNotificationPromptDismissed,
  requestNotificationAccess,
  type NotificationStatus,
} from '../lib/notifications';

interface NotificationPromptCardProps {
  onGranted?: () => void;
}

export function NotificationPromptCard({
  onGranted,
}: NotificationPromptCardProps) {
  const { t } = usePreferences();
  const [status, setStatus] = useState<NotificationStatus>(() =>
    getNotificationStatus(),
  );
  const [dismissed, setDismissed] = useState<boolean>(() =>
    isNotificationPromptDismissed(),
  );
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    setStatus(getNotificationStatus());
  }, []);

  if (status !== 'default' || dismissed) {
    return null;
  }

  async function handleEnable() {
    setRequesting(true);
    try {
      const next = await requestNotificationAccess();
      setStatus(next);
      if (next === 'granted') {
        onGranted?.();
      }
    } finally {
      setRequesting(false);
    }
  }

  function handleDismiss() {
    dismissNotificationPrompt();
    setDismissed(true);
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-[var(--card-radius)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-4 sm:flex-row sm:items-center sm:justify-between"
      role="region"
      aria-label={t.settings.notifications.bannerTitle}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--on-accent)]">
          <Icon name="bell" size={18} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-bold text-[var(--text)]">
            {t.settings.notifications.bannerTitle}
          </p>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {t.settings.notifications.bannerDesc}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text-muted)] transition-transform active:scale-[0.98]"
        >
          {t.settings.notifications.notNow}
        </button>
        <button
          type="button"
          disabled={requesting}
          onClick={() => void handleEnable()}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-[var(--on-primary)] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <Icon name="bell" size={16} />
          <span>{t.settings.notifications.enableButton}</span>
        </button>
      </div>
    </section>
  );
}

