import {useDecision} from '../components/useDecision';
import { lifecycle } from '../i18n/translations';
import { separateInvoiceTotal } from '../lib/fare';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { BillDocument } from '../components/BillDocument';
import { DeleteRecordModal } from '../components/DeleteRecordModal';
import { Icon } from '../components/Icon';
import { BookingsIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { Page } from '../components/Page';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import {
  buildBillWhatsAppSummary,
  buildUpiUri,
  buildWhatsAppUrl,
  classifyBillCategory,
  extractIndian10Digits,
} from '../lib/billLinks';
import { isMissingSchemaError } from '../lib/bookingPersistence';
import { buildBillSnapshot } from '../lib/billSnapshot';
import {
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
} from '../lib/customerBalance';
import {
  calculateBookingFinance,
  calculateSettlementSummary,
  fromPaise,
  toPaise,
  type GstType,
} from '../lib/fare';
import { formatDateDDMMYYYY, formatDateTimeIST, formatINR, toISTDateInput } from '../lib/format';
import { supabase } from '../lib/supabase';
import { useSignedMediaUrls } from '../lib/useSignedMedia';
import type {
  AdjustmentType,
  BillRecord,
  BookingVehicleRecord,
  BookingWithRelations,
  InvoiceAdjustmentRecord,
  InvoiceKind,
  PaymentSummary,
  Vehicle,
} from '../types/database';

const BILL_BOOKING_SELECT = '*, vehicle:vehicles(*), customer:customers(*), payments(*)';

export function BillPage() {
  const {ask,decision,title:confirmText}=useDecision();
  const { id: bookingParamId, billId: billParamId } = useParams<{
    id?: string;
    billId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const requestedKind: InvoiceKind =
    searchParams.get('kind') === 'booking_fee' ? 'booking_fee' : 'final';

  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t, lang } = usePreferences();
  const words = lifecycle(lang);
  const { showToast } = useToast();

  const todayYmd = useMemo(() => toISTDateInput(), []);

  const [bill, setBill] = useState<BillRecord | null>(null);
  const [booking, setBooking] = useState<BookingWithRelations | null>(null);
  const [assignedVehicles, setAssignedVehicles] = useState<
    Array<
      Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'> &
        Partial<Pick<Vehicle, 'fuel_type' | 'photo_path'>>
    >
  >([]);
  const [separateBookingFeeBillNo, setSeparateBookingFeeBillNo] = useState<string | null>(null);
  const [adjustments, setAdjustments] = useState<InvoiceAdjustmentRecord[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [paymentReceiptMode, setPaymentReceiptMode] = useState(false);

  // Revise modal
  const [reviseModalOpen, setReviseModalOpen] = useState(false);
  const [reviseReason, setReviseReason] = useState('');
  const [revising, setRevising] = useState(false);
  const [reviseError, setReviseError] = useState<string | null>(null);

  // Adjustment modal (credit/debit note)
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustType, setAdjustType] = useState<AdjustmentType>('credit_note');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  // Shared Record Payment & Single Payment Receipt Modals
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<PaymentSummary | null>(null);

  // Delete modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const getOrCreateBillSafe = useCallback(
    async (
      bookingData: BookingWithRelations,
      snapshotObj: ReturnType<typeof buildBillSnapshot>,
      billDate: string,
      kind: InvoiceKind,
    ): Promise<BillRecord> => {
      if (!supabase || !user) {
        throw new Error('Not authenticated');
      }
      if (!navigator.onLine) {
        const cached = await supabase.from('bills').select('*').eq('booking_id', bookingData.id);
        const saved = (cached.data as BillRecord[] | null)?.find(
          (b) => b.invoice_kind === kind && b.status !== 'replaced',
        );
        if (!saved) throw new Error('Open the booking online to cache its bill first.');
        return saved;
      }
      const actor = user.email ?? user.id;
      const { data, error: rpcErr } = await supabase.rpc('get_or_create_bill_for_booking', {
        p_booking: bookingData.id,
        p_snapshot: snapshotObj.snapshot,
        p_total: snapshotObj.total,
        p_bill_date: billDate,
        p_actor: actor,
        p_invoice_kind: kind,
      });
      if (!rpcErr && data) return data as BillRecord;

      if (rpcErr && isMissingSchemaError(rpcErr)) {
        const { data: v2Data, error: v2Err } = await supabase.rpc(
          'get_or_create_bill_for_booking',
          {
            p_booking: bookingData.id,
            p_snapshot: snapshotObj.snapshot,
            p_total: snapshotObj.total,
            p_bill_date: billDate,
            p_actor: actor,
          },
        );
        if (v2Err) throw new Error(v2Err.message);
        return v2Data as BillRecord;
      }
      throw new Error(rpcErr?.message ?? 'Failed to load bill');
    },
    [user],
  );

  const loadBill = useCallback(async () => {
    if (!supabase || !user) return;
    if (!bookingParamId && !billParamId) return;
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      let loadedBill: BillRecord | null = null;
      let targetBookingId = bookingParamId ?? '';

      if (billParamId) {
        const { data: specificBill, error: billErr } = await supabase
          .from('bills')
          .select('*')
          .eq('id', billParamId)
          .maybeSingle<BillRecord>();
        if (billErr) {
          setError(billErr.message);
          return;
        }
        if (!specificBill) {
          setBill(null);
          setBooking(null);
          return;
        }
        loadedBill = specificBill;
        targetBookingId = specificBill.booking_id;
      }

      const { data: bookingData, error: bErr } = await supabase
        .from('bookings')
        .select(BILL_BOOKING_SELECT)
        .eq('id', targetBookingId)
        .maybeSingle<BookingWithRelations>();

      if (bErr) {
        setError(bErr.message);
        return;
      }
      if (!bookingData) {
        setBill(null);
        setBooking(null);
        return;
      }

      if (
        (!loadedBill || loadedBill.status === 'draft') &&
        (bookingData.status !== 'completed' ||
          bookingData.journey_status !== 'completed' ||
          !bookingData.actual_start_at ||
          !bookingData.actual_return_at ||
          bookingData.final_approved_fare == null)
      ) {
        setError(lifecycle(lang).end);
        return;
      }
      // Safely fetch assigned vehicles & separate booking fee bill reference & invoice adjustments
      let vehiclesList: Array<
        Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'> &
          Partial<Pick<Vehicle, 'fuel_type' | 'photo_path'>>
      > = [];
      try {
        const { data: bvRows } = await supabase
          .from('booking_vehicles')
          .select('id, vehicle:vehicles(id, name, reg_number, color, fuel_type, photo_path)')
          .eq('booking_id', bookingData.id);
        if (bvRows && bvRows.length > 0) {
          vehiclesList = (bvRows as unknown as BookingVehicleRecord[])
            .map((r) => r.vehicle)
            .filter((v): v is NonNullable<typeof v> => Boolean(v));
        }
      } catch {
        vehiclesList = [];
      }
      setAssignedVehicles(vehiclesList);

      const effectiveKind: InvoiceKind =
        loadedBill?.invoice_kind ?? loadedBill?.snapshot?.invoice_kind ?? requestedKind;

      const bookingWithVehicles: BookingWithRelations =
        vehiclesList.length > 0
          ? {
              ...bookingData,
              booking_vehicles: vehiclesList.map((v, i) => ({
                id: `${bookingData.id}-v-${i}`,
                booking_id: bookingData.id,
                vehicle_id: v.id,
                assigned_start_at: bookingData.start_at,
                assigned_end_at: bookingData.end_at,
                status: 'confirmed',
                vehicle: v,
              })),
            }
          : bookingData;

      if (!loadedBill) {
        const built = buildBillSnapshot({
          booking: bookingWithVehicles,
          profile,
          invoiceKind: effectiveKind,
        });
        loadedBill = await getOrCreateBillSafe(bookingData, built, todayYmd, effectiveKind);
      } else if (loadedBill.status === 'draft') {
        const built = buildBillSnapshot({
          booking: bookingWithVehicles,
          profile,
          invoiceKind: effectiveKind,
        });
        try {
          loadedBill = await getOrCreateBillSafe(
            bookingData,
            built,
            loadedBill.bill_date || todayYmd,
            effectiveKind,
          );
        } catch {
          // keep loaded draft bill
        }
      }

      // Check for separate booking_fee invoice if currently viewing a final invoice
      if (effectiveKind === 'final') {
        try {
          const { data: feeBills } = await supabase
            .from('bills')
            .select('bill_number')
            .eq('booking_id', bookingData.id)
            .eq('invoice_kind', 'booking_fee')
            .in('status', ['draft', 'finalized', 'adjusted'])
            .limit(1);
          setSeparateBookingFeeBillNo(feeBills?.[0]?.bill_number ?? null);
        } catch {
          setSeparateBookingFeeBillNo(null);
        }
      } else {
        setSeparateBookingFeeBillNo(null);
      }

      if (loadedBill) {
        try {
          const { data: adjRows } = await supabase
            .from('invoice_adjustments')
            .select('*')
            .eq('invoice_id', loadedBill.id)
            .order('created_at', { ascending: false });
          setAdjustments((adjRows ?? []) as InvoiceAdjustmentRecord[]);
        } catch {
          setAdjustments([]);
        }
      }

      setBooking(bookingData);
      setBill(loadedBill);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [
    lang,
    bookingParamId,
    billParamId,
    user,
    profile,
    todayYmd,
    requestedKind,
    getOrCreateBillSafe,
  ]);

  useEffect(() => {
    void loadBill();
  }, [loadBill]);

  const snapshot = bill?.snapshot ?? null;

  const mediaPaths = useMemo(
    () => [snapshot?.owner.logo_path, snapshot?.owner.signature_path, snapshot?.vehicle.photo_path],
    [snapshot?.owner.logo_path, snapshot?.owner.signature_path, snapshot?.vehicle.photo_path],
  );
  const { signedUrls } = useSignedMediaUrls(mediaPaths);

  const paymentsList = useMemo(
    () => [...(booking?.payments ?? [])].sort((a, b) => a.paid_on.localeCompare(b.paid_on)),
    [booking?.payments],
  );

  const finance = useMemo(() => {
    if (!bill || !snapshot || !booking) return null;
    const invoiceKind = bill.invoice_kind ?? snapshot.invoice_kind ?? 'final';
    if (invoiceKind === 'booking_fee') {
      const feeTarget = Number(
        snapshot.amounts.total ?? snapshot.amounts.booking_fee ?? booking.booking_fee ?? 0,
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
        bookingStatus: resolveIndependentBookingStatus(booking),
        journeyStatus: resolveIndependentJourneyStatus(booking),
        payments: paymentsList.filter(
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
        fixed_price: Number(snapshot.amounts.fare ?? 0),
        estimated_km: Number(snapshot.trip.km ?? 0),
        start_odo: snapshot.trip.start_odo,
        end_odo: snapshot.trip.end_odo,
        driver_charge: Number(snapshot.trip.driver_charge ?? 0),
        toll: Number(snapshot.trip.toll ?? 0),
        parking: Number(snapshot.trip.parking ?? 0),
        night_halt: Number(snapshot.trip.night_halt ?? 0),
        waiting_charges: Number(snapshot.trip.waiting_charges ?? 0),
        extra_km_charges: Number(snapshot.trip.extra_km_charges ?? 0),
        other_charge: Number(snapshot.trip.other_charge ?? 0),
        discount: Number(snapshot.amounts.discount ?? 0),
        discount_type: 'fixed',
        discount_value: Number(snapshot.amounts.discount ?? 0),
        gst_enabled: Boolean(snapshot.trip.gst_enabled),
        gst_rate: Number(snapshot.trip.gst_rate ?? 0),
        booking_fee: separateBookingFeeBillNo
          ? 0
          : Number(snapshot.amounts.booking_fee ?? snapshot.trip.booking_fee ?? 0),
      },
      gstType: snapshot.trip.gst_type ?? 'cgst_sgst',
      bookingStatus: resolveIndependentBookingStatus(booking),
      journeyStatus: resolveIndependentJourneyStatus(booking),
      payments: separateBookingFeeBillNo
        ? paymentsList.filter((p) => p.allocation !== 'booking_fee' && p.category !== 'booking_fee')
        : paymentsList,
      retainedAdvance: booking.retained_advance,
      retainedBookingFee: booking.retained_booking_fee,
      refundStatus: booking.refund_status,
    });
  }, [bill, snapshot, booking, paymentsList, separateBookingFeeBillNo]);

  const settlement = useMemo(() => {
    if (!bill || !snapshot || !booking) return null;
    const effectiveStatus =
      booking.status === 'cancelled' || bill.status === 'cancelled' ? 'cancelled' : booking.status;
    const snap = snapshot;
    const feeOnly = snap.invoice_kind === 'booking_fee';
    const fee = Number(snap.amounts.booking_fee ?? snap.trip.booking_fee ?? 0);
    const paid = paymentsList.filter((p) => {
      const feePayment = p.allocation === 'booking_fee' || p.category === 'booking_fee';
      return feeOnly ? feePayment : !Boolean(separateBookingFeeBillNo) || !feePayment;
    });
    return calculateSettlementSummary({
      total: separateInvoiceTotal(snap.amounts.total, fee),
      bookingFee: Boolean(separateBookingFeeBillNo) ? 0 : fee,
      existingPayments: paid.map((p) => ({
        amount: Number(p.amount ?? 0),
        adjusts_bill: p.adjusts_bill,
        is_advance: p.is_advance,
        allocation: p.allocation,
        category: p.category,
        transaction_status: p.transaction_status,
      })),
      newPayments: [],
      status: effectiveStatus,
    });
  }, [bill, snapshot, booking, paymentsList, separateBookingFeeBillNo]);

  const upiUri = useMemo(() => {
    if (!bill || !snapshot || !finance) return null;
    return buildUpiUri({
      upiId: snapshot.owner.upi_id,
      businessName: snapshot.owner.business_name,
      balance: finance.totalOutstanding,
      billNo: bill.bill_number,
    });
  }, [bill, snapshot, finance]);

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

  async function handleDraftGstTypeChange(nextType: GstType) {
    if (!supabase || !user || !bill || !booking || bill.status !== 'draft') return;
    setActionError(null);
    const updatedBooking: BookingWithRelations = { ...booking, gst_type: nextType };
    const built = buildBillSnapshot({
      booking:
        assignedVehicles.length > 0
          ? {
              ...updatedBooking,
              booking_vehicles: assignedVehicles.map((v, i) => ({
                id: `${updatedBooking.id}-v-${i}`,
                booking_id: updatedBooking.id,
                vehicle_id: v.id,
                assigned_start_at: updatedBooking.start_at,
                assigned_end_at: updatedBooking.end_at,
                status: 'confirmed',
                vehicle: v,
              })),
            }
          : updatedBooking,
      profile,
      gstTypeOverride: nextType,
      invoiceKind: bill.invoice_kind ?? requestedKind,
    });
    const { error: updBookingErr } = await supabase
      .from('bookings')
      .update({ gst_type: nextType })
      .eq('id', booking.id);
    if (updBookingErr) {
      setActionError(updBookingErr.message);
      return;
    }
    try {
      const refreshed = await getOrCreateBillSafe(
        updatedBooking,
        built,
        bill.bill_date || todayYmd,
        bill.invoice_kind ?? requestedKind,
      );
      setBooking(updatedBooking);
      setBill(refreshed);
      await loadBill();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function issueInvoice() {
    if (!bill || !booking || !supabase || printing || bill.status !== 'draft' || !navigator.onLine)
      return;
    if (
      !await ask(
        words.lock + ' ' + bill.bill_number + ' · ' + formatINR(Number(bill.total_amount)),confirmText,
      )
    )
      return;
    setPrinting(true);
    setActionError(null);
    try {
      const { data, error } = await supabase.rpc('issue_invoice_v7', {
        p_bill: bill.id,
        p_stamp: bill.updated_at,
        p_amount: bill.total_amount,
        p_booking_stamp: booking.updated_at,
      });
      if (error) throw Error(error.message);
      setBill(data);
    } catch (e) {
      setActionError(String(e));
    } finally {
      setPrinting(false);
    }
  }
  async function handlePrintOrPdf() {
    if (!supabase || !user || !bill || printing || !['finalized', 'adjusted'].includes(bill.status))
      return;
    setPrinting(true);
    setActionError(null);
    try {
      const { data, error } = await supabase.rpc('finalize_and_print_bill', {
        p_bill: bill.id,
        p_snapshot: null,
        p_actor: user.id,
      });
      if (error) throw Error(error.message);
      setBill(data);
      window.setTimeout(() => window.print(), 80);
    } catch (e) {
      setActionError(String(e));
    } finally {
      setPrinting(false);
    }
  }

  async function handleShare() {
    if (!bill || !snapshot || !finance || !booking) return;
    const category = classifyBillCategory({
      status: booking.status,
      billStatus: bill.status,
      paid: finance.netPaymentsReceived,
      balance: finance.totalOutstanding,
      startAt: snapshot.trip.start_at,
      endAt: snapshot.trip.end_at,
      todayYmd,
    });
    const shareUrl = validLink(bill)
      ? `${window.location.origin}/public-bill/${bill.id}?t=${bill.public_token}`
      : '';
    const summaryText = buildBillWhatsAppSummary({
      businessName: snapshot.owner.business_name,
      billNo: bill.bill_number,
      customerName: snapshot.customer.name,
      vehicleLabel: `${snapshot.vehicle.name} (${snapshot.vehicle.reg_number})`,
      startAt: snapshot.trip.start_at,
      endAt: snapshot.trip.end_at,
      pickup: snapshot.trip.pickup,
      dropPlace: snapshot.trip.drop_place,
      total: snapshot.amounts.total,
      paid: finance.netPaymentsReceived,
      balance: finance.totalOutstanding,
      upiId: snapshot.owner.upi_id,
      bookingStatus: booking.status,
      billStatus: bill.status,
      billTypeLabel: t.bill.billCategories[category],
      billUrl: validLink(bill) ? shareUrl : null,
      todayYmd,
    });

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${snapshot.owner.business_name} - ${bill.bill_number}`,
          text: summaryText,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fall back below
    }

    try {
      await navigator.clipboard.writeText(`${summaryText}\n${shareUrl}`);
      showToast({ message: t.bill.shareCopied });
    } catch {
      window.open(
        buildWhatsAppUrl(snapshot.customer.phone, summaryText),
        '_blank',
        'noopener,noreferrer',
      );
    }
  }

  async function handleReviseSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user || !bill || !booking) return;
    setReviseError(null);
    if (!reviseReason.trim()) {
      setReviseError(t.bill.reviseModal.reasonRequired);
      return;
    }

    setRevising(true);
    try {
      const { snapshot: freshSnap, total } = buildBillSnapshot({
        booking:
          assignedVehicles.length > 0
            ? {
                ...booking,
                booking_vehicles: assignedVehicles.map((v, i) => ({
                  id: `${booking.id}-v-${i}`,
                  booking_id: booking.id,
                  vehicle_id: v.id,
                  assigned_start_at: booking.start_at,
                  assigned_end_at: booking.end_at,
                  status: 'confirmed',
                  vehicle: v,
                })),
              }
            : booking,
        profile,
        invoiceKind: bill.invoice_kind ?? requestedKind,
      });
      const { data: newBill, error: revErr } = await supabase.rpc('revise_bill', {
        p_old_bill: bill.id,
        p_reason: reviseReason.trim(),
        p_snapshot: freshSnap,
        p_total: total,
        p_actor: user.email ?? user.id,
      });

      if (revErr) {
        setReviseError(revErr.message);
        return;
      }

      const created = newBill as BillRecord;
      setReviseModalOpen(false);
      setReviseReason('');
      navigate(`/bills/${created.id}`, { replace: true });
    } catch (err) {
      setReviseError(err instanceof Error ? err.message : String(err));
    } finally {
      setRevising(false);
    }
  }

  async function handleAdjustmentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user || !bill || !snapshot) return;
    setAdjustError(null);

    const amt = Math.round(Number(adjustAmount) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      setAdjustError(t.bookings.validation.paymentAmountInvalid);
      return;
    }
    if (!adjustReason.trim()) {
      setAdjustError(t.bill.reviseModal.reasonRequired);
      return;
    }

    setAdjusting(true);
    try {
      const currentTotalP = toPaise(snapshot.amounts.total);
      const deltaP = toPaise(amt);
      const nextTotal =
        adjustType === 'credit_note'
          ? fromPaise(Math.max(0, currentTotalP - deltaP))
          : fromPaise(currentTotalP + deltaP);

      const nextSnapshot = {
        ...snapshot,
        amounts: {
          ...snapshot.amounts,
          total: nextTotal,
        },
      };

      const { error: adjErr } = await supabase.rpc('adjust_finalized_invoice', {
        p_invoice_id: bill.id,
        p_adjustment_type: adjustType,
        p_amount: amt,
        p_reason: adjustReason.trim(),
        p_snapshot: nextSnapshot,
        p_new_total: nextTotal,
        p_actor: user.email ?? user.id,
      });

      if (adjErr) {
        if (isMissingSchemaError(adjErr)) {
          // Graceful fallback via revise_bill on v2 DB
          const { data: revised, error: revErr } = await supabase.rpc('revise_bill', {
            p_old_bill: bill.id,
            p_reason: `${adjustType}: ${adjustReason.trim()}`,
            p_snapshot: nextSnapshot,
            p_total: nextTotal,
            p_actor: user.email ?? user.id,
          });
          if (revErr) {
            setAdjustError(revErr.message);
            return;
          }
          setAdjustModalOpen(false);
          setAdjustAmount('');
          setAdjustReason('');
          navigate(`/bills/${(revised as BillRecord).id}`, { replace: true });
          return;
        }
        setAdjustError(adjErr.message);
        return;
      }

      setAdjustModalOpen(false);
      setAdjustAmount('');
      setAdjustReason('');
      showToast({ message: t.bookingV3.actions.adjustInvoice });
      await loadBill();
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdjusting(false);
    }
  }

  async function handleDeleteBill() {
    if (!supabase || !bill) return;
    const { error: delErr } = await supabase.from('bills').delete().eq('id', bill.id);
    if (delErr) {
      throw new Error(delErr.message);
    }
    navigate('/bills', { replace: true });
  }

  if (loading) {
    return (
      <Page backTo="/bills" backLabel={t.bookings.billsShortcut}>
        <LoadingState variant="bill" label={t.bill.assigningBillNo} />
      </Page>
    );
  }
  if (error) {
    return (
      <Page backTo="/bills" backLabel={t.bookings.billsShortcut}>
        <ErrorState message={error} onRetry={() => void loadBill()} />
      </Page>
    );
  }
  if (!bill || !snapshot || !booking || !settlement || !finance) {
    return (
      <Page
        title={t.bookings.detail.notFoundTitle}
        backTo="/bookings"
        backLabel={t.bookings.backToBookings}
      >
        <EmptyState
          icon={<BookingsIcon className="h-7 w-7" />}
          title={t.bookings.detail.notFoundTitle}
          description={t.bookings.detail.notFoundDescription}
        />
      </Page>
    );
  }

  const jStatus = resolveIndependentJourneyStatus(booking);
  const bStatus = resolveIndependentBookingStatus(booking);
  const invoiceKind = bill.invoice_kind ?? snapshot.invoice_kind ?? 'final';
  const isUncompletedFinalWarning =
    invoiceKind === 'final' && (bStatus === 'cancelled' || jStatus !== 'completed');

  const isCancelledBooking = booking.status === 'cancelled' || bill.status === 'cancelled';
  const isFinalized = bill.status === 'finalized' || bill.status === 'adjusted';
  const isReplaced = bill.status === 'replaced';
  const isDraft = bill.status === 'draft';
  const isFullyPaid = !isCancelledBooking && finance.paymentStatus === 'fully_paid';

  const documentTitle = isCancelledBooking
    ? t.bill.cancellationReceiptTitle
    : paymentReceiptMode
      ? t.bill.paymentReceiptTitle
      : invoiceKind === 'booking_fee'
        ? t.bookingV3.advanceOptions.bookingFeeAmountLabel
        : snapshot.trip.gst_enabled
          ? t.bill.taxInvoiceTitle
          : t.bill.billTitle;

  const logoUrl = snapshot.owner.logo_path ? (signedUrls[snapshot.owner.logo_path] ?? null) : null;
  const signatureUrl = snapshot.owner.signature_path
    ? (signedUrls[snapshot.owner.signature_path] ?? null)
    : null;
  const vehiclePhotoUrl = snapshot.vehicle.photo_path
    ? (signedUrls[snapshot.vehicle.photo_path] ?? null)
    : null;

  const billCategory = classifyBillCategory({
    status: booking.status,
    billStatus: bill.status,
    paid: finance.netPaymentsReceived,
    balance: finance.totalOutstanding,
    startAt: snapshot.trip.start_at,
    endAt: snapshot.trip.end_at,
    todayYmd,
  });

  const publicBillUrl = validLink(bill)
    ? `${window.location.origin}/public-bill/${bill.id}?t=${bill.public_token}`
    : null;

  const summaryText = buildBillWhatsAppSummary({
    businessName: snapshot.owner.business_name,
    billNo: bill.bill_number,
    customerName: snapshot.customer.name,
    vehicleLabel: `${snapshot.vehicle.name} (${snapshot.vehicle.reg_number})`,
    startAt: snapshot.trip.start_at,
    endAt: snapshot.trip.end_at,
    pickup: snapshot.trip.pickup,
    dropPlace: snapshot.trip.drop_place,
    total: snapshot.amounts.total,
    paid: finance.netPaymentsReceived,
    balance: finance.totalOutstanding,
    upiId: snapshot.owner.upi_id,
    bookingStatus: booking.status,
    billStatus: bill.status,
    billTypeLabel: t.bill.billCategories[billCategory],
    billUrl: publicBillUrl,
    todayYmd,
  });

  const whatsappUrl = buildWhatsAppUrl(snapshot.customer.phone, summaryText);
  const has10DigitCustomerPhone = Boolean(extractIndian10Digits(snapshot.customer.phone));
  const auditEntries = Array.isArray(bill.audit_log) ? bill.audit_log : [];

  const topBillsAction = (
    <Link
      to="/bills"
      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
    >
      <Icon name="bills" size={16} />
      <span>{t.bookings.billsShortcut}</span>
    </Link>
  );

  const billStickyBar =
    isUncompletedFinalWarning || isCancelledBooking || isReplaced ? (
      <StickyActionBar>
        <Link to={'/bookings/' + booking.id}>{t.calendar.openBooking}</Link>
      </StickyActionBar>
    ) : isDraft ? (
      <StickyActionBar>
        <button
          className="w-full rounded-xl bg-[var(--primary)] p-3 font-bold text-[var(--on-primary)]"
          disabled={printing || !navigator.onLine}
          onClick={() => void issueInvoice()}
        >
          {words.issue} · {formatINR(Number(bill.total_amount))}
        </button>
      </StickyActionBar>
    ) : (
      <StickyActionBar>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 text-xs font-bold text-[var(--text)]"
          >
            <Icon name="share" size={16} />
            <span>{t.bill.shareButton}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-1.5 rounded-xl bg-[var(--success)] px-3.5 text-xs font-bold text-[var(--on-success)]"
          >
            <Icon name="message" size={16} />
            <span>{t.bill.whatsappButton}</span>
          </a>

          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrintOrPdf()}
            className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--primary)] disabled:opacity-60"
          >
            <Icon name="download" size={16} />
            <span>{t.bill.downloadPdfButton}</span>
          </button>

          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrintOrPdf()}
            className="inline-flex min-h-[var(--btn-height)] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-[var(--on-primary)] disabled:opacity-60"
          >
            <Icon name="print" size={16} />
            <span>{bill.print_count > 0 ? t.bill.reprintButton : t.bill.printButton}</span>
          </button>
        </div>
      </StickyActionBar>
    );

  const inputClass =
    'min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]';

  return (
    <Page
      title={bill.bill_number}
      backTo={`/bookings/${booking.id}`}
      backLabel={t.bookings.detail.backToBooking}
      actions={topBillsAction}
      stickyBar={billStickyBar}
      className="print:space-y-0"
    >
      <div className="space-y-2 print:hidden">
        {actionError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
          >
            {actionError}
          </div>
        ) : null}

        {isFinalized && !isUncompletedFinalWarning && !isCancelledBooking && (
          <ShareControls bill={bill} onUpdate={setBill} />
        )}
        {isUncompletedFinalWarning && <p role="alert">{words.end}</p>}
        {isDraft && (
          <p>
            {words.draft} · {words.lock}
          </p>
        )}
        {isFinalized &&
          invoiceKind === 'final' &&
          !separateBookingFeeBillNo &&
          toPaise(Number(bill.total_amount)) !==
            toPaise(buildBillSnapshot({ booking, profile, invoiceKind }).total) && (
            <p role="alert">{words.gap}</p>
          )}
        {isFullyPaid && !isReplaced && !isUncompletedFinalWarning ? (
          <div
            role="status"
            className="rounded-2xl border border-[var(--success)]/35 bg-[var(--success-soft)] px-4 py-2.5 text-xs text-[var(--success)]"
          >
            <p className="font-bold">{t.bookings.fullyCompletedBadge}</p>
            <p className="opacity-90">{t.bookings.fullyCompletedDesc}</p>
          </div>
        ) : null}

        {isFinalized && !isUncompletedFinalWarning && !isCancelledBooking ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--success)]/35 bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
            <p className="font-medium">{t.bill.finalizedReadOnlyBanner}</p>
            <div className="flex flex-wrap gap-2">
              {paymentsList.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPaymentReceiptMode((prev) => !prev)}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-bold transition ${
                    paymentReceiptMode
                      ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                      : 'border border-[var(--success)] bg-[var(--surface)] text-[var(--success)]'
                  }`}
                >
                  {t.bill.paymentReceiptButton}
                </button>
              ) : null}
              {finance.totalOutstanding > 0 && !isCancelledBooking && !isReplaced ? (
                <button
                  type="button"
                  onClick={() => setPayModalOpen(true)}
                  className="min-h-[44px] rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)]"
                >
                  {t.bill.addLaterPaymentButton}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setAdjustModalOpen(true)}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)]"
              >
                {t.bookingV3.actions.adjustInvoice}
              </button>
              <button
                type="button"
                onClick={() => setReviseModalOpen(true)}
                className="min-h-[44px] rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] px-3 text-xs font-bold text-[var(--warning)]"
              >
                {t.bill.createRevisedButton}
              </button>
            </div>
          </div>
        ) : (
          !isUncompletedFinalWarning &&
          finance.totalOutstanding > 0 &&
          !isCancelledBooking &&
          !isReplaced && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPayModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--success)] px-3.5 text-xs font-bold text-[var(--on-success)]"
              >
                <Icon name="wallet" size={16} />
                <span>{t.bookingV3.actions.recordPayment}</span>
              </button>
            </div>
          )
        )}

        {isReplaced ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-4 py-3 text-xs text-[var(--warning)]">
            <span>
              {t.bill.replacedBanner}
              {bill.revision_reason ? ` (${bill.revision_reason})` : ''}
            </span>
            {bill.replaced_by_bill_id ? (
              <Link
                to={`/bills/${bill.replaced_by_bill_id}`}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--primary)] px-3 font-bold text-[var(--on-primary)]"
              >
                {t.bill.billsList.navLabel} -&gt;
              </Link>
            ) : null}
          </div>
        ) : null}

        {isDraft && snapshot.trip.gst_enabled ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs">
            <span className="font-semibold text-[var(--text)]">{t.bookings.gstTypeLabel}:</span>
            <select
              value={snapshot.trip.gst_type}
              onChange={(e) => void handleDraftGstTypeChange(e.target.value as GstType)}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base font-semibold text-[var(--text)]"
            >
              <option value="cgst_sgst">{t.bookings.gstTypes.cgst_sgst}</option>
              <option value="igst">{t.bookings.gstTypes.igst}</option>
            </select>
          </div>
        ) : null}

        {!has10DigitCustomerPhone ? (
          <p className="text-xs text-[var(--text-muted)]">{t.bill.noCustomerPhoneHint}</p>
        ) : null}
      </div>

      {/* A4 White Paper Bill Sheet framed cleanly */}
      <div className="rounded-[var(--radius-xl)] bg-[var(--surface-sunken)] p-2 sm:p-5 print:bg-transparent print:p-0">
        <BillDocument
          bill={bill}
          snapshot={snapshot}
          paymentsList={paymentsList.filter((p) =>
            bill.invoice_kind === 'booking_fee'
              ? p.allocation === 'booking_fee'
              : !separateBookingFeeBillNo || p.allocation !== 'booking_fee',
          )}
          settlement={settlement}
          finance={finance}
          billCategory={billCategory}
          documentTitle={documentTitle}
          paymentReceiptMode={paymentReceiptMode}
          isCancelledBooking={isCancelledBooking}
          separateBookingFeeBillNo={separateBookingFeeBillNo}
          qrDataUrl={qrDataUrl}
          upiUri={upiUri}
          logoUrl={logoUrl}
          signatureUrl={signatureUrl}
          vehiclePhotoUrl={vehiclePhotoUrl}
          t={t}
        />
      </div>

      {/* Individual Installment Receipts Quick List */}
      {paymentsList.length > 0 ? (
        <section className="mx-auto w-full max-w-[210mm] space-y-2 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] text-xs print:hidden">
          <h2 className="font-bold text-[var(--text)]">{t.bill.paymentReceiptButton}</h2>
          <div className="flex flex-wrap gap-2">
            {paymentsList
              .filter((p) => p.transaction_status !== 'reversed')
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setReceiptPayment(p)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 font-semibold text-[var(--text)]"
                >
                  <Icon name="receipt" size={16} />
                  <span>
                    {p.receipt_number || formatDateDDMMYYYY(p.paid_on)} ·{' '}
                    {formatINR(Number(p.amount))}
                  </span>
                </button>
              ))}
          </div>
        </section>
      ) : null}

      {/* Audit History & Adjustments */}
      <section className="mx-auto w-full max-w-[210mm] space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] text-xs print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)]">{t.bill.auditSectionTitle}</h2>
            <p className="text-[var(--text-muted)]">
              {bill.bill_number} · {t.bill.printCountLabel}: {bill.print_count}
              {bill.finalized_at
                ? ` · ${t.bill.finalizedAtLabel}: ${formatDateTimeIST(bill.finalized_at)}`
                : ''}
            </p>
          </div>

          {bill.status === 'draft' && !bill.finalized_at && !bill.first_printed_at && (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger)]"
            >
              {t.bill.deleteBillButton}
            </button>
          )}
        </div>

        {adjustments.length > 0 ? (
          <div className="space-y-1.5">
            {adjustments.map((adj) => (
              <div
                key={adj.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-3 py-2 text-[var(--warning)]"
              >
                <span>
                  <strong className="uppercase">{adj.adjustment_type}</strong> ·{' '}
                  {formatINR(Number(adj.amount))} — {adj.reason}
                </span>
                <span className="font-mono text-[11px]">{formatDateTimeIST(adj.created_at)}</span>
              </div>
            ))}
          </div>
        ) : null}

        {auditEntries.length > 0 ? (
          <ul className="space-y-1.5 text-[var(--text-muted)]">
            {auditEntries.map((entry, idx) => (
              <li
                key={`${entry.at}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-sunken)] px-3 py-2"
              >
                <span>
                  <strong className="uppercase text-[var(--accent)]">{entry.action}</strong>
                  {entry.reason ? ` — ${entry.reason}` : ''}
                  {entry.amount != null
                    ? ` (${formatINR(entry.amount)}${entry.mode ? ` · ${entry.mode}` : ''})`
                    : ''}
                  {entry.old_bill_number ? ` ← ${entry.old_bill_number}` : ''}
                  {entry.new_bill_number ? ` → ${entry.new_bill_number}` : ''}
                  {entry.by ? ` · ${entry.by}` : ''}
                </span>
                <span className="font-mono text-[11px]">{formatDateTimeIST(entry.at)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Revise Modal */}
      <Modal
        open={reviseModalOpen}
        title={t.bill.reviseModal.title}
        onClose={() => setReviseModalOpen(false)}
      >
        <form onSubmit={(e) => void handleReviseSubmit(e)} className="space-y-4">
          <p className="text-sm text-[var(--text-muted)]">{t.bill.reviseModal.desc}</p>
          {reviseError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]"
            >
              {reviseError}
            </div>
          ) : null}
          <div className="space-y-1">
            <label htmlFor="rev-reason" className="block text-sm font-medium text-[var(--text)]">
              {t.bill.reviseModal.reasonLabel} *
            </label>
            <textarea
              id="rev-reason"
              rows={3}
              required
              value={reviseReason}
              onChange={(e) => setReviseReason(e.target.value)}
              placeholder={t.bill.reviseModal.reasonPlaceholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 text-base text-[var(--text)]"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReviseModalOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={revising}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--on-primary)]"
            >
              {revising ? t.common.saving : t.bill.reviseModal.confirmButton}
            </button>
          </div>
        </form>
      </Modal>

      {/* Audited Invoice Adjustment Modal (Credit/Debit Note) */}
      <Modal
        open={adjustModalOpen}
        title={t.bookingV3.actions.adjustInvoice}
        onClose={() => setAdjustModalOpen(false)}
      >
        <form onSubmit={(e) => void handleAdjustmentSubmit(e)} className="space-y-3">
          {adjustError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]"
            >
              {adjustError}
            </div>
          ) : null}
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-muted)]">Type</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as AdjustmentType)}
              className={inputClass}
            >
              <option value="credit_note">Credit Note (- Reduce Total)</option>
              <option value="debit_note">Debit Note (+ Add Charge)</option>
              <option value="fare_revision">Fare Revision (+ Add)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              {t.bookings.detail.paymentAmountLabel} *
            </label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--text-muted)]">
              {t.bill.reviseModal.reasonLabel} *
            </label>
            <textarea
              rows={2}
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder={t.bill.reviseModal.reasonPlaceholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 text-base text-[var(--text)]"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAdjustModalOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={adjusting}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]"
            >
              {adjusting ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Shared Record Payment Modal */}
      <RecordPaymentModal
        open={payModalOpen}
        booking={booking}
        invoiceId={bill.id}
        onClose={() => setPayModalOpen(false)}
        onSaved={(savedPay, queued) => {
          setPayModalOpen(false);
          if (!queued) {
            setReceiptPayment(savedPay);
          } else {
            showToast({ message: t.bookingV3.sync.pendingBanner });
          }
          void loadBill();
        }}
      />

      {/* Individual Installment Receipt Modal */}
      <PaymentReceiptModal
        open={Boolean(receiptPayment)}
        booking={booking}
        payment={receiptPayment}
        businessName={snapshot.owner.business_name}
        remainingBalance={finance.totalOutstanding}
        onClose={() => setReceiptPayment(null)}
      />

      <DeleteRecordModal
        open={deleteModalOpen}
        finalizedBillNumber={bill.status === 'finalized' ? bill.bill_number : null}
        onClose={() => setDeleteModalOpen(false)}
        onConfirmDelete={handleDeleteBill}
      />
    {decision}
    </Page>
  );
}

function validLink(b: BillRecord) {
  return (
    !!b.public_token &&
    !b.link_revoked &&
    !!b.link_expires_at &&
    Date.parse(b.link_expires_at) > Date.now()
  );
}
function ShareControls({
  bill,
  onUpdate,
}: {
  bill: BillRecord;
  onUpdate: (b: BillRecord) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { lang } = usePreferences();
  const words =
    lang === 'hi'
      ? ['लिंक बंद करें', 'नया लिंक बनाएं', 'लिंक की अंतिम तिथि', 'लिंक बंद है']
      : lang === 'hinglish'
        ? ['Link band karein', 'Naya link banayein', 'Link valid hai', 'Link band hai']
        : ['Revoke link', 'Create new link', 'Link valid until', 'Link inactive'];
  const {ask,decision}=useDecision();
  const active = validLink(bill);
  async function change() {
    if (!supabase || busy || !navigator.onLine || !await ask(words[active ? 0 : 1] + '?',words[active ? 0 : 1],active)) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('manage_bill_link_v4', {
        p_bill: bill.id,
        p_revoke: active,
      });
      if (error) void ask(error.message);
      else onUpdate(data);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-muted)] print:hidden">
      {decision}
      <span>
        {active
          ? words[2] + ' ' + new Date(bill.link_expires_at!).toLocaleDateString('en-IN')
          : words[3]}
      </span>
      <button
        className="sb-action"
        disabled={busy || !navigator.onLine}
        onClick={() => void change()}
      >
        {words[active ? 0 : 1]}
      </button>
    </div>
  );
}
