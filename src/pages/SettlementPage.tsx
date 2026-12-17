import {tripAction} from '../lib/offlineSync';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { BookingsIcon } from '../components/Icons';
import { Page } from '../components/Page';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { buildBillSnapshot } from '../lib/billSnapshot';
import {
  extractIstTimeHHMM,
  formatTripScheduleSpan,
  scheduleRangeIso,
} from '../lib/dateRangeIst';
import {
  calculateBookingFinance,
  calculateFare,
  type DiscountType,
  type GstType,
} from '../lib/fare';
import {
  formatDateDDMMYYYY,
  formatINR,
  toISTDateInput,
} from '../lib/format';
import { makeIdempotencyKey } from '../lib/paymentService';
import { supabase } from '../lib/supabase';
import type {
  BookingVehicleRecord,
  BookingWithRelations,
  PaymentAllocation,
  PaymentCategory,
  PaymentMode,
  PaymentSummary,
} from '../types/database';

const SETTLEMENT_SELECT =
  '*, vehicle:vehicles(id, name, reg_number, color, fuel_type, photo_path), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)';

const PAYMENT_MODES: PaymentMode[] = [
  'cash',
  'upi',
  'bank',
  'card',
  'cheque',
  'other',
];

type ExtraLineKey =
  | 'extra_km_charges'
  | 'waiting_charges'
  | 'toll'
  | 'parking'
  | 'night_halt'
  | 'driver_charge'
  | 'other_charge'
  | 'discount';

interface NewPaymentDraft {
  uid: string;
  amount: string;
  mode: PaymentMode;
  category: PaymentCategory;
  allocation: PaymentAllocation;
  paid_on: string;
  reference: string;
  note: string;
  idempotency_key: string;
}

