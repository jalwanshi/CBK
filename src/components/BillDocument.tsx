import type { BillCategory } from '../lib/billLinks';
import { formatTripScheduleSpan } from '../lib/dateRangeIst';
import type { BookingFinancialSummary, SettlementSummary } from '../lib/fare';
import { formatDateDDMMYYYY, formatINR } from '../lib/format';
import { amountToIndianWords } from '../lib/rupeesWords';
import type { TranslationBundle } from '../i18n/translations';
import type { BillRecord, BillSnapshot, PaymentSummary } from '../types/database';

const CATEGORY_STAMP_STYLE: Record<BillCategory, string> = {
  advance: 'border-amber-400 bg-amber-50 text-amber-900',
  partial: 'border-blue-400 bg-blue-50 text-blue-900',
  fully_completed: 'border-emerald-500 bg-emerald-50 text-emerald-900',
  overdue: 'border-red-500 bg-red-50 text-red-900',
  pending: 'border-slate-400 bg-slate-100 text-slate-900',
  cancelled: 'border-red-500 bg-red-50 text-red-900',
};

export interface BillDocumentProps {
  bill: Pick<BillRecord, 'bill_number' | 'bill_date' | 'status'> &
    Partial<Pick<BillRecord, 'invoice_kind'>>;
  snapshot: BillSnapshot;
  paymentsList: PaymentSummary[];
  settlement: SettlementSummary;
  finance?: BookingFinancialSummary | null;
  billCategory: BillCategory;
  documentTitle: string;
  statusLabelOverride?: string;
  paymentReceiptMode?: boolean;
  isCancelledBooking: boolean;
  separateBookingFeeBillNo?: string | null;
  qrDataUrl?: string | null;
  upiUri?: string | null;
  logoUrl?: string | null;
  signatureUrl?: string | null;
  vehiclePhotoUrl?: string | null;
  t: TranslationBundle;
}

/**
 * Executive A4 white-paper invoice & receipt sheet shared between owner BillPage
 * and customer-facing PublicBillPage. Always renders dark navy/black on white paper.
 */
