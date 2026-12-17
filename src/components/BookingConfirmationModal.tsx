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
  const { t } = usePreferences();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();
  const [resolvedReceiptUrl, setResolvedReceiptUrl] = useState<string | null>(
    data?.receiptUrl ?? null,
  );
  const [resolvingLink, setResolvingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setResolvedReceiptUrl(data?.receiptUrl ?? null);
    setCopiedLink(false);
    setResolvingLink(false);

    if (
      !data ||
      data.isDraft ||
      data.isOfflineQueued ||
      data.receiptUrl ||
      !data.onResolveReceiptUrl
    ) {
      return;
    }

    let active = true;
    setResolvingLink(true);
    void data
      .onResolveReceiptUrl()
      .then((url) => {
        if (active && url) {
          setResolvedReceiptUrl(url);
        }
      })
      .finally(() => {
        if (active) setResolvingLink(false);
      });

    return () => {
      active = false;
    };
  }, [data]);

  if (!data) return null;
  const summary = data;

  const confirmText = buildBookingConfirmationText({
    businessName: summary.businessName,
    booking: summary.booking,
    bookingNumber: summary.bookingNumber,
    totalFare: summary.totalFare,
    bookingFee: summary.bookingFee,
    adjustableAdvancePaid: summary.adjustableAdvancePaid,
    bookingFeePaid: summary.bookingFeePaid,
    totalReceived: summary.totalReceived,
    balanceDue: summary.balanceDue,
    scheduleLabel: summary.scheduleLabel,
    stopsText: summary.stopsText,
    receiptUrl: resolvedReceiptUrl,
  });

  const waUrl = buildWhatsAppUrl(summary.booking.customer?.phone, confirmText);
  const canShareLink = !summary.isDraft && !summary.isOfflineQueued;

  async function handleCopyReceiptLink() {
    if (!resolvedReceiptUrl) return;
    try {
      await navigator.clipboard.writeText(resolvedReceiptUrl);
      setCopiedLink(true);
      showToast({ message: t.bookings.confirmation.receiptCopiedToast });
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast({ message: resolvedReceiptUrl });
    }
  }

  async function handleNativeShare() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${summary.businessName} - ${summary.bookingNumber}`,
          text: confirmText,
          ...(resolvedReceiptUrl ? { url: resolvedReceiptUrl } : {}),
        });
        return;
      } catch {
        // Fall through to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(confirmText);
      showToast({ message: t.bookings.confirmation.receiptCopiedToast });
    } catch {
      // Ignore clipboard permission denials
    }
  }
  const routeText = [
    data.booking.pickup,
    data.stopsText,
    data.booking.drop_place,
  ]
    .filter(Boolean)
    .join(' → ');

  const heroTitleText = data.isOfflineQueued
    ? t.bookingV3.sync.offlineNotice
    : data.isDraft
      ? t.bookingV3.statuses.booking.draft
      : t.bookings.confirmation.title;
  const titleWords = heroTitleText.trim().split(' ');
  const heroLastWord = titleWords.length > 1 ? titleWords.pop() : '';
  const heroLeadWords = titleWords.join(' ');
  const tripDatesText = summary.scheduleLabel || formatTripDateSpan(
    summary.booking.start_at,
    summary.booking.end_at,
  );
  const fuelType = summary.booking.vehicle?.fuel_type;

  return (
    <Modal
      open={Boolean(data)}
      title={
        data.isDraft
          ? t.bookingV3.statuses.booking.draft
          : t.bookingV3.actions.downloadConfirmation
      }
      onClose={onClose}
      size="md"
      hideHeader
    >
      <div className="relative space-y-2.5 overflow-hidden">
        {/* Subtle decorative corner accents matching SafarBook brand tokens */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 72"
          className="pointer-events-none absolute -top-4 -left-5 h-16 w-28 opacity-90 print:hidden"
        >
          <path d="M0,0 L120,0 Q56,14 0,68 Z" fill="var(--primary)" />
          <path d="M0,58 Q48,14 114,0 L120,0 Q56,22 0,72 Z" fill="var(--accent)" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 120 72"
          className="pointer-events-none absolute -top-4 -right-5 h-16 w-28 opacity-80 print:hidden"
        >
          <path d="M120,0 L0,0 Q64,14 120,68 Z" fill="var(--primary)" />
          <path d="M120,58 Q72,14 6,0 L0,0 Q64,22 120,72 Z" fill="var(--accent)" />
        </svg>

        {/* Top-right floating Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="absolute top-0 right-0 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 text-[var(--text-muted)] shadow-xs transition active:scale-[0.96] hover:text-[var(--text)]"
        >
          <Icon name="x" size={18} />
        </button>

        {/* Celebratory Car + Check Hero */}
        <div className="relative z-[1] flex flex-col items-center pt-1 text-center">
          <div className="relative flex flex-col items-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 h-20 w-36 rounded-full bg-[var(--success-soft)]/80 blur-md"
            />
            <m.div
              aria-hidden="true"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-x-0 top-0 h-10 print:hidden"
            >
              <span className="absolute top-1 -left-7 h-2 w-1 rotate-[-35deg] rounded-full bg-[var(--accent)]" />
              <span className="absolute top-0 left-1 h-2 w-1 rotate-[20deg] rounded-full bg-[var(--success)]" />
              <span className="absolute top-0 right-1 h-2 w-1 rotate-[-20deg] rounded-full bg-[var(--success)]" />
              <span className="absolute top-1 -right-7 h-2 w-1 rotate-[35deg] rounded-full bg-[var(--accent)]" />
            </m.div>
            <m.div
              initial={reduceMotion ? false : { opacity: 0, scale: 0.55 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--success)] text-[var(--on-success)] shadow-[var(--shadow-sm)] ring-4 ring-[var(--surface)]"
            >
              <Icon name="check" size={18} strokeWidth={2.75} />
            </m.div>
            <m.img
              src="/brand/generated/hero-suv.webp"
              alt={summary.booking.vehicle?.name ?? 'SafarBook'}
              width={160}
              height={74}
              initial={reduceMotion ? false : { opacity: 0, x: -28 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-[5] -mt-2 h-14 w-auto object-contain drop-shadow-sm sm:h-16"
            />
          </div>

          <m.div
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center"
          >
            <h3 className="mt-0.5 font-heading text-xl leading-tight font-extrabold text-[var(--text)]">
              {heroLeadWords ? `${heroLeadWords} ` : ''}
              {heroLastWord ? (
                <span className="italic text-[var(--accent)]">{heroLastWord}</span>
              ) : null}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {summary.isOfflineQueued
                ? t.bookingV3.sync.offlineNotice
                : t.bookings.confirmation.subtitle}
            </p>

            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-1 font-mono text-xs font-extrabold text-[var(--text)]">
              <Icon name="ticket" size={16} className="shrink-0 text-[var(--accent)]" />
              <span>{summary.bookingNumber}</span>
            </span>
          </m.div>
        </div>

        {/* Clean Summary Card */}
        <m.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs shadow-xs"
        >
          {/* Customer + Booking Date */}
          <div className="flex items-start justify-between gap-2 pb-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                <Icon name="user" size={16} />
              </span>
              <div className="min-w-0">
                <p className="truncate font-heading text-sm leading-tight font-bold text-[var(--text)]">
                  {summary.booking.customer?.name ?? '—'}
                </p>
                {summary.booking.customer?.phone ? (
                  <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] leading-tight text-[var(--text-muted)] tabular-nums">
                    <Icon name="phone" size={16} className="shrink-0 scale-75" />
                    <span className="truncate">{summary.booking.customer.phone}</span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 text-right">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                <Icon name="calendar" size={16} className="scale-90" />
              </span>
              <div>
                <p className="text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                  {t.bookingV3.fields.bookingDate}
                </p>
                <p className="mt-0.5 text-xs leading-tight font-bold text-[var(--text)] tabular-nums">
                  {formatDateDDMMYYYY(
                    summary.booking.booking_date ?? summary.booking.created_at,
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Booked Vehicle + Fuel Badge */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)]/70 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                <Icon name="car" size={16} />
              </span>
              <div className="min-w-0">
                <p className="truncate font-heading text-xs leading-tight font-extrabold text-[var(--text)]">
                  {summary.booking.vehicle?.name ?? '—'}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] leading-tight text-[var(--text-muted)]">
                  {summary.booking.vehicle?.reg_number ?? '—'}
                </p>
              </div>
            </div>

            {fuelType ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--success-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--success)]">
                <Icon
                  name={fuelType === 'electric' ? 'ev' : 'fuel'}
                  size={16}
                  className="shrink-0 scale-75"
                />
                <span>{t.vehicles.fuelTypes[fuelType]}</span>
              </span>
            ) : null}
          </div>

          {/* Route + Journey Dates */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[var(--border)]/70 py-2">
            <div className="flex min-w-0 items-center gap-1.5 font-bold text-[var(--text)]">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[var(--info)]">
                <Icon name="mapPin" size={16} className="scale-75" />
              </span>
              <span className="truncate">{routeText || '—'}</span>
            </div>

            <div className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-[var(--text)] tabular-nums">
              <Icon name="calendar" size={16} className="shrink-0 scale-90 text-[var(--text-muted)]" />
              <span>{tripDatesText}</span>
            </div>
          </div>

          {/* 3-Column Tinted Financial Bar */}
          <div className="mt-1 grid grid-cols-3 divide-x divide-[var(--accent)]/20 rounded-xl bg-[var(--accent-soft)]/60 py-2 tabular-nums">
            <div className="flex min-w-0 items-center justify-center gap-1 px-1">
              <Icon name="receipt" size={16} className="shrink-0 scale-90 text-[var(--accent)]" />
              <div className="min-w-0">
                <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                  {t.bookingV3.fields.estimatedFare}
                </p>
                <p className="truncate text-[13px] leading-tight font-extrabold text-[var(--text)]">
                  {formatINR(summary.totalFare)}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-center gap-1 px-1">
              <Icon name="wallet" size={16} className="shrink-0 scale-90 text-[var(--success)]" />
              <div className="min-w-0">
                <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                  {t.bookings.paidLabel}
                </p>
                <p className="truncate text-[13px] leading-tight font-extrabold text-[var(--success)]">
                  {formatINR(summary.totalReceived)}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-center justify-center gap-1 px-1">
              <Icon name="rupee" size={16} className="shrink-0 scale-90 text-[var(--accent)]" />
              <div className="min-w-0">
                <p className="truncate text-[10px] leading-tight font-medium text-[var(--text-muted)]">
                  {t.calendar.balanceLabel}
                </p>
                <p className="truncate text-[13px] leading-tight font-extrabold text-[#B45309] dark:text-[var(--accent)]">
                  {formatINR(summary.balanceDue)}
                </p>
              </div>
            </div>
          </div>

          {summary.bookingFee > 0 ? (
            <p className="mt-1.5 text-center text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
              {t.bookingV3.advanceOptions.bookingFeeAmountLabel}:{' '}
              <strong className="text-[var(--text)]">
                {formatINR(summary.bookingFee)}
              </strong>{' '}
              ({t.bookings.paidLabel}: {formatINR(summary.bookingFeePaid)})
            </p>
          ) : null}
        </m.div>

        {/* Shareable Booking Receipt Link Card */}
        {canShareLink ? (
          <m.div
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: 0.17, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                <Icon name="link" size={16} className="shrink-0 text-[var(--accent)]" />
                <span>{t.bookings.confirmation.receiptLinkTitle}</span>
              </span>
              {resolvedReceiptUrl ? (
                <a
                  href={resolvedReceiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-1.5 text-[11px] font-bold text-[var(--info)] hover:underline"
                >
                  <span>{t.bookings.confirmation.openReceiptButton}</span>
                  <Icon name="externalLink" size={16} className="scale-75" />
                </a>
              ) : null}
            </div>

            {resolvingLink && !resolvedReceiptUrl ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.bookings.confirmation.preparingReceiptLink}
              </p>
            ) : resolvedReceiptUrl ? (
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-[11px] text-[var(--text-muted)]">
                  {resolvedReceiptUrl}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyReceiptLink()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] transition active:scale-[0.97]"
                >
                  <Icon name={copiedLink ? 'check' : 'copy'} size={16} />
                  <span>
                    {copiedLink
                      ? t.bookings.confirmation.copiedId
                      : t.bookings.confirmation.copyLinkButton}
                  </span>
                </button>
              </div>
            ) : null}
          </m.div>
        ) : null}

        {/* Streamlined Actions: WhatsApp Receipt + Print / Share icon pills (+ View Booking after confirm) */}
        <m.div
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.21, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2"
        >
          <div className="flex items-center gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--success)] px-4 text-sm font-bold whitespace-nowrap text-[var(--on-success)] shadow-[var(--shadow-sm)] transition active:scale-[0.98]"
            >
              <Icon name="message" size={18} className="shrink-0" />
              <span>{t.bookings.confirmation.shareWhatsappReceipt}</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label={t.bill.printButton}
              className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition active:scale-[0.96] hover:border-[var(--accent)]"
            >
              <Icon name="print" size={18} />
            </button>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              aria-label={t.bill.shareButton}
              className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition active:scale-[0.96] hover:border-[var(--accent)]"
            >
              <Icon name="share" size={18} />
            </button>
          </div>

          {!summary.hideViewBooking && !summary.isOfflineQueued && summary.booking.id ? (
            <Link
              to={`/bookings/${summary.booking.id}`}
              onClick={onClose}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] shadow-[var(--shadow-sm)] transition active:scale-[0.98] hover:bg-[var(--accent-hover)]"
            >
              <Icon name="bookings" size={18} />
              <span>{t.bookings.confirmation.viewBookingButton}</span>
            </Link>
          ) : null}
        </m.div>
      </div>
    </Modal>
  );
}
