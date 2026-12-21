import './invoice.css';
import { Icon } from './Icon';
import type { BillCategory } from '../lib/billLinks';
import { formatTripScheduleSpan } from '../lib/dateRangeIst';
import type { BookingFinancialSummary, SettlementSummary } from '../lib/fare';
import { formatDateDDMMYYYY, formatINR } from '../lib/format';
import { amountToIndianWords } from '../lib/rupeesWords';
import type { TranslationBundle } from '../i18n/translations';
import type {
  BillRecord,
  BillSnapshot,
  PaymentSummary,
} from '../types/database';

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
    !isBookingFeeInvoice &&
    (snapshot.trip.fare_type !== 'fixed' || usingActualKm);

  const fareFormulaText = (() => {
    switch (snapshot.trip.fare_type) {
      case 'per_km':
        return `${t.bookings.fareTypes.per_km}: ${snapshot.trip.km} km × ${formatINR(snapshot.trip.rate)}/km`;
      case 'base_km':
        return `${t.bookings.fareTypes.base_km}: ${formatINR(snapshot.trip.base_price)}${
          snapshot.trip.free_km > 0 ? ` (${snapshot.trip.free_km} free km)` : ''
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
    {
      label: t.bookings.driverChargeLabel,
      amount: snapshot.trip.driver_charge,
    },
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
  const businessInitial = (
    snapshot.owner.business_name.trim()[0] ?? 'S'
  ).toUpperCase();

  const visiblePayments = paymentsList.filter(
    (p) =>
      p.transaction_status !== 'reversed' && p.transaction_status !== 'failed',
  );

  const statusLabel = (() => {
    if (statusLabelOverride) return statusLabelOverride;
    if (bill.status === 'adjusted')
      return t.bookingV3.statuses.invoice.adjusted;
    if (bill.status === 'finalized') return t.bill.finalizedBadge;
    if (bill.status === 'replaced') return t.bill.replacedBadge;
    if (bill.status === 'cancelled')
      return t.bookingV3.statuses.invoice.cancelled;
    return t.bill.draftBadge;
  })();

  const adjustablePaid = finance
    ? finance.adjustableFarePayments + finance.legacyNonAdjustedPayments
    : settlement.deductedAdvance;
  const bookingFeePaid = finance
    ? finance.bookingFeePayments
    : settlement.nonDeductedAdvance;
  const totalReceived = finance
    ? finance.netPaymentsReceived
    : settlement.totalReceived;
  const balanceDue = finance
    ? finance.totalOutstanding
    : settlement.balancePending;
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

  const { owner, customer, trip } = snapshot;
  const cancelled =
    isCancelledBooking ||
    bill.status === 'cancelled' ||
    billCategory === 'cancelled';
  const paid = !cancelled && excessPayment <= 0 && balanceDue <= 0;
  const label = cancelled
    ? t.customers.refundDueLabel
    : excessPayment > 0
      ? t.bookingV3.statuses.payment.overpaid
      : t.bill.amountDueLabel;
  const value = cancelled
    ? formatINR(finance?.refundDue ?? 0)
    : excessPayment > 0
      ? formatINR(excessPayment)
      : paid
        ? t.bill.fullyPaidBadge
        : formatINR(balanceDue);
  return (
    <article data-paper="invoice" id="bill-sheet" className="sb-invoice">
      <header>
        <svg
          className="iv-lines"
          viewBox="0 0 420 160"
          aria-hidden="true"
          fill="none"
        >
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${195 - i * 4} C175 ${116 - i * 6} 146 ${323 - i * 14} 310 ${70 - i * 6} Q340 ${24 - i * 4} 430 ${32 - i * 5}`}
              stroke="currentColor"
              strokeWidth=".85"
            />
          ))}
        </svg>
        <div className="iv-identity">
          {logoUrl ? (
            <img src={logoUrl} alt={owner.business_name} />
          ) : (
            <span className="iv-mono">{businessInitial}</span>
          )}
          <div>
            <h1>{owner.business_name}</h1>
            {ownerAddr && <p>{ownerAddr}</p>}
            {ownerPhones && (
              <p>
                {t.bill.phonePrefix} {ownerPhones}
              </p>
            )}
            {owner.email && <p>{owner.email}</p>}
            {trip.gst_enabled && owner.gstin && (
              <p>
                {t.bill.gstinLabel} {owner.gstin}{' '}
                {owner.sac_code && (
                  <>
                    {' '}
                    · {t.bill.sacLabel} {owner.sac_code}
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        <aside>
          <strong>{documentTitle}</strong>
          <span>{statusLabel}</span>
        </aside>
      </header>
      {!cancelled && !isBookingFeeInvoice && !paymentReceiptMode && (
        <div className="iv-summary54">
          <div>
            <small>{t.bookings.totalLabel}</small>
            <strong>{formatINR(snapshot.amounts.total)}</strong>
          </div>
          <div>
            <small>{t.bookings.paidLabel}</small>
            <strong>{formatINR(totalReceived)}</strong>
          </div>
          <div data-paid={paid}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        </div>
      )}
      <section className="iv-meta">
        <div>
          <small>{t.bill.billNoLabel}</small>
          <b>{bill.bill_number}</b>
        </div>
        <div>
          <small>{t.bill.billDateLabel}</small>
          <b>{formatDateDDMMYYYY(bill.bill_date)}</b>
        </div>
        {trip.booking_number && (
          <div>
            <small>{t.bookingV3.fields.bookingId}</small>
            <b>{trip.booking_number}</b>
          </div>
        )}
        {(trip.booking_date || trip.booking_created_at) && (
          <div>
            <small>{t.bill.bookingDateLabel}</small>
            <b>
              {formatDateDDMMYYYY(trip.booking_date ?? trip.booking_created_at)}
            </b>
          </div>
        )}
      </section>
      <div className="iv-body">
        <section className="iv-details">
          <div>
            <h2>
              <Icon name="user" size={16} />
              {t.bill.billedToLabel}
            </h2>
            <strong>{customer.name}</strong>
            {customer.phone && (
              <p>
                {[customer.phone, customer.alternate_phone]
                  .filter(Boolean)
                  .join(' / ')}
              </p>
            )}
            {customer.address && <p>{customer.address}</p>}
            {trip.gst_enabled && customer.gstin && (
              <p>
                {t.bill.gstinLabel} {customer.gstin}
              </p>
            )}
          </div>
          <div>
            {vehiclePhotoUrl && (
              <img
                className="iv-car"
                alt={snapshot.vehicle.name}
                src={vehiclePhotoUrl}
              />
            )}
            <h2>
              <Icon name="car" size={16} />
              {t.bill.vehicleTripLabel}
            </h2>
            {vehiclesList.map((v, i) => (
              <div key={i}>
                <strong>{v.name}</strong>
                <p>
                  {v.reg_number}
                  {v.fuel_type && <> · {t.vehicles.fuelTypes[v.fuel_type]}</>}
                </p>
              </div>
            ))}
          </div>
        </section>
        <section className="iv-route">
          <Icon name="route" size={24} />
          <div>
            <strong>{routeString}</strong>
            <p>
              {formatTripScheduleSpan(
                trip.actual_start_at ?? trip.start_at,
                trip.actual_return_at ?? trip.end_at,
              )}
            </p>
            {showKmDetails && (
              <p>
                {usingActualKm && (
                  <>
                    {t.bill.meterReadingLabel} {trip.start_odo} → {trip.end_odo}{' '}
                    km ·{' '}
                  </>
                )}
                {t.bill.totalKmLabel} {trip.km} km (
                {usingActualKm ? t.bill.actualLabel : t.bill.estimatedLabel})
              </p>
            )}
          </div>
        </section>
        {!isBookingFeeInvoice && separateBookingFeeBillNo && (
          <p>
            {t.bookingV3.advanceOptions.bookingFeeAmountLabel}{' '}
            <b>{separateBookingFeeBillNo}</b> ·{' '}
            {t.bookingV3.advanceOptions.bookingFeeNotice}
          </p>
        )}
        {!paymentReceiptMode && (
          <section className="iv-items">
            <h2>
              <Icon name="receipt" size={16} />
              {t.bill.chargesHeading}
            </h2>
            <table>
              <thead>
                <tr>
                  <th>{t.bill.descriptionCol}</th>
                  <th>{t.bill.amountCol}</th>
                </tr>
              </thead>
              <tbody>
                {isBookingFeeInvoice ? (
                  <tr>
                    <td>
                      <span>
                        {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                      </span>
                      <span>{t.bookingV3.advanceOptions.bookingFeeNotice}</span>
                    </td>
                    <td>
                      {formatINR(bookingFeeAmount || snapshot.amounts.total)}
                    </td>
                  </tr>
                ) : (
                  <>
                    <tr>
                      <td>
                        <span>{t.bill.fareLineLabel}</span>
                        <span>
                          {fareFormulaText}
                          {snapshot.trip.fare_type === 'base_km' &&
                            snapshot.trip.journey_type !== 'local' && (
                              <small className="block">
                                {snapshot.trip.trip_type === 'round_trip'
                                  ? 'Round trip'
                                  : 'One way'}{' '}
                                · Estimated {snapshot.trip.estimated_km} km ·
                                Billed {snapshot.trip.km} km
                              </small>
                            )}
                        </span>
                      </td>
                      <td>{formatINR(snapshot.amounts.fare)}</td>
                    </tr>

                    {extraLines.map((ex, i) => (
                      <tr key={i}>
                        <td>{ex.label}</td>
                        <td>{formatINR(ex.amount)}</td>
                      </tr>
                    ))}

                    {snapshot.amounts.discount > 0 ? (
                      <tr>
                        <td>
                          {t.bookings.discountSummaryLabel}
                          {snapshot.trip.discount_type === 'percentage' &&
                          snapshot.trip.discount_value
                            ? ` (${snapshot.trip.discount_value}%)`
                            : ''}
                        </td>
                        <td>-{formatINR(snapshot.amounts.discount)}</td>
                      </tr>
                    ) : null}

                    {snapshot.trip.gst_enabled ? (
                      <>
                        <tr>
                          <td>{t.bill.subtotalLabel}</td>
                          <td>{formatINR(snapshot.amounts.subtotal)}</td>
                        </tr>
                        {snapshot.trip.gst_type === 'igst' ? (
                          <tr>
                            <td>
                              {t.bill.igstLabel} ({snapshot.trip.gst_rate}%)
                            </td>
                            <td>{formatINR(snapshot.amounts.igst)}</td>
                          </tr>
                        ) : (
                          <>
                            <tr>
                              <td>
                                {t.bill.cgstLabel} ({snapshot.trip.gst_rate / 2}
                                %)
                              </td>
                              <td>{formatINR(snapshot.amounts.cgst)}</td>
                            </tr>
                            <tr>
                              <td>
                                {t.bill.sgstLabel} ({snapshot.trip.gst_rate / 2}
                                %)
                              </td>
                              <td>{formatINR(snapshot.amounts.sgst)}</td>
                            </tr>
                          </>
                        )}
                      </>
                    ) : null}

                    {bookingFeeAmount > 0 && !separateBookingFeeBillNo ? (
                      <tr>
                        <td>
                          <span>
                            {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                          </span>
                          <span>
                            {t.bookingV3.advanceOptions.bookingFeeNotice}
                          </span>
                        </td>
                        <td>{formatINR(bookingFeeAmount)}</td>
                      </tr>
                    ) : null}
                  </>
                )}

                <tr>
                  <td>{t.bookings.totalLabel}</td>
                  <td>{formatINR(snapshot.amounts.total)}</td>
                </tr>
              </tbody>
            </table>
            <p className="iv-words">
              <b>{t.bill.totalInWordsLabel}</b> ·{' '}
              {amountToIndianWords(snapshot.amounts.total)}
            </p>
          </section>
        )}
        <section className="iv-money">
          <div>
            <h2>
              <Icon name="wallet" size={16} />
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
                      {p.reference
                        ? /^PTM-/i.test(p.reference)
                          ? ' · Paytm ••••' + p.reference.slice(-4)
                          : p.mode === 'upi' && /^\d{12}$/.test(p.reference)
                            ? ' · UTR ••••' + p.reference.slice(-4)
                            : ' (' + p.reference + ')'
                        : ''}
                      {p.allocation === 'booking_fee' ||
                      p.adjusts_bill === false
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

          <aside>
            {adjustablePaid > 0 && adjustablePaid !== totalReceived && (
              <p>
                <span>{t.bill.farePaidLabel}</span>
                <b>{formatINR(adjustablePaid)}</b>
              </p>
            )}
            {bookingFeePaid > 0 && (
              <p>
                <span>
                  {t.bookingV3.paymentAllocations.booking_fee} (
                  {t.bill.nonDeductedAdvanceNote})
                </span>
                <b>{formatINR(bookingFeePaid)}</b>
              </p>
            )}
            <p>
              <span>{t.bookings.paidLabel}</span>
              <b>{formatINR(totalReceived)}</b>
            </p>
            <div className="iv-due" data-paid={paid}>
              <span>{label}</span>
              <strong>
                {paid && <Icon name="checkCircle" size={18} />}
                {value}
              </strong>
            </div>
          </aside>
        </section>
        {upiUri &&
          qrDataUrl &&
          !cancelled &&
          bill.status !== 'replaced' &&
          balanceDue > 0 && (
            <section className="iv-upi">
              <img src={qrDataUrl} width="112" height="112" alt="UPI QR" />
              <div>
                <h2>
                  <Icon name="qrCode" size={16} />
                  {t.bill.scanToPay}
                </h2>
                <strong>{formatINR(balanceDue)}</strong>
                <p>
                  {t.bill.upiPayeeLabel} · {owner.business_name}
                </p>
                <p>
                  {t.bill.upiIdLabel} · {owner.upi_id}
                </p>
              </div>
            </section>
          )}
        {(owner.bank_details || owner.bill_terms || trip.note) && (
          <section className="iv-notes">
            {owner.bank_details && (
              <div>
                <h2>{t.bill.bankDetailsHeading}</h2>
                <p>{owner.bank_details}</p>
              </div>
            )}
            {(owner.bill_terms || trip.note) && (
              <div>
                {owner.bill_terms && (
                  <>
                    <h2>{t.bill.termsHeading}</h2>
                    <p>{owner.bill_terms}</p>
                  </>
                )}
                {trip.note && (
                  <p>
                    <b>{t.bill.notesLabel}</b> · {trip.note}
                  </p>
                )}
              </div>
            )}
          </section>
        )}
        <footer>
          <div>
            <div>
              {signatureUrl && (
                <img src={signatureUrl} alt={t.bill.ownerSign} />
              )}
            </div>
            {t.bill.ownerSign}
          </div>
          <div>
            <div />
            {t.bill.customerSign}
          </div>
        </footer>
        <div className="iv-end">
          <span className={CATEGORY_STAMP_STYLE[billCategory]}>
            {billCategoryLabel}
          </span>
          <img src="/brand/generated/logo-light.png" alt={t.bill.poweredBy} />
        </div>
      </div>
    </article>
  );
}
