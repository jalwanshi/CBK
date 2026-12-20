import { useCallback, useEffect, useState } from 'react';
import { Icon } from './Icon';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import {
  listOfflineQueue,
  removeOfflineMutation,
  syncOfflineQueue,
  type OfflineQueueItem,
} from '../lib/offlineSync';

/**
 * Displays live offline status, pending queued mutations, and any schedule conflicts
 * discovered during re-sync without ever discarding financial payment records.
 */
export function OfflineSyncBanner({ onSynced }: { onSynced?: () => void }) {
  const { t } = usePreferences();
  const { user, profile } = useAuth();
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [queue, setQueue] = useState<OfflineQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);

  const actor = profile?.full_name || user?.email || null;

  const refreshQueue = useCallback(async () => {
    const items = await listOfflineQueue().catch(() => {
      window.dispatchEvent(new Event('safarbook:storage-error'));
      return [];
    });
    setQueue(items);
  }, []);

  const handleSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await syncOfflineQueue(actor);
      setQueue(res.remaining);
      if (res.syncedCount > 0) {
        onSynced?.();
      }
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }, [actor, onSynced, syncing]);

  useEffect(() => {
    void refreshQueue();
    const onOnline = () => {
      setOnline(true);
      void handleSync();
    };
    const onOffline = () => setOnline(false);
    const onQueueUpdated = () => void refreshQueue();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('safarbook:sync-queue-updated', onQueueUpdated);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('safarbook:sync-queue-updated', onQueueUpdated);
    };
  }, [handleSync, refreshQueue]);

  if (online && queue.length === 0) return null;

  const conflicts = queue.filter((i) => i.status === 'conflict' || i.status === 'failed');
  const pendingCount = queue.length;

  return (
    <div className="space-y-2">
      {!online ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--warning)]">
          <Icon name="wifiOff" size={16} className="shrink-0" />
          <span>{t.bookingV3.sync.offlineNotice}</span>
        </div>
      ) : null}

      {pendingCount > 0 && online ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--info)]/40 bg-[var(--info-soft)] px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-[var(--info)]">
            {pendingCount} {t.bookingV3.sync.pendingBanner}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSync()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-[var(--on-primary)] disabled:opacity-60"
          >
            <Icon name="refresh" size={16} className={syncing ? 'animate-spin' : ''} />
            <span>{t.bookingV3.sync.syncNow}</span>
          </button>
        </div>
      ) : null}

      {conflicts.map((c) => (
        <div
          key={c.id}
          className="space-y-1.5 rounded-2xl border border-[var(--danger)]/45 bg-[var(--danger-soft)] px-3.5 py-3 text-xs text-[var(--danger)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-bold">
                {t.bookingV3.sync.conflictBanner}: {c.summary}
              </p>
              <p>{c.conflictDetails ?? c.error}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (confirm(t.common.delete + '? ' + c.summary))
                  void removeOfflineMutation(c.id).then(setQueue);
              }}
              className="min-h-[36px] shrink-0 rounded-lg border border-[var(--danger)]/40 px-2.5 font-semibold"
            >
              {t.common.delete}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
