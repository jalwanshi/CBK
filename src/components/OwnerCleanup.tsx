import { redactLocalTrip } from '../lib/backup';
import { rememberReview, useReview, portal } from './Access';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { supabase } from '../lib/supabase';
import { clearOwnerVault, invalidateTripReads, locked, vaultOwner } from '../lib/localVault';
import { listOfflineQueue } from '../lib/offlineSync';
import { MEDIA_BUCKET } from '../lib/media';
import { Icon } from './Icon';
import { Modal } from './Modal';

type Review = {
  ticket: string;
  counts: Record<string, number>;
  phrase: string;
  owner: string;
  wait: number;
  bill?: string;
};
type Props = { resumed?: boolean; booking?: string; onRemoved?: () => void };

export function OwnerCleanup({ booking, onRemoved, resumed }: Props) {
  const { user, signInWithGoogle, signOut } = useAuth();
  const { lang } = usePreferences();
  const label = (en: string, hi: string, mix: string) =>
    lang === 'hi' ? hi : lang === 'hinglish' ? mix : en;
  const resetReturn = useReview('reset');
  const again = booking ? resumed : resetReturn;
  useEffect(() => {
    if (again) void submit(false);
  }, [again]);
  const [open, setOpen] = useState(!!again),
    [review, setReview] = useState<Review | null>(null),
    [remaining, tick] = useState(0),
    [typed, type] = useState(''),
    [ack, check] = useState(false),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false),
    [reauth, verify] = useState(false);
  const lock = useRef(false);
  const title = booking
    ? label('Erase booking & history', 'बुकिंग और इतिहास मिटाएँ', 'Booking aur history mitayein')
    : label('Reset my account', 'मेरा खाता रीसेट करें', 'Mera account reset karein');
  const warning = booking
    ? label(
        'Erase this trip, payments, invoices, expenses and corrections permanently. Export required records first. Customer and vehicle stay.',
        'बुकिंग, भुगतान, खर्च, बिल और इतिहास स्थायी रूप से मिटेंगे। पहले बैकअप लें। ग्राहक और गाड़ी सुरक्षित रहेंगे।',
        'Booking, payments, expenses, invoices aur history permanently mit jayegi. Pehle backup lein. Customer aur car rahenge.',
      )
    : label(
        'All business data including profile, invoices, payments, vehicles, customers, trips and history will be erased. Numbering restarts. Your login stays. Export a backup first and close other devices.',
        'प्रोफ़ाइल, बिल, भुगतान, गाड़ियाँ, ग्राहक और पूरा व्यापार इतिहास मिट जाएगा। नंबर फिर से शुरू होंगे। लॉगिन रहेगा। पहले बैकअप लें और अन्य डिवाइस बंद करें।',
        'Profile, bills, payments, vehicles, customers aur saari business history delete hogi. Numbering restart hogi. Login rahega. Pehle backup lein aur doosre devices band karein.',
      );
  const uncertain = label(
    'Check your account online before trying again.',
    'दोबारा प्रयास से पहले खाता जाँचें।',
    'Retry se pehle account check karein.',
  );
  useEffect(() => {
    if (!review) return;
    const end = Date.now() + review.wait * 1000;
    const id = setInterval(() => tick(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(id);
  }, [review]);
  function close() {
    if (lock.current) return;
    setReview(null);
    setOpen(false);
    check(false);
    type('');
    fail('');
    verify(false);
  }
  async function submit(final: boolean) {
    if (lock.current || !user || !supabase) return;
    const db = supabase,
      owner = user.id,
      scope = booking ? 'trip' : 'reset';
    if (
      final &&
      (!review || review.owner !== owner || remaining || !ack || typed !== review.phrase)
    )
      return;
    lock.current = true;
    setBusy(true);
    fail('');
    verify(false);
    try {
      await locked('mutations', async () => {
        if (vaultOwner() !== owner || !navigator.onLine || (await listOfflineQueue()).length)
          throw Error(
            label(
              'Go online and sync pending changes first.',
              'पहले ऑनलाइन आकर बदलाव सिंक करें।',
              'Pehle online aakar pending changes sync karein.',
            ),
          );
        const { data, error } = await db.rpc('owner_cleanup_v8', {
          p_action: final ? scope : 'prepare_' + scope,
          p_booking: booking ?? null,
          p_ticket: final ? review?.ticket : null,
          p_phrase: final ? typed : null,
          p_ack: final && ack,
        });
        if (error) {
          if (error.message.includes('RELOGIN')) {
            verify(true);
            throw Error(
              label(
                'Verify with Google to return to this review.',
                'दोबारा लॉगिन करें और पाँच मिनट में यह स्क्रीन खोलें।',
                'Google se verify karke isi review par lautein.',
              ),
            );
          }
          if (error.message.includes('ACTIVE_TRIP'))
            throw Error(
              label(
                'Finish the active trip first.',
                'पहले चल रही यात्रा पूरी करें।',
                'Pehle active trip finish karein.',
              ),
            );
          throw Error(
            error.code === 'PGRST202'
              ? 'Install 008_owner_reset.sql'
              : error.message + ' · ' + uncertain,
          );
        }
        if (data?.owner !== owner || vaultOwner() !== owner) throw Error(uncertain);
        if (!final) {
          if (!data.ticket || !data.phrase) throw Error(uncertain);
          tick(data.wait);
          setReview(data);
          return;
        }
        if (!data.done) throw Error(uncertain);
        if (booking) {
          await Promise.all([invalidateTripReads(owner), redactLocalTrip(owner, booking)]).catch(
            () => window.alert('Deleted online. Refresh stored copies before going offline.'),
          );
          onRemoved?.();
          return;
        }
        let partial = false;
        try {
          await clearOwnerVault(owner, data.epoch);
        } catch {
          partial = true;
        }
        try {
          const paths = (data.media as string[]).filter(
            (p) => p.startsWith(owner + '/') && !p.includes('..'),
          );
          if (paths.length !== data.media.length) partial = true;
          for (let i = 0; i < paths.length; i += 100) {
            const batch = paths.slice(i, i + 100);
            const result = await db.storage.from(MEDIA_BUCKET).remove(batch);
            if (result.error || result.data?.length !== batch.length) partial = true;
          }
        } catch {
          partial = true;
        }
        if (partial)
          window.alert(
            label(
              'Database reset completed. Check stored images and local device data separately.',
              'डेटाबेस रीसेट हुआ। फ़ोटो और डिवाइस डेटा अलग से जाँचें।',
              'Database reset hua. Images aur device data alag se check karein.',
            ),
          );
        await signOut().catch(() => {});
        window.location.replace('/');
      });
    } catch (e) {
      if (final)
        void portal('error', {
          value: booking
            ? 'Booking cleanup could not be confirmed'
            : 'Account reset could not be confirmed',
        }).catch(() => {});
      setReview(null);
      check(false);
      type('');
      fail(e instanceof Error ? e.message : uncertain);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const launch = (
    <button type="button" className="risk" onClick={() => setOpen(true)}>
      <Icon name="trash" />
      <span>{title}</span>
    </button>
  );
  const panel = (
    <div className="owner-controls" aria-busy={busy}>
      <strong>{user?.email}</strong>
      <p className="risk">{warning}</p>
      {error && <p role="alert">{error}</p>}
      {reauth ? (
        <button
          className="commit"
          onClick={() => {
            if (user) rememberReview(user.id, booking);
            void signInWithGoogle().catch(() => fail(uncertain));
          }}
        >
          {label('Sign in again', 'दोबारा लॉगिन', 'Dobara login')}
        </button>
      ) : review ? (
        <>
          <div className="owner-records">
            {review.bill && <strong>{review.bill}</strong>}
            {Object.entries(review.counts).map(([key, n]) => (
              <p key={key}>
                <span className="capitalize">{key.replaceAll('_', ' ')}</span>
                <b>{n}</b>
              </p>
            ))}
          </div>
          <label className="agree">
            <input type="checkbox" checked={ack} onChange={(e) => check(e.target.checked)} />
            {label(
              'I can erase these records, have saved any required copies and understand this cannot be undone.',
              'मैं समझता हूँ कि इसे वापस नहीं कर सकते।',
              'Main samajhta hoon ki undo nahi hoga.',
            )}
          </label>
          <label>
            {label('Type exactly', 'ठीक यही लिखें', 'Ye likhein')} <strong>{review.phrase}</strong>
            <input
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button
            className="destroy"
            disabled={busy || remaining > 0 || !ack || typed !== review.phrase}
            onClick={() => void submit(true)}
          >
            {title} {remaining > 0 ? ' · ' + remaining + 's' : ''}
          </button>
        </>
      ) : (
        <button disabled={busy} className="commit" onClick={() => void submit(false)}>
          {label('Review affected data', 'प्रभावित डेटा देखें', 'Data review karein')}
        </button>
      )}
      <button disabled={busy} onClick={close}>
        {label('Cancel', 'रद्द करें', 'Cancel')}
      </button>
    </div>
  );
  if (booking) return open ? panel : launch;
  return (
    <section className="owner-controls rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      {launch}
      {open && (
        <Modal open title={title} onClose={close}>
          {panel}
        </Modal>
      )}
    </section>
  );
}
