import { useState, useEffect } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { usePreferences } from '../context/PreferencesContext';
import { buildWhatsAppUrl } from '../lib/billLinks';
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  formatINR,
} from '../lib/format';
import { buildPaymentReceiptText } from '../lib/paymentService';
import type { BookingWithRelations, PaymentSummary } from '../types/database';

interface PaymentReceiptModalProps {
  open: boolean;
  booking: BookingWithRelations | null;
  payment: PaymentSummary | null;
  businessName: string;
  remainingBalance: number;
  onClose: () => void;
}

/**
 * Displays a crisp printable / WhatsApp-shareable receipt for any payment installment or refund.
 */
export function PaymentReceiptModal({
  open,
  booking,
  payment,
  businessName,
  remainingBalance,
  onClose,
}: PaymentReceiptModalProps) {
  const { t } = usePreferences();
  const [copied, setCopied] = useState(false);

  const [manual, setManual] = useState(false);
  useEffect(() => {
    setManual(false);
    setCopied(false);
  }, [payment?.id, open]);
  if (!booking || !payment) return null;

  const bookingNo =
    booking.booking_number || `#${booking.id.slice(0, 6).toUpperCase()}`;
  const rcpNo =
    payment.receipt_number || `TX-${payment.id.slice(0, 6).toUpperCase()}`;
  const cat =
    payment.category ??
    (payment.adjusts_bill === false ? 'booking_fee' : 'partial_payment');
  const alloc =
    payment.allocation ??
    (payment.adjusts_bill === false ? 'booking_fee' : 'fare');
  const categoryLabel = t.bookingV3.paymentCategories[cat];
  const allocationLabel = t.bookingV3.paymentAllocations[alloc];
  const vehicleLabel = booking.vehicle
    ? `${booking.vehicle.name} (${booking.vehicle.reg_number})`
    : '—';

  const receiptText = buildPaymentReceiptText({
    businessName,
    bookingNumber: bookingNo,
    customerName: booking.customer?.name ?? 'Customer',
    vehicleLabel,
    payment,
    remainingBalance,
    categoryLabel,
    allocationLabel,
  });

  const waUrl = buildWhatsAppUrl(booking.customer?.phone, receiptText);
  const isNegative = Number(payment.amount) < 0;

  return (
    <Modal
      open={open}
      title={t.bookingV3.actions.viewReceipt}
      onClose={onClose}
      size="md"
    >
      <div className="space-y-4">
        <div
          data-payment-paper
          className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] p-4 text-sm"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <p className="text-xs font-bold text-[var(--accent)] uppercase">
                {businessName}
              </p>
              <p className="font-heading text-base font-extrabold text-[var(--text)]">
                {isNegative ? 'Refund / Reversal Note' : 'Payment Receipt'}
              </p>
            </div>
            <span className="rounded-lg bg-[var(--surface)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--text)]">
              {rcpNo}
            </span>
          </div>

          <div className="receipt-paid" data-refund={isNegative}>
            <Icon name={isNegative ? 'undo' : 'checkCircle'} size={24} />
            <div>
              {t.bookingV3.detailLabels.receiptAmount}
              <strong>{formatINR(Math.abs(Number(payment.amount)))}</strong>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.fields.bookingId}
              </dt>
              <dd className="font-mono font-bold text-[var(--text)]">
                {bookingNo}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.receiptDate}
              </dt>
              <dd className="font-semibold text-[var(--text)] tabular-nums">
                {payment.paid_at
                  ? formatDateTimeIST(payment.paid_at)
                  : formatDateDDMMYYYY(payment.paid_on)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.wizard.reviewCustomer}
              </dt>
              <dd className="font-bold text-[var(--text)]">
                {booking.customer?.name ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.wizard.reviewVehicle}
              </dt>
              <dd className="font-semibold text-[var(--text)]">
                {vehicleLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.receiptCategory}
              </dt>
              <dd className="font-semibold text-[var(--text)]">
                {categoryLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.receiptAllocation}
              </dt>
              <dd className="font-semibold text-[var(--text)]">
                {allocationLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">
                {t.bookingV3.detailLabels.receiptMethod}
              </dt>
              <dd className="font-semibold text-[var(--text)]">
                {t.bookings.paymentModes[payment.mode]}
                {payment.reference ? ` · ${payment.reference}` : ''}
              </dd>
            </div>
          </dl>

          {!isNegative ? (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs tabular-nums">
              <span className="text-[var(--text-muted)]">
                {t.bookings.balanceLabel}
              </span>
              <span className="font-extrabold text-[var(--text)]">
                {formatINR(Math.max(0, remainingBalance))}
              </span>
            </div>
          ) : null}

          {payment.note ? (
            <p className="text-xs text-[var(--text-muted)]">
              {t.bookings.noteLabel}: {payment.note}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)]"
          >
            <Icon name="message" size={16} />
            <span>{t.bill.whatsappButton}</span>
          </a>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(receiptText);
                setManual(false);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                setCopied(false);
                setManual(true);
              }
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
          >
            <Icon name="copy" size={16} />
            <span>
              {copied ? t.bookings.paymentSuccess.doneButton : 'Copy'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-xs font-bold text-[var(--on-primary)]"
          >
            <Icon name="print" size={16} />
            <span>{t.bill.printButton}</span>
          </button>
          {manual && (
            <textarea
              className="manualCopy54 print:hidden"
              aria-label={t.bookingV3.actions.viewReceipt}
              readOnly
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              value={receiptText}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
