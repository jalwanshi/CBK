import type { TranslationBundle } from '../i18n/translations';
import { formatTripScheduleSpan } from '../lib/dateRangeIst';
import type { BookingFinancialSummary } from '../lib/fare';
import { formatDateDDMMYYYY, formatINR } from '../lib/format';
import type { BillSnapshot, PaymentSummary } from '../types/database';

export interface BookingReceiptSheetProps {
  bookingNumber: string;
  bookingDate: string | null;
  snapshot: BillSnapshot;
  finance: BookingFinancialSummary;
  paymentsList: PaymentSummary[];
  qrDataUrl?: string | null;
  upiUri?: string | null;
  t: TranslationBundle;
}

/**
 * Simple white-paper confirmation & payment receipt shown to customers when opening
 * a shared booking receipt link (focuses cleanly on car booked + payment summary).
 */
export function BookingReceiptSheet({
  bookingNumber,
  bookingDate,
  snapshot,
  finance,
  paymentsList,
  qrDataUrl = null,
  upiUri = null,
  t,
}: BookingReceiptSheetProps) {
  const ownerPhones = [snapshot.owner.phone, snapshot.owner.alt_phone]
    .filter(Boolean)
    .join(' / ');
  const ownerAddr =
    snapshot.owner.address || snapshot.owner.garage_location || null;
  const businessInitial = (snapshot.owner.business_name.trim()[0] ?? 'S').toUpperCase();

  const vehiclesList =
    snapshot.vehicles && snapshot.vehicles.length > 0
      ? snapshot.vehicles
      : [snapshot.vehicle];

  const routeText = [
    snapshot.trip.pickup,
    ...(snapshot.trip.via_stops ?? []),
    ...(snapshot.trip.drop_place ? [snapshot.trip.drop_place] : []),
  ]
    .filter(Boolean)
    .join(' → ');

  const visiblePayments = paymentsList.filter(
    (p) => p.transaction_status !== 'reversed' && p.transaction_status !== 'failed',
  );

  return (
    <article
      data-paper="confirmation" id="bill-sheet"
      className="mx-auto w-full max-w-[160mm] overflow-hidden break-words rounded-2xl border border-slate-300 bg-white text-[#0B1F3A] shadow-md print:max-w-none print:rounded-none print:border-0 print:shadow-none"
    >
      <div className="h-2 w-full bg-gradient-to-r from-[#0B1F3A] via-[#D4A24C] to-[#0B1F3A] print:bg-[#0B1F3A]" />

      <div className="space-y-4 p-4 sm:p-6">
        {/* Business & Status Header */}
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] font-heading text-base font-extrabold text-[#D4A24C]">
              {businessInitial}
            </div>
            <div className="min-w-0">
              <h1 className="font-heading text-base font-extrabold text-[#0B1F3A] sm:text-lg">
                {snapshot.owner.business_name}
              </h1>
              {ownerAddr ? (
                <p className="text-xs text-slate-600">{ownerAddr}</p>
              ) : null}
              {ownerPhones ? (
                <p className="font-mono text-xs text-slate-700 tabular-nums">
                  {t.bill.phonePrefix} {ownerPhones}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1 text-left sm:text-right">
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              <span className="font-heading text-xs font-extrabold tracking-wider text-[#0B1F3A] uppercase">
                {t.bookings.confirmation.bookingReceiptTitle}
              </span>
              <span className="rounded-full border border-emerald-500 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-emerald-800 uppercase">
                {t.bookingV3.statuses.booking.confirmed}
              </span>
            </div>
            <p className="font-mono text-sm font-extrabold text-[#0B1F3A] tabular-nums">
              {bookingNumber}
            </p>
            {bookingDate ? (
              <p className="text-xs text-slate-600 tabular-nums">
                {t.bookingV3.fields.bookingDate}: {formatDateDDMMYYYY(bookingDate)}
              </p>
            ) : null}
          </div>
        </header>

        {/* Customer & Booked Car */}
        <section className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2 sm:text-sm">
          <div className="space-y-1">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {t.bookingV3.steps.customer}
            </p>
            <p className="font-heading text-sm font-bold text-[#0B1F3A]">
              {snapshot.customer.name}
            </p>
            {snapshot.customer.phone ? (
              <p className="font-mono text-xs text-slate-700 tabular-nums">
                {snapshot.customer.phone}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {t.bookings.confirmation.carBookedLabel}
            </p>
            {vehiclesList.map((v, idx) => (
              <p key={`${v.reg_number}-${idx}`} className="font-bold text-[#0B1F3A]">
                {v.name} ({v.reg_number})
              </p>
            ))}
            {routeText ? <p className="text-xs text-slate-700">{routeText}</p> : null}
            <p className="text-xs font-medium text-slate-600 tabular-nums">
              {formatTripScheduleSpan(snapshot.trip.start_at, snapshot.trip.end_at)}
            </p>
          </div>
        </section>

        {/* Simple Payment Summary */}
        <section className="rounded-xl border border-slate-200 p-4 text-sm tabular-nums">
          <h2 className="mb-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
            {t.bookings.confirmation.paymentSummaryTitle}
          </h2>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">{t.bookingV3.fields.estimatedFare}</span>
              <span className="font-bold text-[#0B1F3A]">
                {formatINR(finance.journeyTotal)}
              </span>
            </div>

            {finance.separateBookingFee > 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-slate-600">
                  {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                </span>
                <span className="font-bold text-[#0B1F3A]">
                  {formatINR(finance.separateBookingFee)}
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between">
              <span className="text-slate-600">{t.bookings.paidLabel}</span>
              <span className="font-bold text-emerald-700">
                {formatINR(finance.netPaymentsReceived)}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-base font-extrabold">
              <span className="text-[#0B1F3A]">{t.bookings.balanceLabel}</span>
              <span
                className={
                  finance.totalOutstanding > 0 ? 'text-amber-700' : 'text-emerald-700'
                }
              >
                {formatINR(finance.totalOutstanding)}
              </span>
            </div>
          </div>

          {visiblePayments.length > 0 ? (
            <div className="mt-3 space-y-1 border-t border-dashed border-slate-200 pt-2.5 text-xs text-slate-600">
              {visiblePayments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {formatDateDDMMYYYY(p.paid_on)} · {(p.mode ?? '').toUpperCase()}
                    {p.receipt_number ? ` · ${p.receipt_number}` : ''}
                  </span>
                  <span className="shrink-0 font-bold text-[#0B1F3A]">
                    {formatINR(Number(p.amount ?? 0))}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {finance.totalOutstanding > 0 && qrDataUrl ? (
          <section className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-[#0B1F3A]">{t.bill.scanToPay}</p>
              {snapshot.owner.upi_id ? (
                <p className="font-mono text-slate-700">
                  {t.bill.upiIdLabel}: {snapshot.owner.upi_id}
                </p>
              ) : null}
              {upiUri ? (
                <a
                  href={upiUri}
                  className="inline-block pt-1 font-bold text-emerald-700 underline print:hidden"
                >
                  {t.bill.scanToPay}
                </a>
              ) : null}
            </div>
            <img
              src={qrDataUrl}
              alt="UPI QR"
              width={72}
              height={72}
              className="h-18 w-18 shrink-0 rounded border border-slate-200 bg-white p-1"
            />
          </section>
        ) : null}

        <footer className="border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
          <p>{t.bookings.confirmation.receiptFooterNote}</p>
          <p className="mt-0.5 font-semibold text-slate-700">SafarBook</p>
        </footer>
      </div>
    </article>
  );
}
