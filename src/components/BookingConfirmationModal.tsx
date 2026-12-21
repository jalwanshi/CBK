import { supabase } from '../lib/supabase';
import { bookingFinance } from '../lib/customerBalance';
import { mobileText } from '../i18n/translations';

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { m, useReducedMotion } from 'motion/react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { buildWhatsAppUrl } from '../lib/billLinks';
import { formatTripDateSpan } from '../lib/dateRangeIst';
import { formatDateDDMMYYYY, formatINR } from '../lib/format';
import { buildBookingConfirmationText } from '../lib/paymentService';
import type { BookingWithRelations } from '../types/database';

export interface ConfirmedBookingSummaryData {
  booking: BookingWithRelations;
  bookingNumber: string;
  businessName: string;
  scheduleLabel: string;
  stopsText?: string;
  totalFare: number;
  bookingFee: number;
  adjustableAdvancePaid: number;
  bookingFeePaid: number;
  totalReceived: number;
  balanceDue: number;
  isDraft: boolean;
  celebrate?: boolean;
  edited?: boolean;
  isOfflineQueued?: boolean;
  hideViewBooking?: boolean;
  receiptUrl?: string | null;
  onResolveReceiptUrl?: () => Promise<string | null>;
}

/**
 * Displays the Booking Confirmation + Advance / Booking Fee Receipt modal immediately
 * after saving/confirming a booking (never showing a completed journey final invoice here).
 */
