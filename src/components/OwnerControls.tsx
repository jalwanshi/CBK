import { redactLocalTrip } from '../lib/backup';
import { rememberReview, useReview } from './Access';
import { OwnerCleanup } from './OwnerCleanup';
import { lifecycle } from '../i18n/translations';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { mobileText } from '../i18n/translations';
import { bookingTotal, bookingBalance, bookingReceived } from '../lib/customerBalance';
import { formatINR, formatDateDDMMYYYY } from '../lib/format';
import { supabase } from '../lib/supabase';
import { invalidateTripReads } from '../lib/localVault';
import { listOfflineQueue } from '../lib/offlineSync';
import type {
  BookingWithRelations,
  BillStatus,
  AdjustmentType,
  ExpenseType,
} from '../types/database';
import { Modal } from './Modal';
import { Icon } from './Icon';
type Preview = {
  booking: BookingWithRelations;
  payments: NonNullable<BookingWithRelations['payments']>;
  expenses: { amount: number; type: ExpenseType; spent_on: string }[];
  bills: {
    id: string;
    invoice_kind: string;
    audit_log?: { action: string }[];
    bill_number: string;
    status: BillStatus;
    total_amount: number;
  }[];
  adjustments: { amount: number; adjustment_type: AdjustmentType }[];
  revision: string;
  reference: string;
  fresh: boolean;
  blocked: 'issued' | 'ongoing' | 'pending' | 'linked' | null;
};
type Change = 'void' | 'archive' | 'restore' | 'delete';
type Props = {
  booking: BookingWithRelations | null;
  onClose: () => void;
  onCancelInstead: () => void;
  onChange: (action: Change) => void;
};
export function OwnerControls(props: Props) {
  return props.booking ? (
    <Manage key={props.booking.id} {...props} booking={props.booking} />
  ) : null;
}
function Manage({
  booking: b,
  onClose,
  onChange,
  onCancelInstead,
}: Props & { booking: BookingWithRelations }) {
  const { t, lang } = usePreferences();
  const s = mobileText(lang);
  const { user, signInWithGoogle } = useAuth();
  const [reviewOnly, setReviewOnly] = useState(false);
  const [stage, setStage] = useState<'menu' | 'archive' | 'review' | 'final'>('menu');
  const [v, preview] = useState<Preview | null>(null),
    [reason, why] = useState(''),
    [agree, ack] = useState(false),
    [typed, type] = useState(''),
    [token, ticket] = useState('');
  const [error, fail] = useState(''),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.closest('.sheet-body')?.scrollTo(0, 0);
    panel.current?.focus({ preventScroll: true });
  }, [stage]);
  const resume = useReview('trip');
  useEffect(() => {
    if (resume) void run('preview');
  }, [resume]);
  const words = lifecycle(lang);
  const early = v?.bills.find(
    (x) =>
      x.invoice_kind === 'final' &&
      x.status === 'finalized' &&
      ['confirmed', 'ongoing'].includes(v.booking.status) &&
      !v.booking.actual_return_at,
  );
  const canPurge =
    v?.booking.status === 'completed' ||
    (!!v &&
      v.bills.length === 1 &&
      !v.payments.length &&
      !v.expenses.length &&
      !v.adjustments.length &&
      ['confirmed', 'cancelled'].includes(v.booking.status) &&
      !v.booking.actual_start_at &&
      !v.booking.actual_return_at &&
      v.bills[0].status === 'cancelled' &&
      v.bills[0].invoice_kind === 'final' &&
      v.bills[0].audit_log?.some((x) => x.action === 'void_early_invoice'));
  const mode = b.archived_at ? 'restore' : 'archive';
  const close = () => {
    if (!lock.current) onClose();
  };
  function reset() {
    setStage('menu');
    setReviewOnly(false);
    fail('');
    preview(null);
    ticket('');
    type('');
    why('');
    ack(false);
  }
  async function run(action: Change | 'preview' | 'prepare' | 'verify') {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    fail('');
    try {
      if (!supabase || !user || !navigator.onLine) throw new Error(s('unavailable'));
      if (action === 'verify') {
        rememberReview(user.id, b.id);
        await signInWithGoogle();
        return;
      }
      if (action !== 'archive' && action !== 'restore') {
        const queue = await listOfflineQueue();
        if (
          queue.some((item) => {
            const p = item.payload as { bookingId?: string; editId?: string; booking_id?: string };
            return [p.bookingId, p.editId, p.booking_id].includes(b.id);
          })
        )
          throw new Error(s('pending'));
      }
      if (action === 'void' && early && v) {
        const number = typed.trim();
        if (number !== early.bill_number || reason.trim().length < 5 || reason.length > 300)
          throw Error(words.number + ' ' + words.reason);
        const { data, error } = await supabase.rpc('void_early_invoice_v7', {
          p_booking: b.id,
          p_bill: early.id,
          p_number: number,
          p_reason: reason,
          p_revision: v.revision,
        });
        if (error || data !== early.id) throw Error(error?.message || s('uncertain'));
        await invalidateTripReads(user.id);
        onChange('void');
        return;
      }
      const { data, error: e } = await supabase.rpc('booking_controls_v5', {
        p_booking: b.id,
        p_action: action,
        p_revision: v?.revision ?? null,
        p_reason: reason || null,
        p_token: token || null,
        p_reference: typed.trim() || null,
      });
      if (e) {
        if (
          /Reauthenticate|Review changed|Review expired|Protected booking|Wrong booking/.test(
            e.message,
          )
        ) {
          reset();
          throw new Error(s('reload'));
        }
        throw new Error(
          action === 'preview' || e.code === 'PGRST202' ? s('unavailable') : s('uncertain'),
        );
      }
      if (action === 'preview') {
        if (data?.booking?.id !== b.id || data?.booking?.owner_id !== user.id || !data.revision)
          throw new Error(s('unavailable'));
        preview(data);
        setStage('review');
      } else if (action === 'prepare') {
        if (!data?.token) throw new Error(s('reload'));
        ticket(data.token);
        setStage('final');
      } else {
        if (data?.result !== action || data?.id !== b.id) throw new Error(s('uncertain'));
        if (action === 'delete')
          await Promise.all([invalidateTripReads(user.id), redactLocalTrip(user.id, b.id)]).catch(
            () => window.dispatchEvent(new Event('safarbook:storage-error')),
          );
        onChange(action);
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : s('uncertain'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const current = v ? { ...v.booking, payments: v.payments } : b;
  return (
    <Modal
      open
      title={s(
        stage === 'menu'
          ? 'manage'
          : stage === 'archive'
            ? mode
            : stage === 'review'
              ? 'review'
              : 'remove',
      )}
      onClose={close}
    >
      <div className="owner-controls" ref={panel} tabIndex={-1} aria-busy={busy}>
        <strong>
          {v?.reference || b.booking_number || b.id} · {formatDateDDMMYYYY(current.start_at)}
        </strong>
        <p>
          {current.pickup} → {current.drop_place} · {b.customer?.name}
        </p>
        {stage === 'menu' && (
          <>
            {['confirmed', 'ongoing'].includes(b.status) && (
              <button
                disabled={busy}
                onClick={() => {
                  setReviewOnly(true);
                  void run('preview');
                }}
              >
                <Icon name="bills" />
                {words.review}
              </button>
            )}
            {b.status !== 'cancelled' && b.status !== 'completed' && (
              <button disabled={busy} onClick={onCancelInstead}>
                <Icon name="x" />
                <span>
                  {t.bookings.detail.cancelBookingButton}
                  <small>{s('cancelledHint')}</small>
                </span>
              </button>
            )}
            {mode === 'archive' && !['completed', 'cancelled'].includes(b.status) ? (
              <p>{words.archive}</p>
            ) : (
              <button disabled={busy} onClick={() => setStage('archive')}>
                <Icon name={mode} />
                <span>
                  {s(mode)}
                  <small>{s(mode === 'archive' ? 'archiveHint' : 'restoreHint')}</small>
                </span>
              </button>
            )}
            <button disabled={busy} className="risk" onClick={() => run('preview')}>
              <Icon name="trash" />
              <span>
                {s('remove')}
                <small>{s('review')}</small>
              </span>
            </button>
          </>
        )}
        {stage === 'archive' && (
          <>
            <p>{s(mode === 'archive' ? 'archiveHint' : 'restoreHint')}</p>
            <button className="commit" disabled={busy} onClick={() => run(mode)}>
              {s(mode)}
            </button>
          </>
        )}
        {v && (
          <>
            <div className="owner-finance">
              <p>
                {s('bill')} <b>{formatINR(bookingTotal(current))}</b>
              </p>
              <p>
                {s('received')} <b>{formatINR(bookingReceived(current))}</b>
              </p>
              <p>
                {s('balance')} <b>{formatINR(bookingBalance(current))}</b>
              </p>
            </div>
            {stage === 'review' && (
              <>
                <div className="owner-records">
                  <b>
                    {s('payments')} ({v.payments.length})
                  </b>
                  {v.payments.map((p, i) => (
                    <p key={i}>
                      {[
                        p.receipt_number,
                        p.category && t.bookingV3.paymentCategories[p.category],
                        t.bookings.paymentModes[p.mode],
                        p.transaction_status && s(p.transaction_status),
                        p.paid_on && formatDateDDMMYYYY(p.paid_on),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      <b>{formatINR(Number(p.amount))}</b>
                    </p>
                  ))}
                  <b>
                    {s('expenses')} ({v.expenses.length})
                  </b>
                  {v.expenses.map((e, i) => (
                    <p key={i}>
                      {t.accounts.types[e.type] ?? e.type} · {formatDateDDMMYYYY(e.spent_on)}
                      <b>{formatINR(Number(e.amount))}</b>
                    </p>
                  ))}
                  <b>
                    {s('documents')} ({v.bills.length})
                  </b>
                  {v.bills.map((e, i) => (
                    <p key={i}>
                      {e.bill_number} · {s(e.status) ?? e.status}
                      <b>{formatINR(Number(e.total_amount))}</b>
                    </p>
                  ))}
                  <b>
                    {s('adjustments')} ({v.adjustments.length})
                  </b>
                  {v.adjustments.map((e, i) => (
                    <p key={i}>
                      {s(e.adjustment_type) ?? e.adjustment_type}
                      <b>{formatINR(Number(e.amount))}</b>
                    </p>
                  ))}
                </div>
                {early && (
                  <>
                    <p>{words.end}</p>
                    {Number(early.total_amount) !== bookingTotal(current) && (
                      <p role="alert">{words.gap}</p>
                    )}
                    {v.fresh ? (
                      <>
                        <label>
                          {words.reason}
                          <input
                            maxLength={300}
                            value={reason}
                            onChange={(e) => why(e.target.value)}
                          />
                        </label>
                        <label>
                          {words.number}
                          <input
                            autoComplete="off"
                            placeholder={early.bill_number}
                            value={typed}
                            onChange={(e) => type(e.target.value)}
                          />
                        </label>
                      </>
                    ) : (
                      <p>{s('verify')}</p>
                    )}
                    <button
                      className="commit"
                      disabled={
                        busy ||
                        (v.fresh &&
                          (typed.trim() !== early.bill_number || reason.trim().length < 5))
                      }
                      onClick={() => run(v.fresh ? 'void' : 'verify')}
                    >
                      {v.fresh ? words.void + ' · ' + early.bill_number : s('google')}
                    </button>
                  </>
                )}
                {canPurge && (
                  <OwnerCleanup
                    resumed={resume}
                    booking={b.id}
                    onRemoved={() => onChange('delete')}
                  />
                )}
                {early || reviewOnly || canPurge ? null : v.blocked ? (
                  <p role="alert">{s(v.blocked)}</p>
                ) : !v.fresh ? (
                  <>
                    <p>{s('verify')}</p>
                    <button disabled={busy} className="commit" onClick={() => run('verify')}>
                      {s('google')}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="risk">{s('warn')}</p>
                    <label>
                      {s('reason')}
                      <select value={reason} onChange={(e) => why(e.target.value)}>
                        <option value="">—</option>
                        <option value="test">{s('test')}</option>
                        <option value="mistake">{s('mistake')}</option>
                      </select>
                    </label>
                    <label className="agree">
                      <input
                        type="checkbox"
                        checked={agree}
                        onChange={(e) => ack(e.target.checked)}
                      />
                      {s('term')}
                    </label>
                    <button
                      className="commit"
                      disabled={busy || !agree || !reason}
                      onClick={() => run('prepare')}
                    >
                      {s('next')}
                    </button>
                  </>
                )}
              </>
            )}
            {stage === 'final' && (
              <>
                <p className="risk">{s('warn')}</p>
                <label>
                  {s('type')} <strong>{v.reference}</strong>
                  <input autoComplete="off" value={typed} onChange={(e) => type(e.target.value)} />
                </label>
                <button
                  disabled={busy || typed.trim() !== v.reference || !token}
                  className="destroy"
                  onClick={() => run('delete')}
                >
                  <Icon name="trash" />
                  {s('remove')}
                </button>
              </>
            )}
          </>
        )}
        {busy && <p role="status">{t.states.loading}</p>}
        {error && <p role="alert">{error}</p>}
        {stage !== 'menu' && (
          <button disabled={busy} onClick={reset}>
            <Icon name="arrowLeft" />
            {s('manage')}
          </button>
        )}
      </div>
    </Modal>
  );
}
