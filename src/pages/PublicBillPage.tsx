import {separateInvoiceTotal} from '../lib/fare';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { BillDocument } from '../components/BillDocument';
import { BookingReceiptSheet } from '../components/BookingReceiptSheet';
import { BrandLogo } from '../components/BrandLogo';
import { Icon } from '../components/Icon';
import { EmptyState, LoadingState } from '../components/StateView';
import { usePreferences } from '../context/PreferencesContext';
import { buildUpiUri, classifyBillCategory } from '../lib/billLinks';
import { calculateBookingFinance, calculateSettlementSummary } from '../lib/fare';
import { toISTDateInput } from '../lib/format';
import { supabase } from '../lib/supabase';
import type {
  BillSnapshot,
  BillStatus,
  BookingStatus,
  InvoiceKind,
  PaymentSummary,
} from '../types/database';

interface PublicBillPayload {
  bill: {
    id: string;
    bill_number: string;
    status: BillStatus;
    invoice_kind?: InvoiceKind;
    bill_date: string;
    snapshot: BillSnapshot;
    total_amount: number;
    finalized_at: string | null;
  };
  booking_status: BookingStatus;
  payments: PaymentSummary[];
}

export function PublicBillPage() {
  const { billId } = useParams<{ billId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t') ?? '';
  const { t } = usePreferences();

  const [payload, setPayload] = useState<PublicBillPayload | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setPayload(null);
      setError(null);
      if (!supabase || !billId || !token) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const { data, error: rpcErr } = await supabase.rpc('get_public_bill', {
          p_bill_id: billId,
          p_token: token,
        });
        if (!active) return;
        if (rpcErr) {
          setError(rpcErr.message);
        } else {
          const result = data as PublicBillPayload | null;
          const snapshot = result?.bill?.snapshot;
          setPayload(snapshot?.trip && snapshot.amounts && snapshot.owner &&
            snapshot.customer && snapshot.vehicle && Array.isArray(result?.payments) ? result : null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [billId, token]);

  const finance = useMemo(() => {
    if (!payload) return null;
    const snap = payload.bill.snapshot;
    const kind = payload.bill.invoice_kind ?? snap.invoice_kind ?? 'final';
    if (kind === 'booking_fee') {
      const feeTarget = Number(
        snap.amounts.total ?? snap.amounts.booking_fee ?? snap.trip.booking_fee ?? 0,
      );
      return calculateBookingFinance({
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
          booking_fee: feeTarget,
        },
        bookingStatus: payload.booking_status === 'cancelled' ? 'cancelled' : 'confirmed',
        journeyStatus: payload.booking_status === 'completed' ? 'completed' : 'not_started',
        payments: payload.payments.filter(
          (p) => p.allocation === 'booking_fee' || p.category === 'booking_fee',
        ),
      });
    }
    return calculateBookingFinance({
      fareInput: {
        fare_type: 'fixed',
        rate: 0,
        min_km: 0,
        base_price: 0,
        free_km: 0,
        fixed_price: Number(snap.amounts.fare ?? 0),
        estimated_km: Number(snap.trip.km ?? 0),
        start_odo: snap.trip.start_odo,
        end_odo: snap.trip.end_odo,
        driver_charge: Number(snap.trip.driver_charge ?? 0),
        toll: Number(snap.trip.toll ?? 0),
        parking: Number(snap.trip.parking ?? 0),
        night_halt: Number(snap.trip.night_halt ?? 0),
        waiting_charges: Number(snap.trip.waiting_charges ?? 0),
        extra_km_charges: Number(snap.trip.extra_km_charges ?? 0),
        other_charge: Number(snap.trip.other_charge ?? 0),
        discount: Number(snap.amounts.discount ?? 0),
        discount_type: 'fixed',
        discount_value: Number(snap.amounts.discount ?? 0),
        gst_enabled: Boolean(snap.trip.gst_enabled),
        gst_rate: Number(snap.trip.gst_rate ?? 0),
        booking_fee: Number(snap.amounts.booking_fee ?? snap.trip.booking_fee ?? 0),
      },
      gstType: snap.trip.gst_type ?? 'cgst_sgst',
      bookingStatus: payload.booking_status === 'cancelled' ? 'cancelled' : 'confirmed',
      journeyStatus: payload.booking_status === 'completed' ? 'completed' : 'not_started',
      payments: payload.payments,
    });
  }, [payload]);

  const settlement = useMemo(() => {
    if (!payload) return null;
    const effStatus =
      payload.booking_status === 'cancelled' || payload.bill.status === 'cancelled'
        ? 'cancelled'
        : payload.booking_status;
    const snap=payload.bill.snapshot
    const feeOnly=snap.invoice_kind==='booking_fee'
    const fee=Number(snap.amounts.booking_fee??snap.trip.booking_fee??0)
    const paid=payload.payments.filter(p=>{
     const feePayment=p.allocation==='booking_fee'||p.category==='booking_fee'
     return feeOnly?feePayment:!false||!feePayment
    })
    return calculateSettlementSummary({
      total: separateInvoiceTotal(snap.amounts.total,fee),
      bookingFee: false?0:fee,
      existingPayments: paid.map((p) => ({
        amount: Number(p.amount ?? 0),
        adjusts_bill: p.adjusts_bill,
        is_advance: p.is_advance,
        allocation: p.allocation,
        category: p.category,
        transaction_status: p.transaction_status,
      })),
      newPayments: [],
      status: effStatus,
    });
  }, [payload]);

  const upiUri = useMemo(() => {
    if (!payload || !finance) return null;
    return buildUpiUri({
      upiId: payload.bill.snapshot.owner.upi_id,
      businessName: payload.bill.snapshot.owner.business_name,
      balance: finance.totalOutstanding,
      billNo: payload.bill.bill_number,
    });
  }, [payload, finance]);

  useEffect(() => {
    let active = true;
    if (!upiUri) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const todayYmd = useMemo(() => toISTDateInput(), []);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F5F7FB] p-4 sm:p-8">
        <div className="mx-auto max-w-[210mm]">
          <LoadingState variant="bill" />
        </div>
      </div>
    );
  }

  if (error || !payload || !settlement || !finance) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F5F7FB] p-4">
        <div className="w-full max-w-md space-y-4">
          <div className="flex justify-center">
            <BrandLogo className="h-9 w-auto" />
          </div>
          <EmptyState
            icon={<Icon name="receipt" size={24} />}
            title={t.bill.publicView.invalidLinkTitle}
            description={error || t.bill.publicView.invalidLinkDesc}
          />
        </div>
      </div>
    );
  }

  const { bill, booking_status, payments } = payload;
  const snapshot = bill.snapshot;
  const isCancelledBooking =
    booking_status === 'cancelled' || bill.status === 'cancelled';
  const kind = bill.invoice_kind ?? snapshot.invoice_kind ?? 'final';
  const isConfirmationReceipt =
    kind !== 'booking_fee' &&
    !isCancelledBooking &&
    (searchParams.get('doc') === 'receipt' ||
      (bill.status === 'draft' && booking_status !== 'completed'));
  const documentTitle = isCancelledBooking
    ? t.bill.cancellationReceiptTitle
    : kind === 'booking_fee'
      ? t.bookingV3.advanceOptions.bookingFeeAmountLabel
      : isConfirmationReceipt
        ? t.bookingV3.actions.downloadConfirmation
        : snapshot.trip.gst_enabled
          ? t.bill.taxInvoiceTitle
          : t.bill.billTitle;
  const statusLabelOverride =
    isConfirmationReceipt && bill.status === 'draft'
      ? t.bookingV3.statuses.booking.confirmed
      : undefined;

  const billCategory = classifyBillCategory({
    status: booking_status,
    billStatus: bill.status,
    paid: finance.netPaymentsReceived,
    balance: finance.totalOutstanding,
    startAt: snapshot.trip.start_at,
    endAt: snapshot.trip.end_at,
    todayYmd,
  });

  return (
    <div className="public54 min-h-dvh bg-[#EEF2F8] pb-[max(5rem,env(safe-area-inset-bottom))] print:bg-white print:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3 shadow-2xs print:hidden">
        <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold text-[#0B1F3A]">
              {snapshot.owner.business_name}
            </p>
            <p className="font-mono text-xs text-slate-600">
              {isConfirmationReceipt
                ? snapshot.trip.booking_number || bill.bill_number
                : bill.bill_number}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#DDAA45] px-4 text-xs font-bold text-[#0B1F3A] shadow-xs hover:bg-[#EABB62]"
          >
            <Icon name="download" size={16} />
            <span>{t.bill.publicView.downloadAction}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        {isConfirmationReceipt ? (
          <BookingReceiptSheet
            bookingNumber={snapshot.trip.booking_number || bill.bill_number}
            bookingDate={snapshot.trip.booking_date ?? snapshot.trip.booking_created_at}
            snapshot={snapshot}
            finance={finance}
            paymentsList={payments}
            qrDataUrl={qrDataUrl}
            upiUri={upiUri}
            t={t}
          />
        ) : (
          <BillDocument
            bill={bill}
            snapshot={snapshot}
            paymentsList={payments}
            settlement={settlement}
            finance={finance}
            billCategory={billCategory}
            documentTitle={documentTitle}
            statusLabelOverride={statusLabelOverride}
            isCancelledBooking={isCancelledBooking}
            qrDataUrl={qrDataUrl}
            upiUri={upiUri}
            t={t}
          />
        )}
      </main>
    </div>
  );
}
