import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DeleteRecordModal } from '../components/DeleteRecordModal';
import { BookingsIcon, SearchIcon } from '../components/Icons';
import { Page } from '../components/Page';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import {
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
} from '../lib/customerBalance';
import {
  calculateBookingFinance,
  fromPaise,
  toPaise,
  type DetailedPaymentStatus,
} from '../lib/fare';
import { formatDateDDMMYYYY, formatINR } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { BillRecord, BookingWithRelations, PaymentSummary } from '../types/database';

interface BillWithBooking extends BillRecord {
  booking: BookingWithRelations | null;
}

type BillsFilter =
  'all' | 'draft' | 'finalized' | 'adjusted' | 'fully_paid' | 'partially_paid' | 'unpaid';

export function BillsPage() {
  const { profile } = useAuth();
  const { t } = usePreferences();
  const { showToast } = useToast();

  const [bills, setBills] = useState<BillWithBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BillsFilter>('all');

  // Shared RecordPaymentModal + Receipt state
  const [payTarget, setPayTarget] = useState<BillWithBooking | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{
    booking: BookingWithRelations;
    payment: PaymentSummary;
    remaining: number;
  } | null>(null);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<BillWithBooking | null>(null);

  const loadBills = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('bills')
        .select(
          '*, booking:bookings(*, vehicle:vehicles(id, name, reg_number, color, fuel_type), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*))',
        )
        .order('created_at', { ascending: false });

      if (fetchErr) {
        setError(fetchErr.message);
      } else {
        setBills(
          ((data ?? []) as unknown as BillWithBooking[]).filter(
            (b) => b.status !== 'draft' || b.booking?.status === 'completed',
          ),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBills();
  }, [loadBills]);

  const bookingFeeBillSet = useMemo(() => {
    const s = new Set<string>();
    for (const b of bills) {
      if (
        (b.invoice_kind === 'booking_fee' || b.snapshot?.invoice_kind === 'booking_fee') &&
        b.status !== 'replaced' &&
        b.status !== 'cancelled'
      ) {
        s.add(b.booking_id);
      }
    }
    return s;
  }, [bills]);

  const enriched = useMemo(
    () =>
      bills.map((bill) => {
        const payments = bill.booking?.payments ?? [];
        const snap = bill.snapshot;
        const kind = bill.invoice_kind ?? snap?.invoice_kind ?? 'final';
        const isBookingFeeBill = kind === 'booking_fee';
        const bookingObj = bill.booking;

        const finance = isBookingFeeBill
          ? calculateBookingFinance({
              fareInput: {
                fare_type: 'fixed',
                rate: 0,
                min_km: 0,
                base_price: 0,
                free_km: 0,
                fixed_price: 0,
                estimated_km: 0,
                start_odo: null,
                end_odo: null,
                driver_charge: 0,
                toll: 0,
                parking: 0,
                night_halt: 0,
                discount: 0,
                booking_fee: Number(
                  bill.total_amount ?? snap?.amounts?.total ?? snap?.amounts?.booking_fee ?? 0,
                ),
              },
              bookingStatus:
                bill.status === 'cancelled' || bookingObj?.status === 'cancelled'
                  ? 'cancelled'
                  : 'confirmed',
              journeyStatus: bookingObj ? resolveIndependentJourneyStatus(bookingObj) : 'completed',
              payments: payments.filter(
                (p) => p.allocation === 'booking_fee' || p.category === 'booking_fee',
              ),
            })
          : calculateBookingFinance({
              fareInput: {
                fare_type: 'fixed',
                rate: 0,
                min_km: 0,
                base_price: 0,
                free_km: 0,
                fixed_price: Number(snap?.amounts?.fare ?? 0),
                estimated_km: Number(snap?.trip?.km ?? 0),
                start_odo: snap?.trip?.start_odo ?? null,
                end_odo: snap?.trip?.end_odo ?? null,
                driver_charge: Number(snap?.trip?.driver_charge ?? 0),
                toll: Number(snap?.trip?.toll ?? 0),
                parking: Number(snap?.trip?.parking ?? 0),
                night_halt: Number(snap?.trip?.night_halt ?? 0),
                waiting_charges: Number(snap?.trip?.waiting_charges ?? 0),
                extra_km_charges: Number(snap?.trip?.extra_km_charges ?? 0),
                other_charge: Number(snap?.trip?.other_charge ?? 0),
                discount: Number(snap?.amounts?.discount ?? 0),
                discount_type: 'fixed',
                discount_value: Number(snap?.amounts?.discount ?? 0),
                gst_enabled: Boolean(snap?.trip?.gst_enabled),
                gst_rate: Number(snap?.trip?.gst_rate ?? 0),
                booking_fee: bookingFeeBillSet.has(bill.booking_id)
                  ? 0
                  : Number(snap?.amounts?.booking_fee ?? snap?.trip?.booking_fee ?? 0),
              },
              gstType: snap?.trip?.gst_type ?? 'cgst_sgst',
              bookingStatus:
                bill.status === 'cancelled' || bookingObj?.status === 'cancelled'
                  ? 'cancelled'
                  : bookingObj
                    ? resolveIndependentBookingStatus(bookingObj)
                    : 'confirmed',
              journeyStatus: bookingObj ? resolveIndependentJourneyStatus(bookingObj) : 'completed',
              payments: bookingFeeBillSet.has(bill.booking_id)
                ? payments.filter(
                    (p) => p.allocation !== 'booking_fee' && p.category !== 'booking_fee',
                  )
                : payments,
              retainedAdvance: bookingObj?.retained_advance,
              retainedBookingFee: bookingObj?.retained_booking_fee,
              refundStatus: bookingObj?.refund_status,
            });

        return {
          bill,
          totalAmt: Number(bill.total_amount ?? finance.grandTotalPayable),
          finance,
          isBookingFeeBill,
        };
      }),
    [bills, bookingFeeBillSet],
  );

  // Totals exclude replaced & cancelled bills, and never double-count separate booking-fee invoices
  const totals = useMemo(() => {
    let billedP = 0;
    let receivedP = 0;
    let pendingP = 0;
    for (const item of enriched) {
      if (item.bill.status === 'replaced') continue;
      if (item.bill.status !== 'cancelled' && item.bill.booking?.status !== 'cancelled') {
        billedP += toPaise(item.totalAmt);
        pendingP += toPaise(item.finance.totalOutstanding);
      }
      receivedP += toPaise(item.finance.netPaymentsReceived);
    }
    return {
      totalBilled: fromPaise(billedP),
      totalReceived: fromPaise(receivedP),
      totalPending: fromPaise(pendingP),
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ bill, finance }) => {
      if (filter !== 'all') {
        if (bill.status === 'replaced') return false;
        if (filter === 'draft' || filter === 'finalized' || filter === 'adjusted') {
          if (bill.status !== filter) return false;
        } else {
          if (bill.status === 'cancelled' || bill.booking?.status === 'cancelled') {
            return false;
          }
          if (finance.paymentStatus !== filter) return false;
        }
      }

      if (!q) return true;
      const hay = [
        bill.bill_number,
        bill.bill_date,
        bill.booking?.booking_number,
        formatDateDDMMYYYY(bill.bill_date),
        bill.snapshot?.customer?.name,
        bill.snapshot?.customer?.phone,
        bill.snapshot?.vehicle?.name,
        bill.snapshot?.vehicle?.reg_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [enriched, filter, search]);

  async function handleConfirmDeleteBill() {
    if (!supabase || !deleteTarget) return;
    const { error: delErr } = await supabase.from('bills').delete().eq('id', deleteTarget.id);
    if (delErr) {
      throw new Error(delErr.message);
    }
    setBills((prev) => prev.filter((b) => b.id !== deleteTarget.id));
    setDeleteTarget(null);
  }

  function paymentBadgeClass(ps: DetailedPaymentStatus): string {
    if (ps === 'fully_paid') {
      return 'border border-[var(--success)]/35 bg-[var(--success-soft)] text-[var(--success)]';
    }
    if (ps === 'partially_paid') {
      return 'border border-[var(--warning)]/35 bg-[var(--warning-soft)] text-[var(--warning)]';
    }
    if (ps === 'overpaid' || ps === 'refund_due') {
      return 'border border-[var(--info)]/35 bg-[var(--info-soft)] text-[var(--info)]';
    }
    return 'border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]';
  }

  const filterChips: Array<{ key: BillsFilter; label: string }> = [
    { key: 'all', label: t.bill.billsList.allFilter },
    { key: 'finalized', label: t.bill.finalizedBadge },
    { key: 'adjusted', label: t.bookingV3.statuses.invoice.adjusted },
    { key: 'draft', label: t.bill.draftBadge },
    { key: 'fully_paid', label: t.bookingV3.statuses.payment.fully_paid },
    { key: 'partially_paid', label: t.bookingV3.statuses.payment.partially_paid },
    { key: 'unpaid', label: t.bookingV3.statuses.payment.unpaid },
  ];

  return (
    <Page title={t.bill.billsList.title} subtitle={t.bill.billsList.subtitle}>
      {/* Top Summary Totals */}
      {bills.length > 0 ? (
        <section className="journey-kpis grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--card-radius)] border border-[var(--accent)]/40 bg-[var(--primary)] p-4 text-[var(--on-primary)] shadow-[var(--shadow-sm)]">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              {t.bill.billsList.totalBilledLabel}
            </p>
            <p className="mt-1 font-heading text-2xl font-extrabold tabular-nums">
              {formatINR(totals.totalBilled)}
            </p>
          </div>
          <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {t.bill.billsList.totalReceivedLabel}
            </p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--success)] tabular-nums">
              {formatINR(totals.totalReceived)}
            </p>
          </div>
          <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {t.bill.billsList.totalPendingLabel}
            </p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-[var(--warning)] tabular-nums">
              {formatINR(totals.totalPending)}
            </p>
          </div>
        </section>
      ) : null}

      {/* Search & Filters */}
      {bills.length > 0 ? (
        <div className="space-y-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.bill.billsList.searchPlaceholder}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-20 pl-11 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-1 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg px-2.5 text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.common.clear}
              </button>
            ) : null}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {filterChips.map(({ key, label }) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {loading ? (
        <LoadingState variant="bills" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadBills()} />
      ) : bills.length === 0 ? (
        <EmptyState
          icon={<BookingsIcon className="h-7 w-7" />}
          title={t.bill.billsList.emptyTitle}
          description={t.bill.billsList.emptyDesc}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-7 w-7" />}
          title={t.bookings.noFilterTitle}
          description={t.bookings.noFilterDescription}
        />
      ) : (
        <div className="grid gap-3.5">
          {filtered.map(({ bill, totalAmt, finance, isBookingFeeBill }) => (
            <article
              key={bill.id}
              className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] shadow-[var(--shadow-sm)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={
                        bill.booking && bill.booking.status !== 'completed'
                          ? '/bookings/' + bill.booking_id
                          : '/bills/' + bill.id
                      }
                      className="font-mono text-base font-extrabold text-[var(--text)] underline-offset-2 hover:text-[var(--accent)] hover:underline"
                    >
                      {bill.bill_number}
                    </Link>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[var(--text-muted)]">
                      {t.bookingV3.statuses.invoice[
                        bill.status === 'replaced' ? 'adjusted' : bill.status
                      ] ?? bill.status}
                    </span>
                    {isBookingFeeBill ? (
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text)]">
                        {t.bookingV3.paymentAllocations.booking_fee}
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${paymentBadgeClass(
                        finance.paymentStatus,
                      )}`}
                    >
                      {t.bookingV3.statuses.payment[finance.paymentStatus]}
                    </span>
                  </div>
                  <p className="mt-1 font-heading text-sm font-bold text-[var(--text)]">
                    {bill.snapshot?.customer?.name ?? '—'}
                    {bill.snapshot?.vehicle?.name
                      ? ` · ${bill.snapshot.vehicle.name} (${bill.snapshot.vehicle.reg_number})`
                      : ''}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {formatDateDDMMYYYY(bill.bill_date)}
                    {bill.booking?.booking_number ? ` · ${bill.booking.booking_number}` : ''}
                    {bill.snapshot?.trip?.pickup ? ` · ${bill.snapshot.trip.pickup}` : ''}
                    {bill.snapshot?.trip?.drop_place ? ` → ${bill.snapshot.trip.drop_place}` : ''}
                    {bill.print_count > 0
                      ? ` · ${bill.print_count} ${t.bill.billsList.printsLabel}`
                      : ''}
                  </p>
                </div>

                <div className="text-right text-xs tabular-nums">
                  <p className="text-[var(--text-muted)]">
                    {t.bookings.totalLabel}:{' '}
                    <strong className="text-sm text-[var(--text)]">{formatINR(totalAmt)}</strong>
                  </p>
                  <p className="font-semibold text-[var(--success)]">
                    {t.bookings.paidLabel}: {formatINR(finance.netPaymentsReceived)}
                  </p>
                  {finance.totalOutstanding > 0 ? (
                    <p className="font-bold text-[var(--warning)]">
                      {t.bookings.balanceLabel}: {formatINR(finance.totalOutstanding)}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={
                    bill.booking && bill.booking.status !== 'completed'
                      ? '/bookings/' + bill.booking_id
                      : '/bills/' + bill.id
                  }
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
                >
                  {bill.status === 'finalized' &&
                  bill.print_count > 0 &&
                  bill.booking?.status === 'completed'
                    ? t.bill.reprintButton
                    : t.bookings.detail.billButton}
                </Link>

                {finance.totalOutstanding > 0 &&
                bill.booking &&
                bill.booking.status === 'completed' &&
                bill.status !== 'replaced' &&
                bill.status !== 'cancelled' ? (
                  <button
                    type="button"
                    onClick={() => setPayTarget(bill)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--success)] px-3.5 text-xs font-bold text-[var(--on-success)] hover:opacity-90"
                  >
                    {t.bookingV3.actions.recordPayment}
                  </button>
                ) : null}

                {bill.status === 'draft' && !bill.finalized_at && !bill.first_printed_at && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(bill)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger)]"
                  >
                    {t.common.delete}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {payTarget?.booking ? (
        <RecordPaymentModal
          open={Boolean(payTarget)}
          booking={payTarget.booking}
          invoiceId={payTarget.id}
          initialMode={payTarget.invoice_kind === 'booking_fee' ? 'booking_fee' : 'collect'}
          onClose={() => setPayTarget(null)}
          onSaved={(savedPay, queued) => {
            const targetBooking = payTarget.booking!;
            const existingFinance = enriched.find((item) => item.bill.id === payTarget.id)?.finance;
            const prevOutP = toPaise(existingFinance?.totalOutstanding ?? 0);
            const nextRemaining = fromPaise(
              Math.max(0, prevOutP - toPaise(Number(savedPay.amount ?? 0))),
            );
            setPayTarget(null);
            if (!queued) {
              setReceiptInfo({
                booking: targetBooking,
                payment: savedPay,
                remaining: nextRemaining,
              });
            } else {
              showToast({ message: t.bookingV3.sync.pendingBanner });
            }
            void loadBills();
          }}
        />
      ) : null}

      <PaymentReceiptModal
        open={Boolean(receiptInfo)}
        booking={receiptInfo?.booking ?? null}
        payment={receiptInfo?.payment ?? null}
        businessName={profile?.business_name || t.appName}
        remainingBalance={receiptInfo?.remaining ?? 0}
        onClose={() => setReceiptInfo(null)}
      />

      <DeleteRecordModal
        open={Boolean(deleteTarget)}
        finalizedBillNumber={deleteTarget?.status === 'finalized' ? deleteTarget.bill_number : null}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDeleteBill}
      />
    </Page>
  );
}
