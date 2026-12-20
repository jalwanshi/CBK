import {
  useEffect,
  useState,
} from 'react';

import { Link } from 'react-router-dom';

import {
  m,
  useReducedMotion,
} from 'motion/react';

import { Icon } from './Icon';
import { Modal } from './Modal';

import {
  usePreferences,
} from '../context/PreferencesContext';

import {
  useToast,
} from '../context/ToastContext';

import {
  mobileText,
} from '../i18n/translations';

import {
  buildWhatsAppUrl,
} from '../lib/billLinks';

import {
  formatTripDateSpan,
} from '../lib/dateRangeIst';

import {
  formatDateDDMMYYYY,
  formatINR,
} from '../lib/format';

import {
  buildBookingConfirmationText,
} from '../lib/paymentService';

import {
  bookingFinance,
} from '../lib/customerBalance';

import { supabase } from '../lib/supabase';

import type {
  BookingWithRelations,
} from '../types/database';

/* =========================================
   BOOKING CONFIRMATION DATA
========================================= */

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

/* =========================================
   RECEIPT RESULT
========================================= */

type ReceiptResult = {
  source: ConfirmedBookingSummaryData;
  url: string;
  money: ReturnType<typeof bookingFinance>;
};

/* =========================================
   BOOKING CONFIRMATION MODAL
========================================= */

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

  const [result, setResult] =
    useState<ReceiptResult | null>(null);

  const [failed, fail] = useState(false);

  const [attempt, retry] = useState(0);

  /* =========================================
     GENERATE BOOKING RECEIPT
  ========================================= */

  useEffect(() => {
    setResult(null);

    fail(false);

    if (
      !data ||
      data.isDraft ||
      data.isOfflineQueued
    ) {
      return;
    }

    const source = data;

    let active = true;

    async function loadReceipt() {
      if (!supabase || !navigator.onLine) {
        throw new Error('Internet connection required');
      }

      /* Generate receipt token */

      const token = await supabase.rpc(
        'receipt_link_v9',
        {
          p_id: source.booking.id,
        },
      );

      if (
        token.error ||
        typeof token.data !== 'string' ||
        !token.data
      ) {
        throw new Error(
          token.error?.message ||
          'Unable to generate receipt link',
        );
      }

      /* Verify receipt and fetch latest amounts */

      const read = await supabase.rpc(
        'read_receipt_v9',
        {
          p_token: token.data,
        },
      );

      if (read.error || !read.data) {
        throw new Error(
          read.error?.message ||
          'Receipt unavailable',
        );
      }

      const money = bookingFinance(read.data);

      const url =
        window.location.origin +
        '/receipt/' +
        encodeURIComponent(token.data);

      if (active) {
        setResult({
          source,
          url,
          money,
        });
      }
    }

    void loadReceipt().catch(() => {
      if (active) {
        fail(true);
      }
    });

    return () => {
      active = false;
    };
  }, [data, attempt]);

  if (!data) return null;

  /* =========================================
     RECEIPT AND PAYMENT DETAILS
  ========================================= */

  const link =
    result?.source === data
      ? result
      : null;

  const money = link?.money;

  const b = data.booking;

  const c = t.bookings.confirmation;

  const ready =
    !data.isDraft &&
    !data.isOfflineQueued;

  const fare =
    money?.journeyTotal ??
    data.totalFare;

  const paid =
    money?.netPaymentsReceived ??
    data.totalReceived;

  const due =
    money?.totalOutstanding ??
    data.balanceDue;

  const fee =
    money?.separateBookingFee ??
    data.bookingFee;

  const feePaid =
    money?.bookingFeePayments ??
    data.bookingFeePaid;

  /* =========================================
     WHATSAPP CONFIRMATION MESSAGE
  ========================================= */

  const text = buildBookingConfirmationText({
    ...data,

    totalFare: fare,

    totalReceived: paid,

    balanceDue: due,

    bookingFee: fee,

    bookingFeePaid: feePaid,

    adjustableAdvancePaid:
      money?.adjustableFarePayments ??
      data.adjustableAdvancePaid,

    receiptUrl: link?.url,
  });

  /* =========================================
     MODAL TITLE
  ========================================= */

  const title = data.isOfflineQueued
    ? t.bookingV3.sync.offlineNotice
    : data.isDraft
      ? t.bookingV3.statuses.booking.draft
      : data.edited
        ? mobileText(lang)('edited')
        : c.title;

  /* =========================================
     COPY RECEIPT LINK
  ========================================= */

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);

      showToast({
        message: c.receiptCopiedToast,
      });
    } catch {
      window.prompt(
        c.copyLinkButton,
        value,
      );
    }
  }

  /* =========================================
     NATIVE MOBILE SHARE
  ========================================= */

  async function share() {
    if (!link) return;

    if (!navigator.share) {
      return copy(text);
    }

    try {
      await navigator.share({
        text,
      });
    } catch (error) {
      if (
        !(
          error instanceof Error &&
          error.name === 'AbortError'
        )
      ) {
        await copy(text);
      }
    }
  }

  /* =========================================
     SHARED BUTTON STYLE
  ========================================= */

  const btn =
    'inline-flex min-h-11 items-center ' +
    'justify-center gap-2 rounded-xl ' +
    'bg-[var(--surface-sunken)] px-3 ' +
    'font-bold transition active:scale-95';

  /* =========================================
     MODAL UI
  ========================================= */

  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      size="md"
    >
      <m.div
        data-celebrate={Boolean(data.celebrate)}

        initial={
          reduceMotion
            ? false
            : {
              opacity: 0,
              y: 8,
            }
        }

        animate={{
          opacity: 1,
          y: 0,
        }}

        transition={{
          duration: 0.28,
          ease: [0.22, 1, 0.36, 1],
        }}

        className="journey-success space-y-3 text-sm text-[var(--text)]"
      >

        {/* =====================================
            SUCCESS ANIMATION
        ===================================== */}

        <div className="receipt-heading">

          {data.celebrate && ready && (
            <div
              className="stamp"
              aria-hidden="true"
            >
              <span>
                <i />
                <i />
              </span>

              {Array.from(
                { length: 8 },
                (_, index) => (
                  <b
                    key={index}
                    style={{
                      transform:
                        'rotate(' +
                        index * 45 +
                        'deg)',
                    }}
                  >
                    <i />
                  </b>
                ),
              )}
            </div>
          )}

          <strong className="text-center font-heading text-base font-extrabold">
            {data.businessName}
          </strong>

          <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-bold">
            <Icon
              name="ticket"
              size={16}
              className="text-[var(--accent)]"
            />

            {data.bookingNumber}
          </span>

        </div>

        {/* =====================================
            BOOKING SUMMARY
        ===================================== */}

        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm">

          {/* Customer */}

          <div className="flex flex-wrap items-center justify-between gap-2">

            <div className="flex items-center gap-2">

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)]">

                <Icon
                  name="user"
                  size={18}
                />

              </div>

              <div>
                <strong className="block text-sm font-extrabold">
                  {b.customer?.name ?? '—'}
                </strong>

                <span className="text-xs text-[var(--text-muted)]">
                  {b.customer?.phone ?? '—'}
                </span>
              </div>

            </div>

            <div className="text-right">

              <p className="text-[10px] text-[var(--text-muted)]">
                {t.bookingV3.fields.bookingDate}
              </p>

              <p className="text-xs font-bold">
                {formatDateDDMMYYYY(
                  b.booking_date ??
                  b.created_at,
                )}
              </p>

            </div>

          </div>

          {/* Vehicle */}

          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">

            <div className="flex min-w-0 items-center gap-2">

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-sunken)]">

                <Icon
                  name="car"
                  size={18}
                />

              </div>

              <div className="min-w-0">

                <p className="truncate text-sm font-bold">
                  {b.vehicle?.name ?? '—'}
                </p>

                <p className="text-xs text-[var(--text-muted)]">
                  {b.vehicle?.reg_number ?? '—'}
                </p>

              </div>

            </div>

            {b.vehicle?.fuel_type && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--success)]">

                <Icon
                  name={
                    b.vehicle.fuel_type === 'electric'
                      ? 'ev'
                      : 'fuel'
                  }
                  size={16}
                />

                {t.vehicles.fuelTypes[
                  b.vehicle.fuel_type
                ]}

              </span>
            )}

          </div>

          {/* Route */}

          <div className="space-y-2 border-t border-[var(--border)] pt-3">

            <div className="flex items-start gap-2">

              <Icon
                name="mapPin"
                size={18}
                className="shrink-0 text-[var(--accent)]"
              />

              <strong className="text-[13px] leading-relaxed">

                {[
                  b.pickup,
                  data.stopsText,
                  b.drop_place,
                ]
                  .filter(Boolean)
                  .join(' → ')}

              </strong>

            </div>

            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">

              <Icon
                name="calendar"
                size={16}
              />

              <span>

                {data.scheduleLabel ||
                  formatTripDateSpan(
                    b.start_at,
                    b.end_at,
                  )}

              </span>

            </div>

          </div>

          {/* =====================================
              FINANCIAL SUMMARY
          ===================================== */}

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--accent-soft)] p-2 text-center text-xs tabular-nums">

            <div className="min-w-0 py-1">

              <p className="text-[10px] text-[var(--text-muted)]">
                {t.bookingV3.fields.estimatedFare}
              </p>

              <p className="mt-1 text-[13px] font-extrabold">
                {formatINR(fare)}
              </p>

            </div>

            <div className="min-w-0 border-x border-[var(--border)] py-1">

              <p className="text-[10px] text-[var(--text-muted)]">
                {t.bookings.paidLabel}
              </p>

              <p className="mt-1 text-[13px] font-extrabold text-[var(--success)]">
                {formatINR(paid)}
              </p>

            </div>

            <div className="min-w-0 py-1">

              <p className="text-[10px] text-[var(--text-muted)]">
                {t.calendar.balanceLabel}
              </p>

              <p className="mt-1 text-[13px] font-extrabold text-[var(--ink-gold)]">
                {formatINR(due)}
              </p>

            </div>

          </div>

          {/* Separate Booking Fee */}

          {fee > 0 && (
            <div className="flex flex-wrap justify-between gap-2 text-xs">

              <span className="text-[var(--text-muted)]">
                {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
              </span>

              <strong>
                {formatINR(fee)}
              </strong>

              <span className="text-[var(--success)]">
                {t.bookings.paidLabel}{' '}
                {formatINR(feePaid)}
              </span>

            </div>
          )}

        </section>

        {/* =====================================
            RECEIPT GENERATION LOADING
        ===================================== */}

        {ready && !link && !failed && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-4"
          >

            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)] motion-reduce:animate-none" />

            <p className="text-xs font-semibold text-[var(--text-muted)]">
              {c.preparingReceiptLink}
            </p>

          </div>
        )}

        {/* =====================================
            RECEIPT ERROR AND RETRY
        ===================================== */}

        {ready && !link && failed && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] p-3">

            <p
              role="alert"
              className="text-xs font-semibold text-[var(--danger)]"
            >
              {lang === 'hi'
                ? 'रसीद का लिंक नहीं बन पाया।'
                : lang === 'hinglish'
                  ? 'Receipt link nahi ban paya.'
                  : 'Unable to generate receipt link.'}
            </p>

            <button
              type="button"
              className={btn}
              onClick={() => {
                fail(false);
                retry((n) => n + 1);
              }}
            >
              {t.states.retry}
            </button>

          </div>
        )}

        {/* =====================================
            RECEIPT LINK CARD
        ===================================== */}

        {link && (
          <m.div
            initial={
              reduceMotion
                ? false
                : {
                  opacity: 0,
                  y: 8,
                }
            }

            animate={{
              opacity: 1,
              y: 0,
            }}

            transition={{
              duration: 0.24,
            }}

            className="space-y-3 print:hidden"
          >

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">

              <div className="mb-2 flex items-center justify-between gap-2">

                <span className="flex items-center gap-2 text-xs font-bold">

                  <Icon
                    name="link"
                    size={16}
                    className="text-[var(--accent)]"
                  />

                  {c.receiptLinkTitle}

                </span>

                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--info)]"
                >

                  {c.openReceiptButton}

                  <Icon
                    name="externalLink"
                    size={16}
                  />

                </a>

              </div>

              <div className="flex items-center gap-2">

                <span className="min-w-0 flex-1 truncate rounded-xl bg-[var(--surface-sunken)] px-3 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                  {link.url}
                </span>

                <button
                  type="button"
                  className={btn}
                  onClick={() => void copy(link.url)}
                >

                  <Icon
                    name="copy"
                    size={16}
                  />

                  <span className="text-xs">
                    {c.copyLinkButton}
                  </span>

                </button>

              </div>

            </div>

            {/* =====================================
                WHATSAPP SHARE
            ===================================== */}

            <a
              href={buildWhatsAppUrl(
                b.customer?.phone,
                text,
              )}

              target="_blank"
              rel="noopener noreferrer"

              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--success)] px-4 text-sm font-extrabold text-[var(--on-success)] shadow-sm transition active:scale-[0.97]"
            >

              <Icon
                name="message"
                size={20}
              />

              <span>
                {c.shareWhatsappReceipt}
              </span>

            </a>

            {/* =====================================
                NATIVE SHARE AND PRINT
            ===================================== */}

            <div className="grid grid-cols-2 gap-2">

              <button
                type="button"
                className={btn}
                onClick={() => void share()}
              >

                <Icon
                  name="share"
                  size={18}
                />

                {t.bill.shareButton}

              </button>

              <button
                type="button"
                className={btn}
                onClick={() => window.print()}
              >

                <Icon
                  name="print"
                  size={18}
                />

                {t.bill.printButton}

              </button>

            </div>

          </m.div>
        )}

        {/* =====================================
            VIEW BOOKING
        ===================================== */}

        {!data.hideViewBooking &&
          !data.isOfflineQueued &&
          b.id && (

            <Link
              to={`/bookings/${b.id}`}

              onClick={onClose}

              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 text-sm font-extrabold text-[var(--on-accent)] shadow-sm transition active:scale-[0.97] print:hidden"
            >

              <Icon
                name="bookings"
                size={18}
              />

              <span>
                {c.viewBookingButton}
              </span>

            </Link>

          )}

      </m.div>
    </Modal>
  );
}