export function BookingConfirmationModal({
  data,
  onClose,
}: {
  data: ConfirmedBookingSummaryData | null;
  onClose: () => void;
}) {
  const { t, lang } = usePreferences();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();
  const [result, setResult] = useState<{
    source: ConfirmedBookingSummaryData;
    url: string;
    money: ReturnType<typeof bookingFinance>;
  } | null>(null);
  const [failed, fail] = useState(false);
  const [manual, setManual] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setManual('');
    setResult(null);
    fail(false);
    if (!data || data.isDraft || data.isOfflineQueued) return;
    const source = data;
    let active = true;
    async function load() {
      if (!supabase || !navigator.onLine) throw Error();
      const token = await supabase.rpc('receipt_link_v9', {
        p_id: source.booking.id,
      });
      if (token.error || typeof token.data !== 'string' || !token.data)
        throw Error();
      const read = await supabase.rpc('read_receipt_v9', {
        p_token: token.data,
      });
      if (read.error || !read.data) throw Error();
      const money = bookingFinance(read.data);
      const url =
        window.location.origin + '/receipt/' + encodeURIComponent(token.data);
      if (active) setResult({ source, url, money });
    }
    void load().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
    };
  }, [data, attempt]);
  if (!data) return null;
  const link = result?.source === data ? result : null;
  const money = link?.money;
  const b = data.booking;
  const c = t.bookings.confirmation;
  const ready = !data.isDraft && !data.isOfflineQueued;
  const fare = money?.journeyTotal ?? data.totalFare;
  const paid = money?.netPaymentsReceived ?? data.totalReceived;
  const due = money?.totalOutstanding ?? data.balanceDue;
  const fee = money?.separateBookingFee ?? data.bookingFee;
  const feePaid = money?.bookingFeePayments ?? data.bookingFeePaid;
  const text = buildBookingConfirmationText({
    ...data,
    totalFare: fare,
    totalReceived: paid,
    balanceDue: due,
    bookingFee: fee,
    bookingFeePaid: feePaid,
    adjustableAdvancePaid:
      money?.adjustableFarePayments ?? data.adjustableAdvancePaid,
    receiptUrl: link?.url,
  });
  const title = data.isOfflineQueued
    ? t.bookingV3.sync.offlineNotice
    : data.isDraft
      ? t.bookingV3.statuses.booking.draft
      : data.edited
        ? mobileText(lang)('edited')
        : c.title;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setManual('');
      showToast({ message: c.receiptCopiedToast });
    } catch {
      setManual(value);
    }
  }
  async function share() {
    if (!link) return;
    if (!navigator.share) return copy(text);
    try {
      await navigator.share({ text });
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) await copy(text);
    }
  }
  const btn =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--surface-sunken)] px-3 font-bold';
  return (
    <Modal open title={title} onClose={onClose} size="md">
      <m.div
        data-celebrate={Boolean(data.celebrate)}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="journey-success space-y-3 text-sm text-[var(--text)]"
      >
        <div className="receipt-heading">
          {data.celebrate && ready && (
            <div className="stamp" aria-hidden="true">
              <span>
                <i />
                <i />
              </span>
              {Array.from({ length: 8 }, (_, i) => (
                <b key={i} style={{ transform: 'rotate(' + i * 45 + 'deg)' }}>
                  <i />
                </b>
              ))}
            </div>
          )}
          <strong>{data.businessName}</strong>
          <span>{data.bookingNumber}</span>
        </div>
        <section className="space-y-2 rounded-2xl border border-[var(--border)] p-3">
          <div className="flex flex-wrap justify-between gap-1">
            <strong>{b.customer?.name}</strong>
            <span>{b.customer?.phone}</span>
          </div>
          <p>
            {t.bookingV3.fields.bookingDate} ·{' '}
            {formatDateDDMMYYYY(b.booking_date ?? b.created_at)}
          </p>
          <p>
            {b.vehicle?.name} · {b.vehicle?.reg_number}{' '}
            {b.vehicle?.fuel_type && t.vehicles.fuelTypes[b.vehicle.fuel_type]}
          </p>
          <strong>
            {[b.pickup, data.stopsText, b.drop_place]
              .filter(Boolean)
              .join(' → ')}
          </strong>
          <p>
            {data.scheduleLabel || formatTripDateSpan(b.start_at, b.end_at)}
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--accent-soft)] p-2 text-center text-xs">
            <div>
              {t.bookingV3.fields.estimatedFare}
              <br />
              <b>{formatINR(fare)}</b>
            </div>
            <div>
              {t.bookings.paidLabel}
              <br />
              <b>{formatINR(paid)}</b>
            </div>
            <div>
              {t.calendar.balanceLabel}
              <br />
              <b>{formatINR(due)}</b>
            </div>
          </div>
          {fee > 0 && (
            <p>
              {t.bookingV3.advanceOptions.bookingFeeAmountLabel}{' '}
              {formatINR(fee)} · {t.bookings.paidLabel} {formatINR(feePaid)}
            </p>
          )}
        </section>
        {ready &&
          !link &&
          (failed ? (
            <button className={btn} onClick={() => retry((n) => n + 1)}>
              {c.receiptLinkTitle} · {t.states.retry}
            </button>
          ) : (
            <p role="status">{c.preparingReceiptLink}</p>
          ))}
        {link && (
          <div className="flex flex-wrap gap-2 print:hidden">
            <a className={btn} href={link.url} target="_blank" rel="noreferrer">
              <Icon name="receipt" size={16} /> {c.openReceiptButton}
            </a>
            <button className={btn} onClick={() => void copy(link.url)}>
              <Icon name="copy" size={16} /> {c.copyLinkButton}
            </button>
            <a
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--success)] font-bold text-[var(--on-success)]"
              href={buildWhatsAppUrl(b.customer?.phone, text)}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="message" size={18} />
              {c.shareWhatsappReceipt}
            </a>
            <button className={btn} onClick={() => void share()}>
              <Icon name="share" size={16} /> {t.bill.shareButton}
            </button>
            <button className={btn} onClick={() => window.print()}>
              <Icon name="print" size={16} /> {t.bill.printButton}
            </button>
          </div>
        )}
        {manual && (
          <textarea
            className="manualCopy54 print:hidden"
            aria-label={c.copyLinkButton}
            readOnly
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            value={manual}
          />
        )}
        {!data.hideViewBooking && !data.isOfflineQueued && b.id && (
          <Link className={btn} to={'/bookings/' + b.id} onClick={onClose}>
            {c.viewBookingButton}
          </Link>
        )}
      </m.div>
    </Modal>
  );
}