export function BillDocument({
  bill,
  snapshot,
  paymentsList,
  settlement,
  finance = null,
  billCategory,
  documentTitle,
  statusLabelOverride,
  paymentReceiptMode = false,
  isCancelledBooking,
  separateBookingFeeBillNo = null,
  qrDataUrl = null,
  upiUri = null,
  logoUrl = null,
  signatureUrl = null,
  vehiclePhotoUrl = null,
  t,
}: BillDocumentProps) {
  const invoiceKind = bill.invoice_kind ?? snapshot.invoice_kind ?? 'final';
  const isBookingFeeInvoice = invoiceKind === 'booking_fee';

  const usingActualKm =
    snapshot.trip.start_odo != null && snapshot.trip.end_odo != null;
  const showKmDetails =
    !isBookingFeeInvoice && (snapshot.trip.fare_type !== 'fixed' || usingActualKm);

  const fareFormulaText = (() => {
    switch (snapshot.trip.fare_type) {
      case 'per_km':
        return `${t.bookings.fareTypes.per_km}: ${snapshot.trip.km} km × ${formatINR(snapshot.trip.rate)}/km`;
      case 'base_km':
        return `${t.bookings.fareTypes.base_km}: ${formatINR(snapshot.trip.base_price)}${
          snapshot.trip.free_km > 0
            ? ` (${snapshot.trip.free_km} free km)`
            : ''
        } + ${snapshot.trip.km} km @ ${formatINR(snapshot.trip.rate)}/km`;
      case 'fixed':
        return `${t.bookings.fareTypes.fixed}`;
    }
  })();

  const extraLines = [
    {
      label: t.bookingV3.fields.extraKmCharges,
      amount: Number(snapshot.trip.extra_km_charges ?? 0),
    },
    {
      label: t.bookingV3.fields.waitingCharges,
      amount: Number(snapshot.trip.waiting_charges ?? 0),
    },
    { label: t.bookings.driverChargeLabel, amount: snapshot.trip.driver_charge },
    { label: t.bookings.tollLabel, amount: snapshot.trip.toll },
    { label: t.bookings.parkingLabel, amount: snapshot.trip.parking },
    { label: t.bookings.nightHaltLabel, amount: snapshot.trip.night_halt },
    {
      label: snapshot.trip.other_charge_name || t.settlement.otherChargeTitle,
      amount: snapshot.trip.other_charge,
    },
  ].filter((item) => item.amount > 0);

  const bookingFeeAmount = Number(
    snapshot.amounts.booking_fee ?? snapshot.trip.booking_fee ?? 0,
  );

  const ownerPhones = [snapshot.owner.phone, snapshot.owner.alt_phone]
    .filter(Boolean)
    .join(' / ');
  const ownerAddr =
    snapshot.owner.address || snapshot.owner.garage_location || null;

  const billCategoryLabel = t.bill.billCategories[billCategory];
  const businessInitial = (snapshot.owner.business_name.trim()[0] ?? 'S').toUpperCase();

  const visiblePayments = paymentsList.filter(
    (p) => p.transaction_status !== 'reversed' && p.transaction_status !== 'failed',
  );

  const statusLabel = (() => {
    if (statusLabelOverride) return statusLabelOverride;
    if (bill.status === 'adjusted') return t.bookingV3.statuses.invoice.adjusted;
    if (bill.status === 'finalized') return t.bill.finalizedBadge;
    if (bill.status === 'replaced') return t.bill.replacedBadge;
    if (bill.status === 'cancelled') return t.bookingV3.statuses.invoice.cancelled;
    return t.bill.draftBadge;
  })();

  const adjustablePaid = finance
    ? finance.adjustableFarePayments + finance.legacyNonAdjustedPayments
    : settlement.deductedAdvance;
  const bookingFeePaid = finance ? finance.bookingFeePayments : settlement.nonDeductedAdvance;
  const totalReceived = finance ? finance.netPaymentsReceived : settlement.totalReceived;
  const balanceDue = finance ? finance.totalOutstanding : settlement.balancePending;
  const excessPayment = finance ? finance.excessPayment : 0;

  const vehiclesList =
    snapshot.vehicles && snapshot.vehicles.length > 0
      ? snapshot.vehicles
      : [snapshot.vehicle];

  const routeString = [
    snapshot.trip.pickup,
    ...(snapshot.trip.via_stops ?? []),
    ...(snapshot.trip.drop_place ? [snapshot.trip.drop_place] : []),
  ]
    .filter(Boolean)
    .join(' → ');

  return (
    <article
      id="bill-sheet"
      className="mx-auto w-full max-w-[210mm] overflow-hidden break-words rounded-2xl border border-slate-300 bg-white text-[#0B1F3A] shadow-md print:max-w-none print:rounded-none print:border-0 print:shadow-none"
    >
      {/* Top Executive Accent Strip */}
      <div className="h-2 w-full bg-gradient-to-r from-[#0B1F3A] via-[#D4A24C] to-[#0B1F3A] print:h-1.5 print:bg-[#0B1F3A]" />

      <div className="p-4 sm:p-7 print:p-0 print:pt-2">
        {/* Header */}
        <header className="bill-no-break flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
          <div className="flex min-w-0 items-start gap-3.5">
            {snapshot.owner.logo_path ? (
              <div className="flex h-14 w-28 shrink-0 items-center justify-start overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt={snapshot.owner.business_name}
                    width={112}
                    height={56}
                    className="h-12 w-26 object-contain object-left"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded bg-[#0B1F3A] font-heading text-lg font-extrabold text-[#D4A24C]">
                    {businessInitial}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] font-heading text-lg font-extrabold text-[#D4A24C]">
                {businessInitial}
              </div>
            )}

            <div className="min-w-0 space-y-0.5">
              <h1 className="font-heading text-lg font-extrabold tracking-tight text-[#0B1F3A] sm:text-xl">
                {snapshot.owner.business_name}
              </h1>
              {ownerAddr ? (
                <p className="whitespace-pre-line text-xs text-slate-700">
                  {ownerAddr}
                </p>
              ) : null}
              {ownerPhones ? (
                <p className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                  {t.bill.phonePrefix} {ownerPhones}
                </p>
              ) : null}
              {snapshot.owner.email ? (
                <p className="text-xs text-slate-700">{snapshot.owner.email}</p>
              ) : null}
              {snapshot.trip.gst_enabled && snapshot.owner.gstin ? (
                <p className="font-mono text-xs font-semibold text-[#0B1F3A]">
                  {t.bill.gstinLabel}: {snapshot.owner.gstin}
                  {snapshot.owner.sac_code
                    ? ` · ${t.bill.sacLabel}: ${snapshot.owner.sac_code}`
                    : ''}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1 text-left sm:text-right">
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              <span className="font-heading text-xs font-extrabold tracking-wider text-[#0B1F3A] uppercase">
                {documentTitle}
              </span>
              <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 print:hidden">
                {statusLabel}
              </span>
            </div>

            <div>
              <span
                className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide uppercase ${CATEGORY_STAMP_STYLE[billCategory]}`}
              >
                {billCategoryLabel}
              </span>
            </div>

            <p className="font-mono text-sm font-extrabold text-[#0B1F3A] tabular-nums">
              {t.bill.billNoLabel}: {bill.bill_number}
            </p>
            <p className="text-xs text-slate-700 tabular-nums">
              {t.bill.billDateLabel}: {formatDateDDMMYYYY(bill.bill_date)}
            </p>
            {snapshot.trip.booking_number ? (
              <p className="font-mono text-xs text-slate-600">
                {t.bookingV3.fields.bookingId}: {snapshot.trip.booking_number}
              </p>
            ) : null}
            {snapshot.trip.booking_created_at || snapshot.trip.booking_date ? (
              <p className="text-xs text-slate-600 tabular-nums">
                {t.bill.bookingDateLabel}:{' '}
                {formatDateDDMMYYYY(
                  snapshot.trip.booking_date ?? snapshot.trip.booking_created_at,
                )}
              </p>
            ) : null}
          </div>
        </header>

        {/* Customer & Vehicle / Trip Cards */}
        <section className="bill-no-break grid gap-3 border-b border-slate-200 py-3.5 text-xs sm:grid-cols-2 sm:text-sm">
          <div className="space-y-0.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <h2 className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {t.bill.billedToLabel}
            </h2>
            <p className="font-heading text-sm font-bold text-[#0B1F3A] sm:text-base">
              {snapshot.customer.name}
            </p>
            {snapshot.customer.phone ? (
              <p className="font-mono text-slate-700 tabular-nums">
                {snapshot.customer.phone}
                {snapshot.customer.alternate_phone
                  ? ` / ${snapshot.customer.alternate_phone}`
                  : ''}
              </p>
            ) : null}
            {snapshot.customer.address ? (
              <p className="text-slate-600">{snapshot.customer.address}</p>
            ) : null}
            {snapshot.trip.gst_enabled && snapshot.customer.gstin ? (
              <p className="font-mono text-xs text-slate-700">
                {t.bill.gstinLabel}: {snapshot.customer.gstin}
              </p>
            ) : null}
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            {snapshot.vehicle.photo_path && vehiclePhotoUrl ? (
              <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                <img
                  src={vehiclePhotoUrl}
                  alt={snapshot.vehicle.name}
                  width={64}
                  height={48}
                  className="h-12 w-16 object-cover"
                />
              </div>
            ) : null}
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                {t.bill.vehicleTripLabel}
              </h2>
              {vehiclesList.map((v, idx) => (
                <p
                  key={`${v.reg_number}-${idx}`}
                  className="font-heading font-bold text-[#0B1F3A]"
                >
                  {v.name} ({v.reg_number}) ·{' '}
                  {t.vehicles.fuelTypes[v.fuel_type ?? 'diesel']}
                </p>
              ))}
              <p className="font-medium text-slate-700">{routeString}</p>
              <p className="text-xs text-slate-600 tabular-nums">
                {t.bill.tripDatesLabel}:{' '}
                {formatTripScheduleSpan(
                  snapshot.trip.actual_start_at ?? snapshot.trip.start_at,
                  snapshot.trip.actual_return_at ?? snapshot.trip.end_at,
                )}
              </p>
              {showKmDetails ? (
                <p className="text-xs text-slate-600 tabular-nums">
                  {usingActualKm
                    ? `${t.bill.meterReadingLabel}: ${snapshot.trip.start_odo} → ${snapshot.trip.end_odo} km | `
                    : ''}
                  {t.bill.totalKmLabel}: <strong>{snapshot.trip.km} km</strong> (
                  {usingActualKm ? t.bill.actualLabel : t.bill.estimatedLabel})
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* Reference to Separate Booking Fee Invoice if already issued */}
        {!isBookingFeeInvoice && separateBookingFeeBillNo ? (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            {t.bookingV3.advanceOptions.bookingFeeAmountLabel}:{' '}
            <strong className="font-mono">{separateBookingFeeBillNo}</strong> —{' '}
            {t.bookingV3.advanceOptions.bookingFeeNotice}
          </div>
        ) : null}

        {/* Line Items Table */}
        {!paymentReceiptMode ? (
          <section className="py-3">
            <h2 className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {t.bill.chargesHeading}
            </h2>
            <div className="w-full overflow-x-auto rounded-xl border border-slate-200 print:overflow-visible">
              <table className="w-full border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0B1F3A] text-left text-[11px] font-bold text-white uppercase print:bg-slate-100 print:text-black">
                    <th className="px-3 py-2">{t.bill.descriptionCol}</th>
                    <th className="px-3 py-2 text-right">{t.bill.amountCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 tabular-nums">
                  {isBookingFeeInvoice ? (
                    <tr>
                      <td className="px-3 py-2">
                        <span className="font-semibold text-[#0B1F3A]">
                          {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                        </span>
                        <span className="block text-[11px] text-slate-600">
                          {t.bookingV3.advanceOptions.bookingFeeNotice}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {formatINR(bookingFeeAmount || snapshot.amounts.total)}
                      </td>
                    </tr>
                  ) : (
                    <>
                      <tr>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-[#0B1F3A]">
                            {t.bill.fareLineLabel}
                          </span>
                          <span className="block text-[11px] text-slate-600">
                            {fareFormulaText}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {formatINR(snapshot.amounts.fare)}
                        </td>
                      </tr>

                      {extraLines.map((ex, i) => (
                        <tr
                          key={ex.label}
                          className={i % 2 === 1 ? 'bg-slate-50/50' : ''}
                        >
                          <td className="px-3 py-1.5 text-slate-700">{ex.label}</td>
                          <td className="px-3 py-1.5 text-right font-medium">
                            {formatINR(ex.amount)}
                          </td>
                        </tr>
                      ))}

                      {snapshot.amounts.discount > 0 ? (
                        <tr>
                          <td className="px-3 py-1.5 text-slate-700">
                            {t.bookings.discountSummaryLabel}
                            {snapshot.trip.discount_type === 'percentage' &&
                            snapshot.trip.discount_value
                              ? ` (${snapshot.trip.discount_value}%)`
                              : ''}
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium text-emerald-700">
                            -{formatINR(snapshot.amounts.discount)}
                          </td>
                        </tr>
                      ) : null}

                      {snapshot.trip.gst_enabled ? (
                        <>
                          <tr className="bg-slate-50">
                            <td className="px-3 py-1.5 font-medium text-slate-700">
                              {t.bill.subtotalLabel}
                            </td>
                            <td className="px-3 py-1.5 text-right font-semibold">
                              {formatINR(snapshot.amounts.subtotal)}
                            </td>
                          </tr>
                          {snapshot.trip.gst_type === 'igst' ? (
                            <tr>
                              <td className="px-3 py-1.5 text-slate-700">
                                {t.bill.igstLabel} ({snapshot.trip.gst_rate}%)
                              </td>
                              <td className="px-3 py-1.5 text-right font-medium">
                                {formatINR(snapshot.amounts.igst)}
                              </td>
                            </tr>
                          ) : (
                            <>
                              <tr>
                                <td className="px-3 py-1.5 text-slate-700">
                                  {t.bill.cgstLabel} ({snapshot.trip.gst_rate / 2}%)
                                </td>
                                <td className="px-3 py-1.5 text-right font-medium">
                                  {formatINR(snapshot.amounts.cgst)}
                                </td>
                              </tr>
                              <tr>
                                <td className="px-3 py-1.5 text-slate-700">
                                  {t.bill.sgstLabel} ({snapshot.trip.gst_rate / 2}%)
                                </td>
                                <td className="px-3 py-1.5 text-right font-medium">
                                  {formatINR(snapshot.amounts.sgst)}
                                </td>
                              </tr>
                            </>
                          )}
                        </>
                      ) : null}

                      {bookingFeeAmount > 0 && !separateBookingFeeBillNo ? (
                        <tr className="bg-amber-50/40">
                          <td className="px-3 py-1.5 text-slate-700">
                            <span className="font-medium">
                              {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {t.bookingV3.advanceOptions.bookingFeeNotice}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right font-medium">
                            {formatINR(bookingFeeAmount)}
                          </td>
                        </tr>
                      ) : null}
                    </>
                  )}

                  <tr className="border-t-2 border-[#0B1F3A] bg-amber-50/70 font-extrabold text-[#0B1F3A]">
                    <td className="px-3 py-2.5">{t.bookings.totalLabel}</td>
                    <td className="px-3 py-2.5 text-right text-base">
                      {formatINR(snapshot.amounts.total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-700">
              <strong>{t.bill.totalInWordsLabel}:</strong>{' '}
              {amountToIndianWords(snapshot.amounts.total)}
            </p>
          </section>
        ) : null}

        {/* Payments & Balance Summary */}
        <section className="bill-no-break grid gap-4 border-t border-slate-200 py-3.5 text-xs sm:grid-cols-2">
          <div>
            <h2 className="mb-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {t.bill.paymentsHeading}
            </h2>
            {visiblePayments.length === 0 ? (
              <p className="text-slate-500">{t.bill.noPayments}</p>
            ) : (
              <ul className="space-y-1 text-slate-700 tabular-nums">
                {visiblePayments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>
                      {p.receipt_number ? `[${p.receipt_number}] ` : ''}
                      {formatDateDDMMYYYY(p.paid_on)} ·{' '}
                      {t.bookings.paymentModes[p.mode]}
                      {p.reference ? ` (${p.reference})` : ''}
                      {p.allocation === 'booking_fee' || p.adjusts_bill === false
                        ? ` — ${t.bill.nonDeductedAdvanceNote}`
                        : ''}
                      {p.note ? ` · ${p.note}` : ''}
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${
                        Number(p.amount) < 0 ? 'text-amber-700' : ''
                      }`}
                    >
                      {formatINR(Number(p.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 tabular-nums">
            {adjustablePaid > 0 ? (
              <div className="flex justify-between text-slate-700">
                <span>
                  {t.bill.advanceSectionLabel} ({t.settlement.advanceDeductedLabel})
                </span>
                <span>{formatINR(adjustablePaid)}</span>
              </div>
            ) : null}
            {bookingFeePaid > 0 ? (
              <div className="flex justify-between text-slate-700">
                <span>
                  {t.bookingV3.paymentAllocations.booking_fee} ({t.bill.nonDeductedAdvanceNote})
                </span>
                <span>{formatINR(bookingFeePaid)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-slate-700">
              <span>{t.bookings.paidLabel}</span>
              <span className="font-semibold text-emerald-700">
                {formatINR(totalReceived)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-extrabold text-[#0B1F3A]">
              <span>
                {excessPayment > 0
                  ? t.bookingV3.statuses.payment.overpaid
                  : t.bill.amountDueLabel}
              </span>
              <span>
                {isCancelledBooking
                  ? `${formatINR(finance?.refundDue ?? 0)} (${t.bookings.cancelledAdvanceRetained})`
                  : excessPayment > 0
                    ? formatINR(excessPayment)
                    : balanceDue <= 0
                      ? t.bill.fullyPaidBadge
                      : formatINR(balanceDue)}
              </span>
            </div>
          </div>
        </section>

        {/* Bank Details, Terms & Notes */}
        {snapshot.owner.bank_details ||
        snapshot.owner.bill_terms ||
        snapshot.trip.note ? (
          <section className="bill-no-break grid gap-3 border-t border-slate-200 py-3 text-[11px] text-slate-700 sm:grid-cols-2">
            {snapshot.owner.bank_details ? (
              <div>
                <p className="font-bold text-[#0B1F3A] uppercase">
                  {t.bill.bankDetailsHeading}
                </p>
                <p className="whitespace-pre-line">{snapshot.owner.bank_details}</p>
              </div>
            ) : null}

            {snapshot.owner.bill_terms || snapshot.trip.note ? (
              <div className="space-y-1">
                {snapshot.owner.bill_terms ? (
                  <div>
                    <p className="font-bold text-[#0B1F3A] uppercase">
                      {t.bill.termsHeading}
                    </p>
                    <p className="whitespace-pre-line">
                      {snapshot.owner.bill_terms}
                    </p>
                  </div>
                ) : null}
                {snapshot.trip.note ? (
                  <p>
                    <strong>{t.bill.notesLabel}:</strong> {snapshot.trip.note}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* UPI QR + Signatures */}
        <footer className="bill-no-break mt-2 space-y-4 border-t border-slate-200 pt-3.5">
          {upiUri && qrDataUrl && !isCancelledBooking && balanceDue > 0 ? (
            <div className="inline-flex items-center gap-3 rounded-xl border border-slate-300 bg-slate-50 p-2.5">
              <img
                src={qrDataUrl}
                alt="UPI Payment QR"
                width={96}
                height={96}
                className="h-24 w-24 shrink-0 rounded-lg border border-slate-200 bg-white p-1"
              />
              <div className="space-y-0.5 text-[11px] text-slate-700">
                <p className="font-bold text-[#0B1F3A]">{t.bill.scanToPay}</p>
                <p>
                  {t.bill.upiPayeeLabel}:{' '}
                  <strong>{snapshot.owner.business_name}</strong>
                </p>
                <p className="font-mono">
                  {t.bill.upiIdLabel}: {snapshot.owner.upi_id}
                </p>
                <p className="text-sm font-extrabold text-[#0B1F3A] tabular-nums">
                  {formatINR(balanceDue)}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 pt-3 text-xs text-slate-700 min-[420px]:grid-cols-2 print:grid-cols-2">
            <div className="min-w-0 text-center">
              <div className="mx-auto mb-1 flex h-14 w-40 max-w-full items-end justify-center overflow-hidden">
                {signatureUrl ? (
                  <img
                    src={signatureUrl}
                    alt={t.bill.ownerSign}
                    width={160}
                    height={56}
                    className="h-14 w-40 object-contain object-bottom"
                  />
                ) : null}
              </div>
              <div className="border-t border-slate-400 pt-1 font-semibold text-[#0B1F3A]">
                {t.bill.ownerSign}
              </div>
            </div>

            <div className="min-w-0 text-center">
              <div className="h-14" />
              <div className="border-t border-slate-400 pt-1">
                {t.bill.customerSign}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
