import { useEffect, useRef } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';

/**
 * Registers the VitePWA service worker in prompt mode so users are never
 * interrupted by sudden mid-session reloads; shows an "Update available" toast instead.
 */
export function PwaUpdatePrompt() {
  const { t } = usePreferences();
  const { showToast } = useToast();
  const msgRef = useRef(t.common.updateAvailable);
  const actionRef = useRef(t.common.refreshNow);

  msgRef.current = t.common.updateAvailable;
  actionRef.current = t.common.refreshNow;

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let cancelled = false;

    void import('virtual:pwa-register').then(({ registerSW }) => {
      if (cancelled) return;
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          showToast({
            message: msgRef.current,
            tone: 'info',
            actionLabel: actionRef.current,
            onAction: () => updateSW(true),
            durationMs: 12_000,
          });
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  return null;
}

