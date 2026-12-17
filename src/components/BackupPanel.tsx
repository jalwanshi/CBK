import { useEffect, useState } from 'react';
import { exportSnapshot, history, protect, restoreSnapshot, unprotect } from '../lib/backup';
import { readLocal } from '../lib/localVault';
import { usePreferences } from '../context/PreferencesContext';
import { listOfflineQueue } from '../lib/offlineSync';
export function BackupPanel() {
  const { lang } = usePreferences();
  const [pass, password] = useState(''),
    [busy, setBusy] = useState(false),
    [msg, status] = useState(''),
    [days, setDays] = useState<string[]>([]),
    [day, select] = useState('');
  const l =
    lang === 'hi'
      ? [
          'सुरक्षित बैकअप',
          'पासवर्ड • कम से कम 10 अक्षर',
          'आज का डेटा और फ़ोटो',
          'डाउनलोड',
          'रिस्टोर',
          'केवल गायब रिकॉर्ड जोड़ें? मौजूदा रिकॉर्ड नहीं बदलेंगे।',
          'रोज़ का स्थानीय बैकअप • पिछली 7 कॉपी, बिना फ़ोटो',
          'पहले ऑफलाइन बदलाव सिंक करें।',
          'फ़ाइल और पासवर्ड सुरक्षित रखें।',
          'डेटा सेव हुआ',
          'मीडिया छोड़ा गया',
        ]
      : lang === 'hinglish'
        ? [
            'Secure backup',
            'Password • minimum 10 characters',
            'Latest data aur photos',
            'Download',
            'Restore',
            'Sirf missing records add karein? Existing records same rahenge.',
            'Daily local backup • last 7 copies, photos ke bina',
            'Pehle offline changes sync karein.',
            'File aur password safe rakhein.',
            'Records saved',
            'Media skipped',
          ]
        : [
            'Encrypted backup',
            'Password • at least 10 characters',
            'Latest records and photos',
            'Download',
            'Restore',
            'Add missing records? Existing records will be kept.',
            'Daily local backup • last 7 copies, without photos',
            'Sync pending changes first.',
            'Keep the file and password safe.',
            'Records saved',
            'Media skipped',
          ];
  useEffect(() => {
    const refresh = () =>
      void history()
        .then(setDays)
        .catch(() => {});
    refresh();
    window.addEventListener('safarbook:backup', refresh);
    return () => window.removeEventListener('safarbook:backup', refresh);
  }, []);
  async function run(file?: File) {
    if (busy || pass.length < 10) return;
    setBusy(true);
    status('');
    try {
      if ((await listOfflineQueue()).length) throw new Error(l[7]);
      if (file) {
        const data = await unprotect(await file.text(), pass);
        if (!confirm(data.date + ' · ' + l[5])) return;
        const result = await restoreSnapshot(data);
        status(l[9] + ' ' + result.data + ' · ' + l[10] + ' ' + result.skipped);
      } else {
        const data = day ? await readLocal('copy/' + day) : await exportSnapshot();
        if (!data) throw new Error('Backup unavailable');
        const url = URL.createObjectURL(
          new Blob([await protect(data, pass)], { type: 'application/json' }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = 'SafarBook-' + (day || new Date().toISOString().slice(0, 10)) + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        status(l[8]);
      }
      password('');
    } catch (e) {
      status(
        (e as Error).name === 'OperationError'
          ? 'Incorrect password or damaged file'
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="sb-section">
      <h2>{l[0]}</h2>
      <p>{l[6]}</p>
      <select aria-label={l[0]} value={day} onChange={(e) => select(e.target.value)}>
        <option value="">{l[2]}</option>
        {days.map((d) => (
          <option key={d}>{d}</option>
        ))}
      </select>
      <input
        type="password"
        autoComplete="new-password"
        placeholder={l[1]}
        aria-label={l[1]}
        value={pass}
        onChange={(e) => password(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <button
          disabled={busy || pass.length < 10}
          className="sb-action primary"
          onClick={() => void run()}
        >
          {busy ? '…' : l[3]}
        </button>
        <label className="sb-action cursor-pointer focus-within:ring-2">
          {l[4]}
          <input
            className="sr-only"
            type="file"
            accept=".json"
            disabled={busy || pass.length < 10}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void run(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
