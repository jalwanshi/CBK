import { workspaceCopy } from '../i18n/translations';
import {SettingsAccess} from '../components/Access';
import {OwnerCleanup} from '../components/OwnerCleanup'
import {version} from '../../package.json'
import {PushSettings} from '../components/PushSettings'
import {ReminderOptions} from '../components/OwnerSession'
import {BackupPanel} from '../components/BackupPanel';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import {
  ChevronRightIcon,
  LogoutIcon,
  RouteIcon,
  UserIcon,
} from '../components/Icons';
import { Page } from '../components/Page';
import { PreferenceButtons } from '../components/PreferenceButtons';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import {
  ALL_TABLES as BACKUP_TABLES,
  downloadCsvFile,
  rowsToCsv,
  type BackupTableName,
} from '../lib/csvExport';
import { toISTDateInput } from '../lib/format';
import {
  dispatchBrowserNotification,
  getNotificationStatus,
  requestNotificationAccess,
  type NotificationStatus,
} from '../lib/notifications';
import { supabase } from '../lib/supabase';

export function SettingsPage() {
  const { signOut } = useAuth();
  const { t,lang } = usePreferences();
  const navigate = useNavigate();

  const [downloadingTable, setDownloadingTable] = useState<
    BackupTableName | 'all' | null
  >(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [legalSheet, setLegalSheet] = useState<'terms' | 'privacy' | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() =>
    getNotificationStatus(),
  );
  const [requestingNotif, setRequestingNotif] = useState(false);

  async function handleEnableNotifications() {
    setRequestingNotif(true);
    try {
      const next = await requestNotificationAccess();
      setNotifStatus(next);
      if (next === 'granted') {
        await dispatchBrowserNotification({
          title: t.settings.notifications.testTitle,
          body: t.settings.notifications.testBody,
          tag: 'safarbook-enabled',
          url: '/',
        });
      }
    } finally {
      setRequestingNotif(false);
    }
  }

  async function handleSendTestAlert() {
    await dispatchBrowserNotification({
      title: t.settings.notifications.testTitle,
      body: t.settings.notifications.testBody,
      tag: 'safarbook-test',
      url: '/',
    });
  }

  async function fetchAndDownloadTable(table: BackupTableName): Promise<number> {
    if (!supabase||!navigator.onLine) throw new Error('Connect to export fresh records.');
    const { data, error } = await supabase.from(table).select('*');
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = (data ?? []) as Record<string, unknown>[];
    const csv = rowsToCsv(table, rows);
    const filename = `safarbook-${table}-${toISTDateInput()}.csv`;
    downloadCsvFile(filename, csv);
    return rows.length;
  }

  async function handleDownloadOne(table: BackupTableName) {
    setBackupError(null);
    setBackupNotice(null);
    setDownloadingTable(table);
    try {
      const count = await fetchAndDownloadTable(table);
      setBackupNotice(
        t.settings.downloadedMessage
          .replace('{table}', (t.settings.tables as Record<string,string>)[table]??table.replaceAll('_',' '))
          .replace('{count}', String(count)),
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloadingTable(null);
    }
  }

  async function handleDownloadAll() {
    setBackupError(null);
    setBackupNotice(null);
    setDownloadingTable('all');
    try {
      let totalRows = 0;
      for (const table of BACKUP_TABLES) {
        totalRows += await fetchAndDownloadTable(table);
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
      setBackupNotice(
        t.settings.downloadedMessage
          .replace('{table}', t.settings.downloadAllButton)
          .replace('{count}', String(totalRows)),
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloadingTable(null);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <Page title={t.settings.title} subtitle={t.settings.subtitle} backTo="/more" className="preferences52">
<nav className="jump52" aria-label={t.settings.title}>
{([['security','shield','MPIN'],['reminders','bell',workspaceCopy[lang].alerts],['display','language',workspaceCopy[lang].display],['backup','download',workspaceCopy[lang].backup]] as const).map(([key,icon,label])=>
<button type="button" key={key} onClick={()=>{const el=document.getElementById('pref-'+key);el?.focus({preventScroll:true});el?.scrollIntoView({block:'start'})}}><Icon name={icon}/>{label}</button>)}
</nav>
<div tabIndex={-1} id="pref-security"><SettingsAccess/></div>
      <div tabIndex={-1} id="pref-reminders" data-testid="background-settings" className="rounded-[var(--card-radius)] border-2 border-[var(--accent)] overflow-hidden"><PushSettings/></div>
      {/* Language & Theme */}
      <section tabIndex={-1} id="pref-display"
        className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="text-sm font-semibold text-[var(--text)]">
          {t.settings.preferencesTitle}
        </h2>
        <PreferenceButtons layout="sidebar" />
      </section>

      {/* Trip & Payment Notifications */}
      <section
        className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Icon name="bell" size={18} className="text-[var(--accent)]" />
              <span>{t.settings.notifications.title}</span>
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {t.settings.notifications.desc}
            </p>
          </div>
          {notifStatus === 'granted' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-xs font-bold text-[var(--success)]">
              <Icon name="check" size={16} />
              <span>{t.settings.notifications.enabledBadge}</span>
            </span>
          ) : null}
        </div>

        {notifStatus === 'unsupported' ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            {t.settings.notifications.unsupportedHint}
          </p>
        ) : notifStatus === 'denied' ? (
          <p className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--warning)]">
            {t.settings.notifications.deniedHint}
          </p>
        ) : notifStatus === 'granted' ? (
          <button
            type="button"
            onClick={() => void handleSendTestAlert()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)]"
          >
            <Icon name="bell" size={16} />
            <span>{t.settings.notifications.testButton}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={requestingNotif}
            onClick={() => void handleEnableNotifications()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            <Icon name="bell" size={16} />
            <span>{t.settings.notifications.enableButton}</span>
          </button>
        )}
      </section>

      {/* Routes & Profile */}
      <section
        className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="text-sm font-semibold text-[var(--text)]">
          {t.settings.shortcutsTitle}
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link
            to="/routes"
            className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 transition-colors hover:border-[var(--accent)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)]">
                <RouteIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-sm leading-snug font-bold text-[var(--text)]">
                  {t.settings.manageRoutesButton}
                </p>
                <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                  {t.settings.manageRoutesDesc}
                </p>
              </div>
            </div>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          </Link>

          <Link
            to="/profile"
            className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 transition-colors hover:border-[var(--accent)]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)]">
                <UserIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-sm leading-snug font-bold text-[var(--text)]">
                  {t.settings.editProfileButton}
                </p>
                <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                  {t.settings.editProfileDesc}
                </p>
              </div>
            </div>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          </Link>
        </div>
      </section>

      <ReminderOptions/>
      <div tabIndex={-1} id="pref-backup"><BackupPanel/></div>
      <OwnerCleanup/>
      {/* CSV Backup Download */}
      <section
        className="space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--text)]">
              {t.settings.backupTitle}
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {t.settings.backupDescription}
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingTable !== null}
            onClick={() => void handleDownloadAll()}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {downloadingTable === 'all'
              ? t.settings.downloadingLabel
              : t.settings.downloadAllButton}
          </button>
        </div>

        {backupError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            {backupError}
          </div>
        ) : null}

        {backupNotice ? (
          <div
            role="status"
            className="rounded-xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--success)]"
          >
            {backupNotice}
          </div>
        ) : null}

        <div className="grid gap-2.5 sm:grid-cols-2">
          {BACKUP_TABLES.map((table) => {
            const busy = downloadingTable === table || downloadingTable === 'all';
            return (
              <div
                key={table}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm leading-snug font-semibold text-[var(--text)]">
                    {(t.settings.tables as Record<string,string>)[table]??table.replaceAll('_',' ')}
                  </p>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    {table}.csv
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDownloadOne(table)}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-60"
                >
                  {downloadingTable === table
                    ? t.settings.downloadingLabel
                    : t.settings.downloadCsvButton}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Privacy & Terms */}
      <section
        className="space-y-2 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setLegalSheet('privacy')}
            className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 text-sm font-semibold text-[var(--text)]"
          >
            <span className="flex items-center gap-2">
              <Icon name="shield" size={18} className="text-[var(--accent)]" />
              <span>{t.auth.privacyLink}</span>
            </span>
            <ChevronRightIcon className="h-4 w-4 text-[var(--accent)]" />
          </button>
          <button
            type="button"
            onClick={() => setLegalSheet('terms')}
            className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 text-sm font-semibold text-[var(--text)]"
          >
            <span className="flex items-center gap-2">
              <Icon name="receipt" size={18} className="text-[var(--accent)]" />
              <span>{t.auth.termsLink}</span>
            </span>
            <ChevronRightIcon className="h-4 w-4 text-[var(--accent)]" />
          </button>
        </div>
      </section>

      <p className="text-center text-xs opacity-75">SafarBook v{version}</p>
      {/* Logout */}
      <section
        className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="mb-3 text-sm font-semibold text-[var(--text)]">
          {t.settings.logoutTitle}
        </h2>
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 text-sm font-semibold text-[var(--danger)] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <LogoutIcon className="h-5 w-5" />
          <span>{loggingOut ? t.auth.loggingOut : t.auth.logout}</span>
        </button>
      </section>

      <BottomSheet
        open={legalSheet !== null}
        title={legalSheet === 'terms' ? t.auth.termsLink : t.auth.privacyLink}
        onClose={() => setLegalSheet(null)}
        size="sm"
      >
        <p className="text-body leading-relaxed text-[var(--text-muted)]">
          {legalSheet === 'terms' ? t.auth.termsBody : t.auth.privacyBody}
        </p>
      </BottomSheet>
    </Page>
  );
}