function numOrZero(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function currentIstHHMM(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value ?? '10';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

export function SettlementPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t } = usePreferences();
  const { showToast } = useToast();

  const todayYmd = useMemo(() => toISTDateInput(), []);
  const defaultNowTime = useMemo(() => currentIstHHMM(), []);

  const [booking, setBooking] = useState<BookingWithRelations | null>(null);
  const [bookingVehicles, setBookingVehicles] = useState<BookingVehicleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Journey completion timestamps & notes
  const [actualReturnDate, setActualReturnDate] = useState(todayYmd);
  const [actualReturnTime, setActualReturnTime] = useState(defaultNowTime);
  const [journeyNotes, setJourneyNotes] = useState('');

  // Distance & odometer inputs
  const [startOdo, setStartOdo] = useState('');
  const [endOdo, setEndOdo] = useState('');
  const [actualDistanceInput, setActualDistanceInput] = useState('0');
  const [chargeableDistanceInput, setChargeableDistanceInput] = useState('0');
  const [extraKmInput, setExtraKmInput] = useState('0');
  const [approveFixedExtra, setApproveFixedExtra] = useState(false);

  // Optional agreed fare override
  const [overrideFinalFare, setOverrideFinalFare] = useState(false);
  const [finalFareOverrideInput, setFinalFareOverrideInput] = useState('');
  const [fareChangeReason, setFareChangeReason] = useState('');

  // Dynamic optional extra lines
  const [activeExtras, setActiveExtras] = useState<ExtraLineKey[]>([]);
  const [extraKmCharges, setExtraKmCharges] = useState('0');
  const [waitingCharges, setWaitingCharges] = useState('0');
  const [toll, setToll] = useState('0');
  const [parking, setParking] = useState('0');
  const [nightHalt, setNightHalt] = useState('0');
  const [driverCharge, setDriverCharge] = useState('0');
  const [otherChargeName, setOtherChargeName] = useState('');
  const [otherCharge, setOtherCharge] = useState('0');
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState('0');

  // GST preserved from booking snapshot (never silently overwritten by profile changes)
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstRate, setGstRate] = useState(5);
  const [gstType, setGstType] = useState<GstType>('cgst_sgst');

  // Existing advance payments & deduction toggles
  const [advanceAdjustMap, setAdvanceAdjustMap] = useState<Record<string, boolean>>({});
  const [paymentDueDate, setPaymentDueDate] = useState('');

  // Multiple new payment entries received now
  const [newPayments, setNewPayments] = useState<NewPaymentDraft[]>([
    {
      uid: 'row-1',
      amount: '',
      mode: 'cash',
      category: 'completion',
      allocation: 'fare',
      paid_on: todayYmd,
      reference: '',
      note: '',
      idempotency_key: makeIdempotencyKey('settle'),
    },
  ]);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<'bill' | 'later' | null>(null);

  const loadBooking = useCallback(async () => {
    if (!supabase || !id) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await supabase
        .from('bookings')
        .select(SETTLEMENT_SELECT)
        .eq('id', id)
        .maybeSingle<BookingWithRelations>();

      if (fetchErr) {
        setError(fetchErr.message);
        setBooking(null);
        return;
      }

      if (!data) {
        setBooking(null);
        return;
      }

      // Safely fetch assigned vehicles if v3 table exists
      try {
        const { data: bvRows } = await supabase
          .from('booking_vehicles')
          .select('id, booking_id, vehicle_id, vehicle_snapshot, vehicle:vehicles(*)')
          .eq('booking_id', data.id);
        if (bvRows && bvRows.length > 0) {
          setBookingVehicles(bvRows as unknown as BookingVehicleRecord[]);
        } else {
          setBookingVehicles([]);
        }
      } catch {
        setBookingVehicles([]);
      }

      setBooking(data);
      const returnIso = data.actual_return_at || data.end_at;
      setActualReturnDate(returnIso ? toISTDateInput(returnIso) : todayYmd);
      setActualReturnTime(extractIstTimeHHMM(returnIso) || defaultNowTime);
      setJourneyNotes(data.journey_notes ?? '');

      setStartOdo(data.start_odo != null ? String(data.start_odo) : '');
      setEndOdo(data.end_odo != null ? String(data.end_odo) : '');

      const plannedDist = Number(data.chargeable_distance ?? data.estimated_km ?? 0);
      const odoDist =
        data.start_odo != null && data.end_odo != null
          ? Math.max(0, Number(data.end_odo) - Number(data.start_odo))
          : Number(data.actual_distance ?? plannedDist);

      setActualDistanceInput(String(odoDist));
      setChargeableDistanceInput(String(plannedDist > 0 ? plannedDist : odoDist));
      setExtraKmInput(String(data.extra_km ?? 0));

      if (data.final_approved_fare != null && data.fare_type === 'fixed') {
        const diffFromFixed = Math.abs(
          Number(data.final_approved_fare) - Number(data.fixed_price ?? 0),
        );
        if (diffFromFixed > 0.01) {
          setApproveFixedExtra(true);
          setOverrideFinalFare(true);
          setFinalFareOverrideInput(String(data.final_approved_fare));
        }
      } else if (data.final_approved_fare != null) {
        setOverrideFinalFare(true);
        setFinalFareOverrideInput(String(data.final_approved_fare));
      } else {
        setOverrideFinalFare(false);
        setFinalFareOverrideInput('');
      }
      setFareChangeReason('');

      const extrasToShow: ExtraLineKey[] = [];
      if (Number(data.extra_km_charges ?? 0) > 0) extrasToShow.push('extra_km_charges');
      if (Number(data.waiting_charges ?? 0) > 0) extrasToShow.push('waiting_charges');
      if (Number(data.toll ?? 0) > 0) extrasToShow.push('toll');
      if (Number(data.parking ?? 0) > 0) extrasToShow.push('parking');
      if (Number(data.night_halt ?? 0) > 0) extrasToShow.push('night_halt');
      if (Number(data.driver_charge ?? 0) > 0) extrasToShow.push('driver_charge');
      if (Number(data.other_charge ?? 0) > 0) extrasToShow.push('other_charge');
      if (Number(data.discount_value ?? data.discount ?? 0) > 0) {
        extrasToShow.push('discount');
      }
      setActiveExtras(extrasToShow);

      setExtraKmCharges(String(data.extra_km_charges ?? 0));
      setWaitingCharges(String(data.waiting_charges ?? 0));
      setToll(String(data.toll ?? 0));
      setParking(String(data.parking ?? 0));
      setNightHalt(String(data.night_halt ?? 0));
      setDriverCharge(String(data.driver_charge ?? 0));
      setOtherChargeName(data.other_charge_name ?? '');
      setOtherCharge(String(data.other_charge ?? 0));
      setDiscountType(data.discount_type === 'percentage' ? 'percentage' : 'fixed');
      setDiscountValue(String(data.discount_value ?? data.discount ?? 0));

      // Preserve booking GST snapshot rather than overwriting from profile settings
      const bGstEnabled = Boolean(data.gst_enabled);
      setGstEnabled(bGstEnabled);
      setGstRate(
        bGstEnabled
          ? Number(data.gst_rate ?? profile?.gst_rate ?? 5)
          : Number(profile?.gst_rate ?? 5),
      );
      setGstType(data.gst_type ?? 'cgst_sgst');
      setPaymentDueDate(data.payment_due_date ?? '');

      const adjMap: Record<string, boolean> = {};
      for (const p of data.payments ?? []) {
        const isBookingFee =
          p.allocation === 'booking_fee' ||
          p.category === 'booking_fee' ||
          p.adjusts_bill === false;
        adjMap[p.id] = !isBookingFee;
      }
      setAdvanceAdjustMap(adjMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [id, todayYmd, defaultNowTime, profile?.gst_rate]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const parsedStartOdo = useMemo(
    () => (startOdo.trim() ? Number(startOdo) : null),
    [startOdo],
  );
  const parsedEndOdo = useMemo(
    () => (endOdo.trim() ? Number(endOdo) : null),
    [endOdo],
  );

  const derivedActualDistance = useMemo(() => {
    if (
      parsedStartOdo !== null &&
      parsedEndOdo !== null &&
      Number.isFinite(parsedStartOdo) &&
      Number.isFinite(parsedEndOdo) &&
      parsedEndOdo >= parsedStartOdo
    ) {
      return Math.round((parsedEndOdo - parsedStartOdo) * 10) / 10;
    }
    return Math.max(0, numOrZero(actualDistanceInput));
  }, [parsedStartOdo, parsedEndOdo, actualDistanceInput]);

  const effectiveChargeableKm = useMemo(() => {
    if (
      parsedStartOdo !== null &&
      parsedEndOdo !== null &&
      Number.isFinite(parsedStartOdo) &&
      Number.isFinite(parsedEndOdo) &&
      parsedEndOdo >= parsedStartOdo &&
      booking?.fare_type !== 'fixed'
    ) {
      return derivedActualDistance;
    }
    return Math.max(0, numOrZero(chargeableDistanceInput));
  }, [
    parsedStartOdo,
    parsedEndOdo,
    derivedActualDistance,
    chargeableDistanceInput,
    booking?.fare_type,
  ]);

  const fixedExtrasLocked = booking?.fare_type === 'fixed' && !approveFixedExtra;

  const liveFare = useMemo(() => {
    if (!booking) return null;
    const cleanFinalOverride =
      overrideFinalFare &&
      !(booking.fare_type === 'fixed' && !approveFixedExtra) &&
      finalFareOverrideInput.trim() !== ''
        ? Math.max(0, numOrZero(finalFareOverrideInput))
        : null;

    return calculateFare({
      fare_type: booking.fare_type,
      rate: Number(booking.rate ?? 0),
      min_km: Number(booking.min_km ?? 0),
      base_price: Number(booking.base_price ?? 0),
      free_km: Number(booking.free_km ?? 0),
      fixed_price: Number(booking.fixed_price ?? 0),
      estimated_km: effectiveChargeableKm,
      start_odo:
        parsedStartOdo !== null && Number.isFinite(parsedStartOdo)
          ? parsedStartOdo
          : null,
      end_odo:
        parsedEndOdo !== null && Number.isFinite(parsedEndOdo)
          ? parsedEndOdo
          : null,
      chargeable_distance: effectiveChargeableKm,
      final_approved_fare: cleanFinalOverride,
      extra_km_charges:
        !fixedExtrasLocked && activeExtras.includes('extra_km_charges')
          ? Math.max(0, numOrZero(extraKmCharges))
          : 0,
      waiting_charges:
        !fixedExtrasLocked && activeExtras.includes('waiting_charges')
          ? Math.max(0, numOrZero(waitingCharges))
          : 0,
      driver_charge: activeExtras.includes('driver_charge')
        ? Math.max(0, numOrZero(driverCharge))
        : 0,
      toll: activeExtras.includes('toll') ? Math.max(0, numOrZero(toll)) : 0,
      parking: activeExtras.includes('parking') ? Math.max(0, numOrZero(parking)) : 0,
      night_halt: activeExtras.includes('night_halt')
        ? Math.max(0, numOrZero(nightHalt))
        : 0,
      other_charge: activeExtras.includes('other_charge')
        ? Math.max(0, numOrZero(otherCharge))
        : 0,
      discount_type: discountType,
      discount_value: activeExtras.includes('discount')
        ? Math.max(0, numOrZero(discountValue))
        : 0,
      discount:
        discountType === 'fixed' && activeExtras.includes('discount')
          ? Math.max(0, numOrZero(discountValue))
          : 0,
      gst_enabled: gstEnabled,
      gst_rate: gstEnabled ? Math.max(0, gstRate) : 0,
    });
  }, [
    booking,
    effectiveChargeableKm,
    parsedStartOdo,
    parsedEndOdo,
    overrideFinalFare,
    approveFixedExtra,
    finalFareOverrideInput,
    fixedExtrasLocked,
    activeExtras,
    extraKmCharges,
    waitingCharges,
    driverCharge,
    toll,
    parking,
    nightHalt,
    otherCharge,
    discountType,
    discountValue,
    gstEnabled,
    gstRate,
  ]);

  const existingPayments: PaymentSummary[] = useMemo(
    () =>
      (booking?.payments ?? []).map((p) => {
        const adj = advanceAdjustMap[p.id] ?? p.adjusts_bill !== false;
        return {
          ...p,
          adjusts_bill: adj,
          allocation: adj ? 'fare' : 'booking_fee',
        };
      }),
    [booking?.payments, advanceAdjustMap],
  );

  const combinedFinance = useMemo(() => {
    if (!booking || !liveFare) return null;
    const simulatedNewPayments = newPayments
      .map((row) => ({
        amount: Math.max(0, numOrZero(row.amount)),
        mode: row.mode,
        adjusts_bill: row.allocation !== 'booking_fee',
        allocation: row.allocation,
        category: row.category,
        transaction_status: 'completed' as const,
      }))
      .filter((r) => r.amount > 0);

    return calculateBookingFinance({
      fareInput: {
        fare_type: booking.fare_type,
        rate: Number(booking.rate ?? 0),
        min_km: Number(booking.min_km ?? 0),
        base_price: Number(booking.base_price ?? 0),
        free_km: Number(booking.free_km ?? 0),
        fixed_price: Number(booking.fixed_price ?? 0),
        estimated_km: effectiveChargeableKm,
        start_odo:
          parsedStartOdo !== null && Number.isFinite(parsedStartOdo)
            ? parsedStartOdo
            : null,
        end_odo:
          parsedEndOdo !== null && Number.isFinite(parsedEndOdo)
            ? parsedEndOdo
            : null,
        chargeable_distance: effectiveChargeableKm,
        final_approved_fare:
          overrideFinalFare &&
          !(booking.fare_type === 'fixed' && !approveFixedExtra) &&
          finalFareOverrideInput.trim() !== ''
            ? Math.max(0, numOrZero(finalFareOverrideInput))
            : null,
        extra_km_charges:
          !fixedExtrasLocked && activeExtras.includes('extra_km_charges')
            ? Math.max(0, numOrZero(extraKmCharges))
            : 0,
        waiting_charges:
          !fixedExtrasLocked && activeExtras.includes('waiting_charges')
            ? Math.max(0, numOrZero(waitingCharges))
            : 0,
        driver_charge: activeExtras.includes('driver_charge')
          ? Math.max(0, numOrZero(driverCharge))
          : 0,
        toll: activeExtras.includes('toll') ? Math.max(0, numOrZero(toll)) : 0,
        parking: activeExtras.includes('parking') ? Math.max(0, numOrZero(parking)) : 0,
        night_halt: activeExtras.includes('night_halt')
          ? Math.max(0, numOrZero(nightHalt))
          : 0,
        other_charge: activeExtras.includes('other_charge')
          ? Math.max(0, numOrZero(otherCharge))
          : 0,
        discount_type: discountType,
        discount_value: activeExtras.includes('discount')
          ? Math.max(0, numOrZero(discountValue))
          : 0,
        discount:
          discountType === 'fixed' && activeExtras.includes('discount')
            ? Math.max(0, numOrZero(discountValue))
            : 0,
        gst_enabled: gstEnabled,
        gst_rate: gstEnabled ? Math.max(0, gstRate) : 0,
        booking_fee: Number(booking.booking_fee ?? 0),
      },
      gstType,
      bookingStatus: booking.status === 'cancelled' ? 'cancelled' : 'confirmed',
      journeyStatus: 'completed',
      payments: [...existingPayments, ...simulatedNewPayments],
    });
  }, [
    booking,
    liveFare,
    newPayments,
    effectiveChargeableKm,
    overrideFinalFare,
    approveFixedExtra,
    finalFareOverrideInput,
    fixedExtrasLocked,
    activeExtras,
    extraKmCharges,
    waitingCharges,
    driverCharge,
    toll,
    parking,
    nightHalt,
    otherCharge,
    discountType,
    discountValue,
    gstEnabled,
    gstRate,
    gstType,
    existingPayments,
  ]);

  const receivedNowTotal = useMemo(
    () =>
      newPayments.reduce(
        (sum, row) => sum + Math.round(Math.max(0, numOrZero(row.amount)) * 100),
        0,
      ) / 100,
    [newPayments],
  );

  function addExtraLine(key: ExtraLineKey) {
    setActiveExtras((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }

  function removeExtraLine(key: ExtraLineKey) {
    setActiveExtras((prev) => prev.filter((k) => k !== key));
    if (key === 'extra_km_charges') setExtraKmCharges('0');
    if (key === 'waiting_charges') setWaitingCharges('0');
    if (key === 'toll') setToll('0');
    if (key === 'parking') setParking('0');
    if (key === 'night_halt') setNightHalt('0');
    if (key === 'driver_charge') setDriverCharge('0');
    if (key === 'other_charge') {
      setOtherCharge('0');
      setOtherChargeName('');
    }
    if (key === 'discount') setDiscountValue('0');
  }

  function addPaymentRow() {
    setNewPayments((prev) => [
      ...prev,
      {
        uid: `row-${Date.now()}-${prev.length + 1}`,
        amount: '',
        mode: 'upi',
        category: 'completion',
        allocation: 'fare',
        paid_on: todayYmd,
        reference: '',
        note: '',
        idempotency_key: makeIdempotencyKey('settle'),
      },
    ]);
  }

  function updatePaymentRow(uid: string, patch: Partial<NewPaymentDraft>) {
    setNewPayments((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, ...patch } : row)),
    );
  }

  function removePaymentRow(uid: string) {
    setNewPayments((prev) =>
      prev.length <= 1
        ? [
            {
              uid: 'row-1',
              amount: '',
              mode: 'cash',
              category: 'completion',
              allocation: 'fare',
              paid_on: todayYmd,
              reference: '',
              note: '',
              idempotency_key: makeIdempotencyKey('settle'),
            },
          ]
        : prev.filter((r) => r.uid !== uid),
    );
  }

  function fillBalanceIntoRow(uid: string) {
    if (!booking || !liveFare) return;
    // Compute pre-new-row outstanding so button fills exact remaining balance
    const baseFinance = calculateBookingFinance({
      fareInput: {
        fare_type: booking.fare_type,
        rate: Number(booking.rate ?? 0),
        min_km: Number(booking.min_km ?? 0),
        base_price: Number(booking.base_price ?? 0),
        free_km: Number(booking.free_km ?? 0),
        fixed_price: Number(booking.fixed_price ?? 0),
        estimated_km: effectiveChargeableKm,
        start_odo:
          parsedStartOdo !== null && Number.isFinite(parsedStartOdo)
            ? parsedStartOdo
            : null,
        end_odo:
          parsedEndOdo !== null && Number.isFinite(parsedEndOdo)
            ? parsedEndOdo
            : null,
        chargeable_distance: effectiveChargeableKm,
        final_approved_fare:
          overrideFinalFare &&
          !(booking.fare_type === 'fixed' && !approveFixedExtra) &&
          finalFareOverrideInput.trim() !== ''
            ? Math.max(0, numOrZero(finalFareOverrideInput))
            : null,
        extra_km_charges:
          !fixedExtrasLocked && activeExtras.includes('extra_km_charges')
            ? Math.max(0, numOrZero(extraKmCharges))
            : 0,
        waiting_charges:
          !fixedExtrasLocked && activeExtras.includes('waiting_charges')
            ? Math.max(0, numOrZero(waitingCharges))
            : 0,
        driver_charge: activeExtras.includes('driver_charge')
          ? Math.max(0, numOrZero(driverCharge))
          : 0,
        toll: activeExtras.includes('toll') ? Math.max(0, numOrZero(toll)) : 0,
        parking: activeExtras.includes('parking') ? Math.max(0, numOrZero(parking)) : 0,
        night_halt: activeExtras.includes('night_halt')
          ? Math.max(0, numOrZero(nightHalt))
          : 0,
        other_charge: activeExtras.includes('other_charge')
          ? Math.max(0, numOrZero(otherCharge))
          : 0,
        discount_type: discountType,
        discount_value: activeExtras.includes('discount')
          ? Math.max(0, numOrZero(discountValue))
          : 0,
        discount:
          discountType === 'fixed' && activeExtras.includes('discount')
            ? Math.max(0, numOrZero(discountValue))
            : 0,
        gst_enabled: gstEnabled,
        gst_rate: gstEnabled ? Math.max(0, gstRate) : 0,
        booking_fee: Number(booking.booking_fee ?? 0),
      },
      gstType,
      bookingStatus: 'confirmed',
      journeyStatus: 'completed',
      payments: existingPayments,
    });
    const otherRowsPaise = newPayments
      .filter((r) => r.uid !== uid)
      .reduce((s, r) => s + Math.round(Math.max(0, numOrZero(r.amount)) * 100), 0);
    const remaining =
      Math.max(0, Math.round(baseFinance.totalOutstanding * 100) - otherRowsPaise) /
      100;
    updatePaymentRow(uid, { amount: remaining > 0 ? String(remaining) : '0' });
  }

  async function handleSaveSettlement(e: FormEvent, createBill: boolean) {
    e.preventDefault();
    if (!supabase || !user || !booking || !liveFare) return;
    setSubmitError(null);

    if (booking.status === 'cancelled') {
      setSubmitError(t.bookings.cancelledNoRefundNote);
      return;
    }

    if (
      (parsedStartOdo !== null &&
        (!Number.isFinite(parsedStartOdo) || parsedStartOdo < 0)) ||
      (parsedEndOdo !== null &&
        (!Number.isFinite(parsedEndOdo) || parsedEndOdo < 0))
    ) {
      setSubmitError(t.bookings.validation.nonNegativeNumber);
      return;
    }
    if (
      parsedStartOdo !== null &&
      parsedEndOdo !== null &&
      parsedEndOdo < parsedStartOdo
    ) {
      setSubmitError(t.bookings.validation.endOdoLessThanStart);
      return;
    }

    if (overrideFinalFare && !fareChangeReason.trim()) {
      setSubmitError(`${t.bookingV3.fields.fareChangeReason} *`);
      return;
    }

    const extraVals = [
      extraKmCharges,
      waitingCharges,
      toll,
      parking,
      nightHalt,
      driverCharge,
      otherCharge,
      discountValue,
    ];
    if (extraVals.some((v) => numOrZero(v) < 0)) {
      setSubmitError(t.bookings.validation.nonNegativeNumber);
      return;
    }

    if (discountType === 'percentage' && numOrZero(discountValue) > 100) {
      setSubmitError(t.bookings.validation.nonNegativeNumber);
      return;
    }

    const actualReturnRange = scheduleRangeIso({
      journeyDate: actualReturnDate || todayYmd,
      journeyTime: actualReturnTime || defaultNowTime,
    });

    const validNewPayments = newPayments
      .map((row) => ({
        amount: Math.round(numOrZero(row.amount) * 100) / 100,
        mode: row.mode,
        category: row.category,
        allocation: row.allocation,
        paid_on: row.paid_on || todayYmd,
        reference: row.reference.trim() || null,
        note: row.note.trim() || null,
        adjusts_bill: row.allocation !== 'booking_fee',
        idempotency_key: row.idempotency_key || makeIdempotencyKey('settle'),
      }))
      .filter((r) => r.amount > 0);

    const roundedStartOdo =
      parsedStartOdo !== null ? Math.round(parsedStartOdo * 10) / 10 : null;
    const roundedEndOdo =
      parsedEndOdo !== null ? Math.round(parsedEndOdo * 10) / 10 : null;
    const roundedActualDist = Math.round(Math.max(0, derivedActualDistance) * 10) / 10;
    const roundedChargeableKm =
      Math.round(Math.max(0, effectiveChargeableKm) * 10) / 10;
    const roundedExtraKm = Math.round(Math.max(0, numOrZero(extraKmInput)) * 10) / 10;

    const cleanExtraKmCharges =
      !fixedExtrasLocked && activeExtras.includes('extra_km_charges')
        ? Math.round(Math.max(0, numOrZero(extraKmCharges)) * 100) / 100
        : 0;
    const cleanWaiting =
      !fixedExtrasLocked && activeExtras.includes('waiting_charges')
        ? Math.round(Math.max(0, numOrZero(waitingCharges)) * 100) / 100
        : 0;
    const cleanDriver = activeExtras.includes('driver_charge')
      ? Math.round(Math.max(0, numOrZero(driverCharge)) * 100) / 100
      : 0;
    const cleanToll = activeExtras.includes('toll')
      ? Math.round(Math.max(0, numOrZero(toll)) * 100) / 100
      : 0;
    const cleanParking = activeExtras.includes('parking')
      ? Math.round(Math.max(0, numOrZero(parking)) * 100) / 100
      : 0;
    const cleanNight = activeExtras.includes('night_halt')
      ? Math.round(Math.max(0, numOrZero(nightHalt)) * 100) / 100
      : 0;
    const cleanOther = activeExtras.includes('other_charge')
      ? Math.round(Math.max(0, numOrZero(otherCharge)) * 100) / 100
      : 0;
    const cleanOtherName =
      cleanOther > 0 && otherChargeName.trim() ? otherChargeName.trim() : null;
    const cleanDiscountVal = activeExtras.includes('discount')
      ? Math.round(Math.max(0, numOrZero(discountValue)) * 100) / 100
      : 0;
    const cleanDiscountAmount = liveFare.discount;

    const cleanFinalFare =
      overrideFinalFare &&
      !(booking.fare_type === 'fixed' && !approveFixedExtra) &&
      finalFareOverrideInput.trim() !== ''
        ? Math.round(Math.max(0, numOrZero(finalFareOverrideInput)) * 100) / 100
        : null;

    const cleanGstRate = gstEnabled ? Math.max(0, gstRate) : 0;

    const settledBookingForSnapshot: BookingWithRelations = {
      ...booking,
      status: 'completed',
      booking_status: 'confirmed',
      journey_status: 'completed',
      actual_return_at: actualReturnRange.startIso,
      start_odo: roundedStartOdo,
      end_odo: roundedEndOdo,
      estimated_km:
        booking.fare_type === 'fixed' ? Number(booking.estimated_km ?? 0) : roundedChargeableKm,
      actual_distance: roundedActualDist,
      chargeable_distance: roundedChargeableKm,
      extra_km: roundedExtraKm,
      extra_km_charges: cleanExtraKmCharges,
      waiting_charges: cleanWaiting,
      driver_charge: cleanDriver,
      toll: cleanToll,
      parking: cleanParking,
      night_halt: cleanNight,
      other_charge_name: cleanOtherName,
      other_charge: cleanOther,
      discount_type: discountType,
      discount_value: cleanDiscountVal,
      discount: cleanDiscountAmount,
      final_approved_fare: cleanFinalFare,
      journey_notes: journeyNotes.trim() || null,
      payment_due_date: paymentDueDate || null,
      gst_enabled: gstEnabled,
      gst_rate: cleanGstRate,
      gst_type: gstType,
      booking_vehicles:
        bookingVehicles.length > 0 ? bookingVehicles : booking.booking_vehicles,
    };

    const { snapshot, total } = buildBillSnapshot({
      booking: settledBookingForSnapshot,
      profile,
      gstTypeOverride: gstType,
      invoiceKind: 'final',
    });

    setSavingAction(createBill ? 'bill' : 'later');
    try {
      const queued=await tripAction({bookingId:booking.id,action:'settle',data:{
          actor: user.email ?? user.id,
          fare_type: booking.fare_type,
          rate: Number(booking.rate ?? 0),
          base_price: Number(booking.base_price ?? 0),
          free_km: Number(booking.free_km ?? 0),
          fixed_price: Number(booking.fixed_price ?? 0),
          estimated_km: settledBookingForSnapshot.estimated_km,
          actual_return_at: actualReturnRange.startIso,
          actual_distance: roundedActualDist,
          chargeable_distance: roundedChargeableKm,
          extra_km: roundedExtraKm,
          extra_km_charges: cleanExtraKmCharges,
          waiting_charges: cleanWaiting,
          start_odo: roundedStartOdo,
          end_odo: roundedEndOdo,
          driver_charge: cleanDriver,
          toll: cleanToll,
          parking: cleanParking,
          night_halt: cleanNight,
          other_charge_name: cleanOtherName,
          other_charge: cleanOther,
          discount_type: discountType,
          discount_value: cleanDiscountVal,
          discount: cleanDiscountAmount,
          final_approved_fare: cleanFinalFare,
          fare_change_reason: fareChangeReason.trim() || null,
          payment_due_date: paymentDueDate || null,
          journey_notes: journeyNotes.trim() || null,
          gst_enabled: gstEnabled,
          gst_rate: cleanGstRate,
          gst_type: gstType,
          advance_adjustments: existingPayments.map((p) => ({
            id: p.id,
            adjusts_bill: p.adjusts_bill !== false,
          })),
          new_payments: validNewPayments,
          create_bill: createBill,
          bill_snapshot: createBill ? snapshot : null,
          bill_total: createBill ? total : null,
        }},makeIdempotencyKey('settlement'),booking.pickup)
      if(queued){showToast({message:t.bookingV3.sync.offlineNotice});navigate('/bookings');return}
      if (createBill) {
        showToast({ message: t.settlement.saveAndCreateBillButton });
        navigate(`/bookings/${booking.id}/bill`, { replace: true });
      } else {
        showToast({ message: t.settlement.saveCompletedLaterButton });
        navigate(`/bookings/${booking.id}`, { replace: true });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingAction(null);
    }
  }

  const inputClass =
    'min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25';

  const cardClass =
    'space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] shadow-[var(--shadow-sm)]';

  if (loading) {
    return (
      <Page backTo="/bookings" backLabel={t.bookings.backToBookings}>
        <LoadingState variant="settlement" />
      </Page>
    );
  }
  if (error) {
    return (
      <Page backTo="/bookings" backLabel={t.bookings.backToBookings}>
        <ErrorState message={error} onRetry={() => void loadBooking()} />
      </Page>
    );
  }
  if (!booking || !liveFare || !combinedFinance) {
    return (
      <Page
        title={t.settlement.title}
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

  const extraOptions: Array<{ key: ExtraLineKey; label: string }> = [
    { key: 'extra_km_charges', label: t.bookingV3.fields.extraKmCharges },
    { key: 'waiting_charges', label: t.bookingV3.fields.waitingCharges },
    { key: 'toll', label: t.bookings.tollLabel },
    { key: 'parking', label: t.bookings.parkingLabel },
    { key: 'night_halt', label: t.bookings.nightHaltLabel },
    { key: 'driver_charge', label: t.bookings.driverChargeLabel },
    { key: 'other_charge', label: t.settlement.otherChargeTitle },
    { key: 'discount', label: t.bookings.discountLabel },
  ];

  const availableExtraChips = extraOptions.filter(
    (opt) =>
      !activeExtras.includes(opt.key) &&
      !(
        fixedExtrasLocked &&
        (opt.key === 'extra_km_charges' || opt.key === 'waiting_charges')
      ),
  );

  const paymentStatusLabel =
    t.bookingV3.statuses.payment[combinedFinance.paymentStatus];

  const settlementStickyBar = (
    <StickyActionBar>
      <div className="flex min-w-0 items-center gap-2 text-xs tabular-nums">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            combinedFinance.paymentStatus === 'fully_paid'
              ? 'bg-[var(--success-soft)] text-[var(--success)]'
              : combinedFinance.excessPayment > 0
                ? 'bg-[var(--info-soft)] text-[var(--info)]'
                : 'bg-[var(--accent-soft)] text-[var(--text)]'
          }`}
        >
          {paymentStatusLabel}
        </span>
        <strong className="text-sm font-extrabold text-[var(--text)]">
          {combinedFinance.excessPayment > 0
            ? `${t.bookingV3.statuses.payment.overpaid} ${formatINR(combinedFinance.excessPayment)}`
            : formatINR(combinedFinance.totalOutstanding)}
        </strong>
      </div>

      <div className="flex w-full gap-2 sm:w-auto">
        <button
          type="button"
          disabled={savingAction !== null}
          onClick={(e) => void handleSaveSettlement(e, false)}
          className="inline-flex min-h-[var(--btn-height)] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-bold text-[var(--text)] transition-transform active:scale-[0.98] disabled:opacity-60 sm:flex-none"
        >
          {savingAction === 'later'
            ? t.settlement.savingSettlement
            : t.settlement.saveCompletedLaterButton}
        </button>

        <button
          type="submit"
          form="settlement-form"
          disabled={savingAction !== null}
          className="inline-flex min-h-[var(--btn-height)] flex-1 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] transition-transform active:scale-[0.98] hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:flex-none"
        >
          {savingAction === 'bill'
            ? t.settlement.savingSettlement
            : t.settlement.saveAndCreateBillButton}
        </button>
      </div>
    </StickyActionBar>
  );

  return (
    <Page
      title={t.settlement.title}
      subtitle={t.settlement.subtitle}
      backTo={`/bookings/${booking.id}`}
      backLabel={t.settlement.backToBooking}
      stickyBar={settlementStickyBar}
    >
      {/* Running Total pinned cleanly at top */}
      <div
        data-testid="settlement-running-total"
        className="sticky top-0 z-[var(--z-sticky)] flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--accent)]/45 bg-[var(--primary)] px-4 py-3 text-[var(--on-primary)] shadow-[var(--shadow-md)]"
      >
        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          <div>
            <span className="opacity-75">{t.bookings.totalLabel}: </span>
            <strong className="text-sm">
              {formatINR(combinedFinance.grandTotalPayable)}
            </strong>
          </div>
          {combinedFinance.separateBookingFee > 0 ? (
            <div>
              <span className="opacity-75">{t.bookingV3.paymentAllocations.booking_fee}: </span>
              <strong className="text-sm text-[var(--accent)]">
                {formatINR(combinedFinance.separateBookingFee)}
              </strong>
            </div>
          ) : null}
          <div>
            <span className="opacity-75">{t.bookings.paidLabel}: </span>
            <strong className="text-sm text-emerald-300">
              {formatINR(combinedFinance.netPaymentsReceived)}
            </strong>
          </div>
        </div>
        <div className="text-right tabular-nums">
          <span className="text-[11px] font-semibold text-[var(--accent)]">
            {combinedFinance.excessPayment > 0
              ? `${t.bookingV3.statuses.payment.overpaid}: `
              : `${t.settlement.balancePendingLabel}: `}
          </span>
          <strong className="text-base font-extrabold text-[var(--accent)]">
            {formatINR(
              combinedFinance.excessPayment > 0
                ? combinedFinance.excessPayment
                : combinedFinance.totalOutstanding,
            )}
          </strong>
        </div>
      </div>

      <form
        id="settlement-form"
        onSubmit={(e) => void handleSaveSettlement(e, true)}
        noValidate
        className="space-y-5"
      >
        {submitError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
          >
            {submitError}
          </div>
        ) : null}

        {/* 1. Booking Summary & Actual Return */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text)]">
              {t.settlement.summaryTitle}
            </h2>
            {booking.booking_number ? (
              <span className="rounded-full bg-[var(--surface-sunken)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--text)]">
                {booking.booking_number}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3 rounded-xl bg-[var(--surface-sunken)] p-3.5 text-sm sm:grid-cols-2">
            <div>
              <p className="font-bold text-[var(--text)]">
                {booking.customer?.name ?? '—'}
              </p>
              {booking.customer?.phone ? (
                <p className="font-mono text-xs text-[var(--text-muted)]">
                  {booking.customer.phone}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {bookingVehicles.length > 1
                  ? bookingVehicles
                      .map((bv) => bv.vehicle?.name)
                      .filter(Boolean)
                      .join(', ')
                  : booking.vehicle
                    ? `${booking.vehicle.name} (${booking.vehicle.reg_number})`
                    : '—'}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold text-[var(--text)]">
                {booking.pickup}
                {booking.drop_place ? ` → ${booking.drop_place}` : ''}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {formatTripScheduleSpan(booking.start_at, booking.end_at)}
              </p>
              <p className="mt-1 text-xs font-semibold text-[var(--accent)]">
                {t.bookings.fareTypes[booking.fare_type]} ·{' '}
                {t.bookingV3.fields.journeyType[booking.journey_type ?? 'two_way']}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="s-actual-ret-date"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.returnDate} ({t.bill.actualLabel})
              </label>
              <input
                id="s-actual-ret-date"
                type="date"
                value={actualReturnDate}
                onChange={(e) => setActualReturnDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="s-actual-ret-time"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.returnTime} ({t.bill.actualLabel})
              </label>
              <input
                id="s-actual-ret-time"
                type="time"
                value={actualReturnTime}
                onChange={(e) => setActualReturnTime(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* 2. Odometer, Distance & Approved Fare */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text)]">
              {t.settlement.fareSectionTitle}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">
              {t.settlement.fuelIncludedNote}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="s-start-odo"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.openingOdometer}
              </label>
              <input
                id="s-start-odo"
                type="number"
                min={0}
                step="0.1"
                value={startOdo}
                onChange={(e) => setStartOdo(e.target.value)}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="s-end-odo"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.closingOdometer}
              </label>
              <input
                id="s-end-odo"
                type="number"
                min={0}
                step="0.1"
                value={endOdo}
                onChange={(e) => setEndOdo(e.target.value)}
                placeholder="Optional"
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="s-actual-dist"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.actualDistance}
              </label>
              <input
                id="s-actual-dist"
                type="number"
                min={0}
                step="0.1"
                disabled={
                  parsedStartOdo !== null &&
                  parsedEndOdo !== null &&
                  parsedEndOdo >= parsedStartOdo
                }
                value={
                  parsedStartOdo !== null &&
                  parsedEndOdo !== null &&
                  parsedEndOdo >= parsedStartOdo
                    ? String(derivedActualDistance)
                    : actualDistanceInput
                }
                onChange={(e) => {
                  setActualDistanceInput(e.target.value);
                  if (booking.fare_type !== 'fixed') {
                    setChargeableDistanceInput(e.target.value);
                  }
                }}
                className={`${inputClass} disabled:opacity-65`}
              />
            </div>
          </div>

          {booking.fare_type === 'fixed' ? (
            <div className="space-y-3 rounded-xl bg-[var(--surface-sunken)] p-3.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--text)]">
                  {t.bookings.fixedPriceLabel}
                </span>
                <span className="text-base font-bold text-[var(--text)] tabular-nums">
                  {formatINR(Number(booking.fixed_price ?? 0))}
                </span>
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  checked={approveFixedExtra}
                  onChange={(e) => setApproveFixedExtra(e.target.checked)}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
                <span>{t.bookingV3.fields.approveFixedExtra}</span>
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-[var(--surface-sunken)] p-3 text-xs text-[var(--text-muted)]">
                {booking.fare_type === 'base_km'
                  ? `${t.bookings.basePriceLabel}: ${formatINR(Number(booking.base_price ?? 0))}${
                      Number(booking.free_km ?? 0) > 0
                        ? ` (${booking.free_km} free km)`
                        : ''
                    } + ${formatINR(Number(booking.rate ?? 0))}/km`
                  : `${t.bookings.rateLabel}: ${formatINR(Number(booking.rate ?? 0))}/km`}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="s-est-km"
                    className="block text-xs font-medium text-[var(--text-muted)]"
                  >
                    {t.bookingV3.fields.chargeableDistanceKm}
                  </label>
                  <input
                    id="s-est-km"
                    type="number"
                    min={0}
                    step="0.1"
                    disabled={
                      parsedStartOdo !== null &&
                      parsedEndOdo !== null &&
                      parsedEndOdo >= parsedStartOdo
                    }
                    value={
                      parsedStartOdo !== null &&
                      parsedEndOdo !== null &&
                      parsedEndOdo >= parsedStartOdo
                        ? String(derivedActualDistance)
                        : chargeableDistanceInput
                    }
                    onChange={(e) => setChargeableDistanceInput(e.target.value)}
                    className={`${inputClass} disabled:opacity-65`}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="s-extra-km"
                    className="block text-xs font-medium text-[var(--text-muted)]"
                  >
                    {t.bookingV3.fields.extraKm}
                  </label>
                  <input
                    id="s-extra-km"
                    type="number"
                    min={0}
                    step="0.1"
                    value={extraKmInput}
                    onChange={(e) => setExtraKmInput(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-sm">
            <span>
              {t.bookings.baseFareLabel} ({liveFare.km} km)
            </span>
            <span className="font-bold text-[var(--accent)] tabular-nums">
              {formatINR(liveFare.fare)}
            </span>
          </div>

          {!fixedExtrasLocked ? (
            <div className="space-y-2 rounded-xl border border-dashed border-[var(--border)] p-3">
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-[var(--text)]">
                <span>{t.bookingV3.fields.finalApprovedFare}</span>
                <input
                  type="checkbox"
                  checked={overrideFinalFare}
                  onChange={(e) => {
                    setOverrideFinalFare(e.target.checked);
                    if (e.target.checked && !finalFareOverrideInput) {
                      setFinalFareOverrideInput(String(liveFare.fare));
                    }
                  }}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
              </label>
              {overrideFinalFare ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={finalFareOverrideInput}
                    onChange={(e) => setFinalFareOverrideInput(e.target.value)}
                    placeholder={t.bookingV3.fields.finalApprovedFare}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={fareChangeReason}
                    onChange={(e) => setFareChangeReason(e.target.value)}
                    placeholder={`${t.bookingV3.fields.fareChangeReason} *`}
                    className={inputClass}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* 3. Extras & Discounts */}
        <section className={cardClass}>
          <h2 className="text-sm font-bold text-[var(--text)]">
            {t.settlement.extrasSectionTitle}
          </h2>

          {availableExtraChips.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {availableExtraChips.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => addExtraLine(opt.key)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-dashed border-[var(--accent)]/70 bg-[var(--accent)]/10 px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent)]/20"
                >
                  + {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          {activeExtras.length > 0 ? (
            <div className="space-y-3 pt-1">
              {(
                [
                  ['extra_km_charges', t.bookingV3.fields.extraKmCharges, extraKmCharges, setExtraKmCharges],
                  ['waiting_charges', t.bookingV3.fields.waitingCharges, waitingCharges, setWaitingCharges],
                  ['toll', t.bookings.tollLabel, toll, setToll],
                  ['parking', t.bookings.parkingLabel, parking, setParking],
                  ['night_halt', t.bookings.nightHaltLabel, nightHalt, setNightHalt],
                  ['driver_charge', t.bookings.driverChargeLabel, driverCharge, setDriverCharge],
                ] as const
              ).map(([key, label, val, setter]) =>
                activeExtras.includes(key) ? (
                  <div key={key} className="flex items-end gap-2">
                    <div className="flex-1 space-y-1">
                      <label className="block text-xs text-[var(--text-muted)]">
                        {label}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={val}
                        onChange={(e) => setter(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExtraLine(key)}
                      className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      {t.settlement.removeLine}
                    </button>
                  </div>
                ) : null,
              )}

              {activeExtras.includes('other_charge') ? (
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.otherChargeNameLabel}
                    </label>
                    <input
                      type="text"
                      value={otherChargeName}
                      onChange={(e) => setOtherChargeName(e.target.value)}
                      placeholder={t.bookings.otherChargeNamePlaceholder}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.otherChargeAmountLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={otherCharge}
                      onChange={(e) => setOtherCharge(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExtraLine('other_charge')}
                    className="min-h-[44px] rounded-xl px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    {t.settlement.removeLine}
                  </button>
                </div>
              ) : null}

              {activeExtras.includes('discount') ? (
                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      {t.bookings.discountLabel} ({formatINR(liveFare.discount)})
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDiscountType('fixed')}
                        className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold ${
                          discountType === 'fixed'
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        {t.bookingV3.fields.discountTypeFixed}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountType('percentage')}
                        className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold ${
                          discountType === 'percentage'
                            ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                            : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        {t.bookingV3.fields.discountTypePercent}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={discountType === 'percentage' ? 100 : undefined}
                      step="1"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeExtraLine('discount')}
                      className="min-h-[44px] shrink-0 rounded-xl px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      {t.settlement.removeLine}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* 4. GST (preserves booking snapshot with optional manual toggle) */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text)]">
              {t.settlement.gstSectionTitle}
            </h2>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
              <span>{t.bookings.gstToggleLabel}</span>
            </label>
          </div>

          {gstEnabled ? (
            <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
              <div className="rounded-xl bg-[var(--surface-sunken)] p-3 text-sm">
                <p className="text-xs text-[var(--text-muted)]">
                  {t.bookings.subtotalLabel}: {formatINR(liveFare.subtotal)}
                </p>
                <p className="font-bold text-[var(--text)] tabular-nums">
                  {t.bookings.gstAmountLabel} ({gstRate}%): {formatINR(liveFare.gst)}
                </p>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="s-gst-rate"
                  className="block text-xs text-[var(--text-muted)]"
                >
                  {t.bookings.gstRateLabel}
                </label>
                <input
                  id="s-gst-rate"
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  value={String(gstRate)}
                  onChange={(e) => setGstRate(Math.max(0, Number(e.target.value) || 0))}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="s-gst-type"
                  className="block text-xs text-[var(--text-muted)]"
                >
                  {t.bookings.gstTypeLabel}
                </label>
                <select
                  id="s-gst-type"
                  value={gstType}
                  onChange={(e) => setGstType(e.target.value as GstType)}
                  className={inputClass}
                >
                  <option value="cgst_sgst">{t.bookings.gstTypes.cgst_sgst}</option>
                  <option value="igst">{t.bookings.gstTypes.igst}</option>
                </select>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {t.settlement.gstProfileOffNote}
            </p>
          )}
        </section>

        {/* 5. Previous Advances & Booking Fees */}
        <section className={cardClass}>
          <h2 className="text-sm font-bold text-[var(--text)]">
            {t.settlement.advanceSectionTitle}
          </h2>

          {existingPayments.length === 0 && combinedFinance.separateBookingFee <= 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-sunken)] p-3.5 text-sm">
              <span className="text-[var(--text-muted)]">
                {t.settlement.noAdvanceText}
              </span>
              <span className="font-bold text-[var(--text)] tabular-nums">
                {t.settlement.amountPayableLabel}:{' '}
                {formatINR(combinedFinance.totalOutstanding)}
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {combinedFinance.separateBookingFee > 0 ? (
                <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
                  <p className="font-bold">
                    {t.bookingV3.paymentAllocations.booking_fee}:{' '}
                    {formatINR(combinedFinance.separateBookingFee)}
                  </p>
                  <p className="mt-0.5">{t.bookingV3.advanceOptions.bookingFeeNotice}</p>
                </div>
              ) : null}

              {existingPayments.map((p) => {
                const deducted = p.adjusts_bill !== false;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-[var(--text)] tabular-nums">
                        {formatINR(Number(p.amount))} · {t.bookings.paymentModes[p.mode]}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {formatDateDDMMYYYY(p.paid_on)}
                        {p.category
                          ? ` · ${t.bookingV3.paymentCategories[p.category] ?? p.category}`
                          : ''}
                        {p.reference ? ` · Ref: ${p.reference}` : ''}
                        {p.note ? ` · ${p.note}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={deducted}
                      onClick={() =>
                        setAdvanceAdjustMap((prev) => ({
                          ...prev,
                          [p.id]: !deducted,
                        }))
                      }
                      className={`min-h-[44px] rounded-xl px-3.5 text-xs font-bold transition ${
                        deducted
                          ? 'bg-[var(--success)] text-[var(--on-success)]'
                          : 'border border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                      }`}
                    >
                      {deducted
                        ? t.settlement.advanceDeductedLabel
                        : t.settlement.advanceNotDeductedLabel}
                    </button>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-sunken)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text-muted)]">
                  {t.settlement.toggleAdjustHelp}
                </span>
                <span className="font-bold text-[var(--accent)] tabular-nums">
                  {t.settlement.amountPayableLabel}:{' '}
                  {formatINR(
                    Math.max(
                      0,
                      combinedFinance.totalOutstanding + receivedNowTotal,
                    ),
                  )}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* 6. Payment Received Now */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text)]">
              {t.settlement.paymentsNowTitle}
            </h2>
            <button
              type="button"
              onClick={addPaymentRow}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
            >
              {t.settlement.addPaymentRow}
            </button>
          </div>

          <div className="space-y-3">
            {newPayments.map((row) => (
              <div
                key={row.uid}
                className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3"
              >
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.detail.paymentAmountLabel}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="0"
                        value={row.amount}
                        onChange={(e) =>
                          updatePaymentRow(row.uid, { amount: e.target.value })
                        }
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => fillBalanceIntoRow(row.uid)}
                        className="min-h-[44px] shrink-0 rounded-xl border border-[var(--accent)]/60 bg-[var(--accent)]/15 px-2.5 text-xs font-bold text-[var(--text)]"
                      >
                        {t.settlement.fillBalanceButton}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.detail.paymentDateLabel}
                    </label>
                    <input
                      type="date"
                      value={row.paid_on}
                      onChange={(e) =>
                        updatePaymentRow(row.uid, { paid_on: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="block text-xs text-[var(--text-muted)]">
                    {t.bookings.paymentModeLabel}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PAYMENT_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updatePaymentRow(row.uid, { mode: m })}
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-[0.97] ${
                          row.mode === m
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                        }`}
                      >
                        <Icon
                          name={
                            m === 'cash'
                              ? 'rupee'
                              : m === 'upi'
                                ? 'sparkles'
                                : 'wallet'
                          }
                          size={16}
                        />
                        <span>{t.bookings.paymentModes[m]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookingV3.paymentAllocations.fare} /{' '}
                      {t.bookingV3.paymentAllocations.booking_fee}
                    </label>
                    <select
                      value={row.allocation}
                      onChange={(e) => {
                        const alloc = e.target.value as PaymentAllocation;
                        updatePaymentRow(row.uid, {
                          allocation: alloc,
                          category:
                            alloc === 'booking_fee' ? 'booking_fee' : 'completion',
                        });
                      }}
                      className={inputClass}
                    >
                      <option value="fare">{t.bookingV3.paymentAllocations.fare}</option>
                      <option value="booking_fee">
                        {t.bookingV3.paymentAllocations.booking_fee}
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.paymentRefLabel}
                    </label>
                    <input
                      type="text"
                      value={row.reference}
                      onChange={(e) =>
                        updatePaymentRow(row.uid, { reference: e.target.value })
                      }
                      placeholder={t.bookings.paymentRefPlaceholder}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs text-[var(--text-muted)]">
                      {t.bookings.paymentNoteLabel}
                    </label>
                    <input
                      type="text"
                      value={row.note}
                      onChange={(e) =>
                        updatePaymentRow(row.uid, { note: e.target.value })
                      }
                      placeholder={t.bookings.detail.paymentNotePlaceholder}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removePaymentRow(row.uid)}
                    className="min-h-[44px] shrink-0 rounded-xl px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    {t.settlement.removeLine}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="s-due-date"
                className="block text-xs text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.paymentDueDate}
              </label>
              <input
                id="s-due-date"
                type="date"
                value={paymentDueDate}
                onChange={(e) => setPaymentDueDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="s-journey-notes"
                className="block text-xs text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.journeyNotes}
              </label>
              <input
                id="s-journey-notes"
                type="text"
                value={journeyNotes}
                onChange={(e) => setJourneyNotes(e.target.value)}
                placeholder={t.bookings.notePlaceholder}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* 7. Settlement Totals Breakdown */}
        <section className="space-y-3 rounded-[var(--card-radius)] border border-[var(--accent)]/60 bg-[var(--primary)] p-[var(--card-padding)] text-[var(--on-primary)] shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--accent)]">
              {t.bookings.liveTotalTitle}
            </h2>
            <span className="rounded-full bg-[var(--accent)] px-3 py-0.5 text-xs font-bold text-[var(--on-accent)]">
              {paymentStatusLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs tabular-nums sm:grid-cols-4 sm:text-sm">
            <div>
              <p className="opacity-75">{t.bookings.totalLabel}</p>
              <p className="font-bold">{formatINR(combinedFinance.grandTotalPayable)}</p>
            </div>
            <div>
              <p className="opacity-75">{t.bookings.advanceSummaryLabel}</p>
              <p className="font-semibold">
                {formatINR(combinedFinance.adjustableFarePayments)}
              </p>
            </div>
            <div>
              <p className="opacity-75">{t.settlement.receivedNowLabel}</p>
              <p className="font-semibold text-emerald-300">
                {formatINR(receivedNowTotal)}
              </p>
            </div>
            <div>
              <p className="text-[var(--accent)]">
                {combinedFinance.excessPayment > 0
                  ? t.bookingV3.statuses.payment.overpaid
                  : t.settlement.balancePendingLabel}
              </p>
              <p className="text-base font-extrabold text-[var(--accent)]">
                {formatINR(
                  combinedFinance.excessPayment > 0
                    ? combinedFinance.excessPayment
                    : combinedFinance.totalOutstanding,
                )}
              </p>
            </div>
          </div>
        </section>
      </form>
    </Page>
  );
}
