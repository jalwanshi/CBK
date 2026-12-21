import { Suspense, lazy } from 'react';
import { mapLabels } from '../i18n/translations';
import { mapKey, duration, validMap, type TripMap } from '../lib/tripMap';
const TripPlanner = lazy(() => import('../components/TripPlanner'));
import { mobileText } from '../i18n/translations';
import { VehiclePhoto } from '../components/VehiclePhoto';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookingConfirmationModal,
  type ConfirmedBookingSummaryData,
} from '../components/BookingConfirmationModal';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import type { IconName } from '../lib/iconMap';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { Page } from '../components/Page';
import { ErrorState, LoadingState } from '../components/StateView';
import { StickyActionBar } from '../components/StickyActionBar';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import {
  buildDateWiseAvailability,
  partitionVehiclesByAvailability,
  type BookingSlot,
} from '../lib/bookingAvailability';
import {} from '../lib/bookingPersistence';
import { bookingBalance, resolveIndependentBookingStatus } from '../lib/customerBalance';
import {
  extractWholeDayDates,
  extractIstTimeHHMM,
  formatTripDateSpan,
  formatTripScheduleSpan,
  resolveBookingCreatedAtIso,
  scheduleRangeIso,
} from '../lib/dateRangeIst';
import { getDbErrorKind } from '../lib/dbErrors';
import {
  calculateBookingFinance,
  calculateChargeableDistance,
  calculateTripFareComponentBreakdown,
  splitGst,
  type DiscountType,
  type FareType,
  type GstType,
} from '../lib/fare';
import {
  formatDateDDMMYYYY,
  formatDateDDMMMYYYY,
  formatINR,
  normalizePhoneInput,
  toISTDateInput,
} from '../lib/format';
import {
  clearBookingDraft,
  enqueueOfflineMutation,
  loadBookingDraft,
  saveBookingDraft,
  submitTrip,
  type OfflineBookingPayload,
} from '../lib/offlineSync';
import { makeIdempotencyKey, recordBookingPayment } from '../lib/paymentService';
import { supabase } from '../lib/supabase';
import { useSignedMediaUrls } from '../lib/useSignedMedia';
import type {
  BookingPricingSnapshot,
  BookingWithRelations,
  Customer,
  DistanceInputMode,
  JourneyType,
  PaymentMode,
  RouteItem,
  TripType,
  Vehicle,
} from '../types/database';

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;
type AdvanceOption = 'none' | 'adjustable' | 'booking_fee' | 'both';

const FARE_TYPES: FareType[] = ['base_km', 'per_km', 'fixed'];
const PAYMENT_MODES: PaymentMode[] = ['cash', 'upi', 'bank', 'card', 'cheque', 'other'];

function numOrZero(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

const INNER_INPUT_CLASS =
  'min-w-0 flex-1 bg-transparent py-2.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)]/75 focus:outline-none';

function IconInputRow({
  icon,
  children,
  suffix,
}: {
  icon: IconName;
  children: React.ReactNode;
  suffix?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
      <Icon name={icon} size={18} className="shrink-0 text-[var(--text-muted)]" />
      {children}
      {suffix}
    </div>
  );
}

interface StoredDraftState {
  step: WizardStep;
  customerMode: 'existing' | 'new';
  customerId: string;
  newCustomerName: string;
  newCustomerPhone: string;
  newCustomerAltPhone: string;
  newCustomerAddress: string;
  newCustomerNotes: string;
  newCustomerGstin: string;
  bookingDate: string;
  journeyDate: string;
  journeyTime?: string;
  returnDate: string;
  returnTime?: string;
  returnTimeKnown: boolean;
  journeyType: JourneyType;
  vehicleId: string;
  additionalVehicleIds: string[];
  vehicleStartLocation: string;
  pickup: string;
  dropPlace: string;
  viaStops: string[];
  tripMap?: TripMap;
  staleRoute?: boolean;
  distanceInputMode: DistanceInputMode;
  enteredKm: string;
  repositioningKm: string;
  fareType: FareType;
  rate: string;
  basePrice: string;
  freeKm: string;
  minKm: string;
  fixedPrice: string;
  driverCharge: string;
  toll: string;
  waitingCharges: string;
  extraKmCharges: string;
  parking: string;
  nightHalt: string;
  otherChargeName: string;
  otherCharge: string;
  discountType: DiscountType;
  discountValue: string;
  gstEnabled: boolean;
  gstRate: string;
  gstType: GstType;
  note: string;
  advanceOption: AdvanceOption;
  bookingFeePayable: string;
  bookingFeePaidNow: string;
  adjustableAdvancePaidNow: string;
  advanceMode: PaymentMode;
  advanceDate: string;
  advanceReference: string;
  advanceNote: string;
  paymentDueDate: string;
  savedAt: string;
}

export function BookingFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { t, lang } = usePreferences();
  const mobile = mobileText(lang);
  const { showToast } = useToast();

  const todayYmd = useMemo(() => toISTDateInput(), []);
  const defaultDate = useMemo(() => {
    const q = searchParams.get('date');
    return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : todayYmd;
  }, [searchParams, todayYmd]);
  const prefilledVehicleId = searchParams.get('vehicle') ?? '';

  const [step, setStep] = useState<WizardStep>(1);
  const previousStep = useRef<WizardStep>(1);
  const savingLock = useRef(false);
  const backward = previousStep.current > step;
  useEffect(() => {
    previousStep.current = step;
  }, [step]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [allBookings, setAllBookings] = useState<BookingWithRelations[]>([]);
  const [existingBooking, setExistingBooking] = useState<BookingWithRelations | null>(null);

  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [routePickerOpen, setRoutePickerOpen] = useState(false);
  const [customerLookup, setCustomerLookup] = useState('');
  const [routeLookup, setRouteLookup] = useState('');
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [formDirty, setFormDirty] = useState(false);

  const [recoverableDraft, setRecoverableDraft] = useState<StoredDraftState | null>(null);
  const [confirmedModalData, setConfirmedModalData] = useState<ConfirmedBookingSummaryData | null>(
    null,
  );

  // Step 1: Customer
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('new');
  const [customerId, setCustomerId] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerAltPhone, setNewCustomerAltPhone] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');
  const [newCustomerNotes, setNewCustomerNotes] = useState('');
  const [newCustomerGstin, setNewCustomerGstin] = useState('');

  // Step 2: Schedule (date-based)
  const [bookingNumberPreview, setBookingNumberPreview] = useState(
    `BK-${todayYmd.slice(0, 4)}-NEW`,
  );
  const [bookingDate, setBookingDate] = useState(todayYmd);
  const [journeyTime, setJourneyTime] = useState('');
  const [returnTime, setReturnTime] = useState('');
  const [journeyDate, setJourneyDate] = useState(defaultDate);
  const [returnDate, setReturnDate] = useState(defaultDate);
  const [returnTimeKnown, setReturnTimeKnown] = useState(true);
  const [returnDateTouched, setReturnDateTouched] = useState(false);

  // Step 3: Vehicle & Route
  const [journeyType, setJourneyType] = useState<JourneyType>('two_way');
  const [vehicleId, setVehicleId] = useState('');
  const [additionalVehicleIds, setAdditionalVehicleIds] = useState<string[]>([]);
  const [ratesCustomized, setRatesCustomized] = useState(false);
  const [vehicleStartLocation, setVehicleStartLocation] = useState(profile?.garage_location ?? '');
  const [tripMap, saveMap] = useState<TripMap>();
  const [planner, openPlanner] = useState(false);
  const [staleRoute, stale] = useState(false);
  const labels = mapLabels(lang);
  function detach() {
    if (!tripMap) return;
    saveMap(undefined);
    setEnteredKm('');
    stale(true);
  }
  function applyMapRoute(m: TripMap) {
    setFormDirty(true);
    saveMap(m);
    stale(false);
    setPickup(m.points[0].label);
    setDropPlace(m.points[m.points.length - 1].label);
    setViaStops(m.points.slice(1, -1).map((x) => x.label));
    setNewStopText('');
    setDistanceInputMode('one_way');
    setEnteredKm((m.meters / 1000).toFixed(1));
    openPlanner(false);
  }
  const [pickup, setPickup] = useState('');
  const [dropPlace, setDropPlace] = useState('');
  const [viaStops, setViaStops] = useState<string[]>([]);
  const [newStopText, setNewStopText] = useState('');
  const [distanceInputMode, setDistanceInputMode] = useState<DistanceInputMode>('one_way');
  const [enteredKm, setEnteredKm] = useState('0');
  const [repositioningKm, setRepositioningKm] = useState('0');

  // Step 4: Pricing
  const [fareType, setFareType] = useState<FareType>('base_km');
  const [rate, setRate] = useState('14');
  const [minKm, setMinKm] = useState('0');
  const [basePrice, setBasePrice] = useState('0');
  const [freeKm, setFreeKm] = useState('0');
  const [fixedPrice, setFixedPrice] = useState('0');
  const [driverCharge, setDriverCharge] = useState('0');
  const [toll, setToll] = useState('0');
  const [waitingCharges, setWaitingCharges] = useState('0');
  const [extraKmCharges, setExtraKmCharges] = useState('0');
  const [parking, setParking] = useState('0');
  const [nightHalt, setNightHalt] = useState('0');
  const [otherChargeName, setOtherChargeName] = useState('');
  const [otherCharge, setOtherCharge] = useState('0');
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState('0');
  const [gstEnabled, setGstEnabled] = useState(Boolean(profile?.gst_enabled));
  const [gstRate, setGstRate] = useState(String(profile?.gst_rate ?? 0));
  const [gstType, setGstType] = useState<GstType>('cgst_sgst');
  const [note, setNote] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [gstOpen, setGstOpen] = useState(false);

  // Step 5: Advance & Fee
  const [advanceOption, setAdvanceOption] = useState<AdvanceOption>('none');
  const [bookingFeePayable, setBookingFeePayable] = useState('0');
  const [bookingFeePaidNow, setBookingFeePaidNow] = useState('0');
  const [adjustableAdvancePaidNow, setAdjustableAdvancePaidNow] = useState('0');
  const [advanceMode, setAdvanceMode] = useState<PaymentMode>('cash');
  const [advanceDate, setAdvanceDate] = useState(todayYmd);
  const [advanceReference, setAdvanceReference] = useState('');
  const [advanceNote, setAdvanceNote] = useState('');
  const [paymentDueDate, setPaymentDueDate] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState<'confirm' | 'draft' | null>(null);
  const submissionKeyRef = useRef(makeIdempotencyKey('bk'));

  const vehiclePhotoPaths = useMemo(() => vehicles.map((v) => v.photo_path), [vehicles]);
  const signedVehicleUrls = useSignedMediaUrls(vehiclePhotoPaths);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [vRes, cRes, rRes, bRes] = await Promise.all([
        supabase.from('vehicles').select('*').order('name', { ascending: true }),
        supabase.from('customers').select('*').order('name', { ascending: true }),
        supabase.from('routes').select('*').order('from_place', { ascending: true }),
        supabase
          .from('bookings')
          .select(
            '*, booking_vehicles(*), vehicle:vehicles(id, name, reg_number, color), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)',
          )
          .order('start_at', { ascending: true }),
      ]);

      if (vRes.error) {
        setLoadError(vRes.error.message);
        return;
      }
      if (cRes.error) {
        setLoadError(cRes.error.message);
        return;
      }
      if (bRes.error) {
        setLoadError(bRes.error.message);
        return;
      }

      const vList = (vRes.data ?? []) as Vehicle[];
      const cList = (cRes.data ?? []) as Customer[];
      const rList = (rRes.data ?? []) as RouteItem[];
      const bList = (bRes.data ?? []) as unknown as BookingWithRelations[];

      setVehicles(vList);
      setCustomers(cList);
      setRoutes(rList);
      setAllBookings(bList);

      if (isEdit && id) {
        const target = bList.find((x) => x.id === id);
        if (!target) {
          setLoadError(t.bookings.detail.notFoundTitle);
          return;
        }
        if (['cancelled', 'completed'].includes(target.status)) {
          navigate('/bookings/' + target.id, { replace: true });
          return;
        }
        setExistingBooking(target);
        setCustomerMode('existing');
        setCustomerId(target.customer_id);
        setBookingNumberPreview(
          target.booking_number ??
            `BK-${(target.booking_date ?? todayYmd).slice(0, 4)}-${target.id.slice(0, 4).toUpperCase()}`,
        );
        setBookingDate(
          target.booking_date || (target.created_at ? toISTDateInput(target.created_at) : todayYmd),
        );
        const { journeyYmd, returnYmd } = extractWholeDayDates(target.start_at, target.end_at);
        setJourneyDate(journeyYmd);
        setJourneyTime(extractIstTimeHHMM(target.start_at).replace(/^00:00$/, ''));
        setReturnTime(extractIstTimeHHMM(target.end_at).replace(/^00:00$/, ''));
        setAdditionalVehicleIds(
          (target.booking_vehicles ?? [])
            .filter((v) => v.vehicle_id !== target.vehicle_id)
            .map((v) => v.vehicle_id),
        );
        setReturnDate(returnYmd);
        setReturnTimeKnown(target.return_time_known ?? true);
        setReturnDateTouched(true);

        const rawJType: JourneyType =
          target.journey_type ?? (target.trip_type === 'one_way' ? 'one_way' : 'two_way');
        const jType: JourneyType = rawJType;
        setJourneyType(jType);
        setVehicleId(target.vehicle_id);
        setRatesCustomized(true);
        setVehicleStartLocation(target.vehicle_start_location ?? '');
        if (validMap(target.pricing_snapshot?.route_map))
          saveMap(target.pricing_snapshot.route_map);
        setPickup(target.pickup);
        setDropPlace(target.drop_place ?? '');
        setViaStops(Array.isArray(target.via_stops) ? target.via_stops : []);
        const dMode: DistanceInputMode = target.distance_input_mode ?? 'total';
        setDistanceInputMode(dMode);
        setEnteredKm(
          String(
            (dMode === 'one_way' || validMap(target.pricing_snapshot?.route_map)) &&
              target.one_way_distance != null
              ? target.one_way_distance
              : Math.max(
                  0,
                  Number(target.estimated_km ?? 0) - Number(target.repositioning_km ?? 0),
                ),
          ),
        );
        setRepositioningKm(String(target.repositioning_km ?? 0));
        setFareType(target.fare_type);
        setRate(String(target.rate ?? 0));
        setMinKm(String(target.min_km ?? 0));
        setBasePrice(String(target.base_price ?? 0));
        setFreeKm(String(target.free_km ?? 0));
        setFixedPrice(String(target.fixed_price ?? 0));
        setDriverCharge(String(target.driver_charge ?? 0));
        setToll(String(target.toll ?? 0));
        setWaitingCharges(String(target.waiting_charges ?? 0));
        setExtraKmCharges(String(target.extra_km_charges ?? 0));
        setParking(String(target.parking ?? 0));
        setNightHalt(String(target.night_halt ?? 0));
        setOtherChargeName(target.other_charge_name ?? '');
        setOtherCharge(String(target.other_charge ?? 0));
        setDiscountType(target.discount_type ?? 'fixed');
        setDiscountValue(String(target.discount_value ?? target.discount ?? 0));
        setGstEnabled(Boolean(target.gst_enabled));
        setGstRate(String(target.gst_rate ?? 0));
        setGstType(target.gst_type ?? 'cgst_sgst');
        setNote(target.note ?? '');
        setPaymentDueDate(target.payment_due_date ?? '');
        setBookingFeePayable(String(target.booking_fee ?? 0));
      } else {
        if (cList.length > 0) {
          setCustomerMode('existing');
          setCustomerId(cList[0].id);
        }
        const activeV = vList.filter((v) => v.active);
        const initialV =
          (prefilledVehicleId && activeV.find((v) => v.id === prefilledVehicleId)) || activeV[0];
        if (initialV) {
          setVehicleId(initialV.id);
          setRate(String(initialV.per_km_rate));
          setBasePrice(String(initialV.base_price));
        }
        setGstEnabled(Boolean(profile?.gst_enabled));
        setGstRate(String(profile?.gst_rate ?? 0));
        const draft = await loadBookingDraft<StoredDraftState>();
        if (draft && draft.savedAt) {
          setRecoverableDraft(draft);
        }
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [
    id,
    isEdit,
    prefilledVehicleId,
    profile?.gst_enabled,
    profile?.gst_rate,
    t.bookings.detail.notFoundTitle,
    todayYmd,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Auto-save draft while creating a booking
  useEffect(() => {
    if (isEdit || loading || !formDirty) return;
    const handle = window.setTimeout(() => {
      const payload: StoredDraftState = {
        step,
        customerMode,
        customerId,
        newCustomerName,
        newCustomerPhone,
        newCustomerAltPhone,
        newCustomerAddress,
        newCustomerNotes,
        newCustomerGstin,
        bookingDate,
        journeyDate,
        journeyTime,
        returnDate,
        returnTime,
        returnTimeKnown,
        journeyType,
        vehicleId,
        additionalVehicleIds,
        vehicleStartLocation,
        pickup,
        dropPlace,
        viaStops,
        tripMap,
        staleRoute,
        distanceInputMode,
        enteredKm,
        repositioningKm,
        fareType,
        rate,
        basePrice,
        freeKm,
        minKm,
        fixedPrice,
        driverCharge,
        toll,
        waitingCharges,
        extraKmCharges,
        parking,
        nightHalt,
        otherChargeName,
        otherCharge,
        discountType,
        discountValue,
        gstEnabled,
        gstRate,
        gstType,
        note,
        advanceOption,
        bookingFeePayable,
        bookingFeePaidNow,
        adjustableAdvancePaidNow,
        advanceMode,
        advanceDate,
        advanceReference,
        advanceNote,
        paymentDueDate,
        savedAt: new Date().toISOString(),
      };
      void saveBookingDraft(payload).catch(() =>
        window.dispatchEvent(new Event('safarbook:storage-error')),
      );
    }, 350);
    return () => window.clearTimeout(handle);
  }, [
    isEdit,
    loading,
    formDirty,
    step,
    customerMode,
    customerId,
    newCustomerName,
    newCustomerPhone,
    newCustomerAltPhone,
    newCustomerAddress,
    newCustomerNotes,
    newCustomerGstin,
    bookingDate,
    journeyDate,
    journeyTime,
    returnTime,
    returnDate,
    returnTimeKnown,
    journeyType,
    vehicleId,
    additionalVehicleIds,
    vehicleStartLocation,
    pickup,
    dropPlace,
    viaStops,
    tripMap,
    staleRoute,
    distanceInputMode,
    enteredKm,
    repositioningKm,
    fareType,
    rate,
    basePrice,
    freeKm,
    minKm,
    fixedPrice,
    driverCharge,
    toll,
    waitingCharges,
    extraKmCharges,
    parking,
    nightHalt,
    otherChargeName,
    otherCharge,
    discountType,
    discountValue,
    gstEnabled,
    gstRate,
    gstType,
    note,
    advanceOption,
    bookingFeePayable,
    bookingFeePaidNow,
    adjustableAdvancePaidNow,
    advanceMode,
    advanceDate,
    advanceReference,
    advanceNote,
    paymentDueDate,
  ]);

  function applyDraft(d: StoredDraftState) {
    setStep(d.step);
    setCustomerMode(d.customerMode);
    setCustomerId(d.customerId);
    setNewCustomerName(d.newCustomerName);
    setNewCustomerPhone(d.newCustomerPhone);
    setNewCustomerAltPhone(d.newCustomerAltPhone);
    setNewCustomerAddress(d.newCustomerAddress);
    setNewCustomerNotes(d.newCustomerNotes);
    setNewCustomerGstin(d.newCustomerGstin);
    setBookingDate(d.bookingDate);
    setJourneyDate(d.journeyDate);
    setJourneyTime(d.journeyTime ?? '');
    setReturnTime(d.returnTime ?? '');
    setReturnDate(d.returnDate);
    setReturnTimeKnown(d.returnTimeKnown);
    setJourneyType(d.journeyType);
    setVehicleId(d.vehicleId);
    setAdditionalVehicleIds(d.additionalVehicleIds);
    setVehicleStartLocation(d.vehicleStartLocation);
    setPickup(d.pickup);
    setDropPlace(d.dropPlace);
    setViaStops(d.viaStops);
    saveMap(validMap(d.tripMap) ? d.tripMap : undefined);
    stale(!!d.staleRoute);
    setDistanceInputMode(d.distanceInputMode);
    setEnteredKm(d.enteredKm);
    setRepositioningKm(d.repositioningKm);
    setFareType(d.fareType);
    setRate(d.rate);
    setBasePrice(d.basePrice);
    setFreeKm(d.freeKm);
    setMinKm(d.minKm);
    setFixedPrice(d.fixedPrice);
    setDriverCharge(d.driverCharge);
    setToll(d.toll);
    setWaitingCharges(d.waitingCharges);
    setExtraKmCharges(d.extraKmCharges);
    setParking(d.parking);
    setNightHalt(d.nightHalt);
    setOtherChargeName(d.otherChargeName);
    setOtherCharge(d.otherCharge);
    setDiscountType(d.discountType);
    setDiscountValue(d.discountValue);
    setGstEnabled(d.gstEnabled);
    setGstRate(d.gstRate);
    setGstType(d.gstType);
    setNote(d.note);
    setAdvanceOption(d.advanceOption);
    setBookingFeePayable(d.bookingFeePayable);
    setBookingFeePaidNow(d.bookingFeePaidNow);
    setAdjustableAdvancePaidNow(d.adjustableAdvancePaidNow);
    setAdvanceMode(d.advanceMode);
    setAdvanceDate(d.advanceDate);
    setAdvanceReference(d.advanceReference);
    setAdvanceNote(d.advanceNote);
    setPaymentDueDate(d.paymentDueDate);
    setRecoverableDraft(null);
    setFormDirty(true);
  }

  const scheduleRange = useMemo(
    () =>
      scheduleRangeIso({
        journeyDate,
        journeyTime,
        returnDate: returnTimeKnown ? returnDate : '',
        returnTime,
        returnTimeKnown,
      }),
    [journeyDate, journeyTime, returnDate, returnTime, returnTimeKnown],
  );

  const existingSlots: BookingSlot[] = useMemo(
    () =>
      allBookings.map((b) => ({
        booking_vehicles: b.booking_vehicles,
        id: b.id,
        vehicle_id: b.vehicle_id,
        start_at: b.start_at,
        end_at: b.end_at,
        status: b.status,
        pickup: b.pickup,
        drop_place: b.drop_place,
        customer_name: b.customer?.name ?? null,
      })),
    [allBookings],
  );

  const availability = useMemo(
    () =>
      partitionVehiclesByAvailability(
        vehicles,
        existingSlots,
        scheduleRange.valid ? scheduleRange.startIso : null,
        scheduleRange.valid ? scheduleRange.endIso : null,
        {
          excludeBookingId: existingBooking?.id,
          currentVehicleId: existingBooking?.vehicle_id,
        },
      ),
    [vehicles, existingSlots, scheduleRange, existingBooking],
  );

  const dateWiseSchedule = useMemo(
    () =>
      buildDateWiseAvailability(
        vehicles,
        existingSlots,
        journeyDate,
        returnTimeKnown ? returnDate : journeyDate,
        {
          excludeBookingId: existingBooking?.id,
          currentVehicleId: existingBooking?.vehicle_id,
          referenceTodayYmd: todayYmd,
        },
      ),
    [vehicles, existingSlots, journeyDate, returnDate, returnTimeKnown, existingBooking, todayYmd],
  );

  // Keep default vehicle selection aligned with free vehicles for newly selected dates
  useEffect(() => {
    if (isEdit || loading || availability.freeVehicles.length === 0) return;
    const stillFree = availability.freeVehicles.some((v) => v.id === vehicleId);
    if (!stillFree) {
      const nextV = availability.freeVehicles[0];
      setVehicleId(nextV.id);
      setAdditionalVehicleIds((items) => items.filter((x) => x !== nextV.id));
      if (!ratesCustomized) {
        setRate(String(nextV.per_km_rate));
        setBasePrice(String(nextV.base_price));
      }
    }
  }, [isEdit, loading, availability.freeVehicles, vehicleId, ratesCustomized]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === vehicleId) ?? null,
    [vehicles, vehicleId],
  );

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const selectedCustomerStats = useMemo(() => {
    if (!customerId) return { count: 0, due: 0 };
    const list = allBookings.filter(
      (b) =>
        b.customer_id === customerId &&
        b.id !== existingBooking?.id &&
        resolveIndependentBookingStatus(b) !== 'cancelled',
    );
    const due = list.reduce((sum, b) => sum + bookingBalance(b), 0);
    return { count: list.length, due: Math.round(due * 100) / 100 };
  }, [allBookings, customerId, existingBooking?.id]);

  // Duplicate mobile detector when creating a new customer
  const duplicateCustomerByPhone = useMemo(() => {
    if (customerMode !== 'new') return null;
    const norm = normalizePhoneInput(newCustomerPhone);
    if (!norm || norm.length < 10) return null;
    return customers.find((c) => normalizePhoneInput(c.phone ?? '') === norm) ?? null;
  }, [customerMode, customers, newCustomerPhone]);

  const filteredCustomers = useMemo(() => {
    const q = customerLookup.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.address ?? '').toLowerCase().includes(q),
    );
  }, [customers, customerLookup]);

  const filteredRoutes = useMemo(() => {
    const q = routeLookup.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter(
      (r) => r.from_place.toLowerCase().includes(q) || r.to_place.toLowerCase().includes(q),
    );
  }, [routes, routeLookup]);

  const distanceCalc = useMemo(
    () =>
      calculateChargeableDistance({
        journeyType,
        distanceInputMode,
        enteredKm: numOrZero(enteredKm),
        repositioningKm: numOrZero(repositioningKm),
      }),
    [journeyType, distanceInputMode, enteredKm, repositioningKm],
  );

  const feePayableNum =
    advanceOption === 'booking_fee' || advanceOption === 'both'
      ? numOrZero(bookingFeePayable)
      : isEdit
        ? numOrZero(bookingFeePayable)
        : 0;
  const feePaidNowNum =
    !isEdit && (advanceOption === 'booking_fee' || advanceOption === 'both')
      ? numOrZero(bookingFeePaidNow)
      : 0;
  const adjAdvancePaidNum =
    !isEdit && (advanceOption === 'adjustable' || advanceOption === 'both')
      ? numOrZero(adjustableAdvancePaidNow)
      : 0;

  const previewPayments = useMemo(() => {
    if (isEdit && existingBooking) {
      return existingBooking.payments ?? [];
    }
    const list: Array<{
      amount: number;
      allocation: 'fare' | 'booking_fee';
      category: 'adjustable_advance' | 'booking_fee';
      adjusts_bill: boolean;
    }> = [];
    if (feePaidNowNum > 0) {
      list.push({
        amount: feePaidNowNum,
        allocation: 'booking_fee',
        category: 'booking_fee',
        adjusts_bill: false,
      });
    }
    if (adjAdvancePaidNum > 0) {
      list.push({
        amount: adjAdvancePaidNum,
        allocation: 'fare',
        category: 'adjustable_advance',
        adjusts_bill: true,
      });
    }
    return list;
  }, [isEdit, existingBooking, feePaidNowNum, adjAdvancePaidNum]);

  const currentFareInput = useMemo(
    () => ({
      fare_type: fareType,
      rate: numOrZero(rate),
      min_km: numOrZero(minKm),
      base_price: numOrZero(basePrice),
      free_km: numOrZero(freeKm),
      fixed_price: numOrZero(fixedPrice),
      estimated_km: distanceCalc.totalChargeableKm,
      chargeable_distance: distanceCalc.totalChargeableKm,
      start_odo: existingBooking?.start_odo ?? null,
      end_odo: existingBooking?.end_odo ?? null,
      driver_charge: numOrZero(driverCharge),
      toll: numOrZero(toll),
      parking: numOrZero(parking),
      night_halt: numOrZero(nightHalt),
      waiting_charges: numOrZero(waitingCharges),
      extra_km_charges: numOrZero(extraKmCharges),
      other_charge: numOrZero(otherCharge),
      discount: discountType === 'fixed' ? numOrZero(discountValue) : 0,
      discount_type: discountType,
      discount_value: numOrZero(discountValue),
      booking_fee: feePayableNum,
      gst_enabled: gstEnabled,
      gst_rate: gstEnabled ? numOrZero(gstRate) : 0,
    }),
    [
      fareType,
      rate,
      minKm,
      basePrice,
      freeKm,
      fixedPrice,
      distanceCalc.totalChargeableKm,
      existingBooking,
      driverCharge,
      toll,
      parking,
      nightHalt,
      waitingCharges,
      extraKmCharges,
      otherCharge,
      discountType,
      discountValue,
      feePayableNum,
      gstEnabled,
      gstRate,
    ],
  );

  const liveFinance = useMemo(
    () =>
      calculateBookingFinance({
        fareInput: currentFareInput,
        gstType,
        bookingStatus: 'confirmed',
        journeyStatus: 'not_started',
        payments: previewPayments,
      }),
    [currentFareInput, gstType, previewPayments],
  );

  const fareComponents = useMemo(
    () => calculateTripFareComponentBreakdown(currentFareInput),
    [currentFareInput],
  );

  const gstSplitBreakdown = useMemo(
    () => splitGst(liveFinance.gst, gstType),
    [liveFinance.gst, gstType],
  );

  const extraChargeLines = useMemo(
    () =>
      [
        { label: t.bookings.tollLabel.replace(/\s*\(₹\)/, ''), amount: numOrZero(toll) },
        {
          label: t.bookings.driverChargeLabel.replace(/\s*\(₹\)/, ''),
          amount: numOrZero(driverCharge),
        },
        { label: t.bookings.parkingLabel.replace(/\s*\(₹\)/, ''), amount: numOrZero(parking) },
        { label: t.bookings.nightHaltLabel.replace(/\s*\(₹\)/, ''), amount: numOrZero(nightHalt) },
        {
          label: t.bookingV3.fields.waitingCharges.replace(/\s*\(₹\)/, ''),
          amount: numOrZero(waitingCharges),
        },
        {
          label: t.bookingV3.fields.extraKmCharges.replace(/\s*\(₹\)/, ''),
          amount: numOrZero(extraKmCharges),
        },
        {
          label:
            otherChargeName.trim() || t.bookings.otherChargeAmountLabel.replace(/\s*\(₹\)/, ''),
          amount: numOrZero(otherCharge),
        },
      ].filter((item) => item.amount > 0),
    [
      t,
      toll,
      driverCharge,
      parking,
      nightHalt,
      waitingCharges,
      extraKmCharges,
      otherChargeName,
      otherCharge,
    ],
  );

  function handleSelectVehicle(v: Vehicle) {
    setFormDirty(true);
    setVehicleId(v.id);
    setAdditionalVehicleIds((items) => items.filter((x) => x !== v.id));
    if (!ratesCustomized) {
      setRate(String(v.per_km_rate));
      setBasePrice(String(v.base_price));
    }
  }

  function applyRoute(r: RouteItem) {
    setFormDirty(true);
    detach();
    setPickup(r.from_place);
    setDropPlace(r.to_place);
    const fixedAmt = journeyType === 'one_way' ? r.one_way_price : r.round_trip_price;
    if (fixedAmt != null && fixedAmt > 0) {
      setFareType('fixed');
      setFixedPrice(String(fixedAmt));
      setRatesCustomized(true);
    }
    setRoutePickerOpen(false);
  }

  function validateStep(targetStep: WizardStep): string | null {
    if (targetStep === 1) {
      if (customerMode === 'existing' && !customerId) {
        return t.bookings.validation.customerRequired;
      }
      if (customerMode === 'new') {
        if (!newCustomerName.trim()) {
          return t.bookings.validation.customerNameRequired;
        }
        const phoneDigits = newCustomerPhone.replace(/\D/g, '');
        if (phoneDigits.length < 10) {
          return t.bookings.validation.customerPhoneInvalid;
        }
      }
    }
    if (targetStep === 2) {
      if (!bookingDate) return t.bookings.validation.bookingDateRequired;
      if (!journeyDate) return t.bookings.validation.bookingDateRequired;
      if (!scheduleRange.valid) return t.bookings.validation.endAfterStart;
      if (vehicles.length > 0 && availability.freeVehicles.length === 0) {
        return t.bookingV3.wizard.allBusyAlert;
      }
    }
    if (
      targetStep === 4 &&
      ((discountType === 'percentage' && numOrZero(discountValue) > 100) ||
        (gstEnabled && numOrZero(gstRate) > 100))
    )
      return '0 – 100%';
    if (
      targetStep === 5 &&
      (feePaidNowNum > feePayableNum || adjAdvancePaidNum > liveFinance.journeyTotal)
    )
      return t.accounts.validation.amountInvalid;
    if (targetStep === 3) {
      if (staleRoute && fareType !== 'fixed') return labels.stale;
      if (!vehicleId) return t.bookings.validation.vehicleRequired;
      if (!pickup.trim()) return t.bookings.validation.pickupRequired;
      if (additionalVehicleIds.some((id) => !availability.freeVehicles.some((v) => v.id === id)))
        return t.bookings.doubleBookingError;
      const isBusy = availability.busyVehicles.some((bv) =>
        [vehicleId, ...additionalVehicleIds].includes(bv.vehicle.id),
      );
      if (isBusy) return t.bookings.doubleBookingError;
    }
    return null;
  }

  useEffect(() => {
    document.querySelector('[data-page-content]')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);
  function handleNextStep() {
    setSubmitError(null);
    const err = validateStep(step);
    if (err) {
      setSubmitError(err);
      return;
    }
    setStep((s) => Math.min(6, s + 1) as WizardStep);
  }

  async function handleSaveBooking(mode: 'confirm' | 'draft') {
    if (!user || savingTarget) return;
    setSubmitError(null);

    if (mode === 'draft' && (feePaidNowNum > 0 || adjAdvancePaidNum > 0)) {
      setSubmitError(
        t.bookingV3.actions.confirmBookingShort +
          ' · ' +
          t.bookings.validation.paymentAmountInvalid,
      );
      return;
    }
    if (!scheduleRange.valid) {
      setStep(2);
      setSubmitError(t.bookings.validation.endAfterStart);
      return;
    }
    if (mode === 'confirm') {
      for (const s of [1, 2, 3, 4, 5] as WizardStep[]) {
        const err = validateStep(s);
        if (err) {
          setStep(s);
          setSubmitError(err);
          return;
        }
      }
    } else {
      const err1 = validateStep(1);
      if (err1) {
        setStep(1);
        setSubmitError(err1);
        return;
      }
      if (!vehicleId || !pickup.trim()) {
        setStep(3);
        setSubmitError(
          !vehicleId ? t.bookings.validation.vehicleRequired : t.bookings.validation.pickupRequired,
        );
        return;
      }
    }

    const legacyTripType: TripType = journeyType === 'one_way' ? 'one_way' : 'round_trip';
    const legacyStatus =
      mode === 'draft'
        ? 'enquiry'
        : isEdit && existingBooking && existingBooking.status !== 'enquiry'
          ? existingBooking.status
          : 'confirmed';
    const independentBookingStatus = mode === 'draft' ? 'draft' : 'confirmed';
    const independentJourneyStatus =
      isEdit && existingBooking?.journey_status ? existingBooking.journey_status : 'not_started';

    const actor = profile?.full_name || user.email || null;
    const pricingSnapshot: BookingPricingSnapshot = {
      ...(tripMap ? { route_map: tripMap } : {}),
      fare_type: fareType,
      rate: numOrZero(rate),
      min_km: numOrZero(minKm),
      base_price: numOrZero(basePrice),
      free_km: numOrZero(freeKm),
      fixed_price: numOrZero(fixedPrice),
      estimated_km: distanceCalc.totalChargeableKm,
      one_way_distance: numOrZero(enteredKm),
      repositioning_km: numOrZero(repositioningKm),
      distance_input_mode: distanceInputMode,
      booking_fee: feePayableNum,
      discount_type: discountType,
      discount_value: numOrZero(discountValue),
      gst_enabled: gstEnabled,
      gst_rate: gstEnabled ? numOrZero(gstRate) : 0,
      gst_type: gstType,
      captured_at: new Date().toISOString(),
    };

    const createdAtIso = resolveBookingCreatedAtIso(
      bookingDate,
      existingBooking?.created_at ?? null,
      todayYmd,
    );

    const allVehicleIds = Array.from(
      new Set([vehicleId, ...additionalVehicleIds.filter((x) => x !== vehicleId)]),
    );

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (savingLock.current) return;
    savingLock.current = true;
    setSavingTarget(mode);
    try {
      let generatedBkNo = isEdit
        ? (existingBooking?.booking_number ?? bookingNumberPreview)
        : isOffline
          ? 'OFF-' + submissionKeyRef.current.slice(-10).toUpperCase()
          : bookingNumberPreview;

      const fullBookingPayload: Record<string, unknown> = {
        owner_id: user.id,
        booking_number: generatedBkNo,
        booking_date: bookingDate,
        vehicle_id: vehicleId,
        customer_id: customerId,
        created_at: createdAtIso,
        start_at: scheduleRange.startIso,
        end_at: scheduleRange.endIso,
        return_time_known: returnTimeKnown,
        pickup: pickup.trim(),
        drop_place: dropPlace.trim() || null,
        vehicle_start_location: vehicleStartLocation.trim() || null,
        via_stops: viaStops,
        trip_type: legacyTripType,
        journey_type: journeyType,
        distance_input_mode: distanceInputMode,
        one_way_distance: numOrZero(enteredKm),
        repositioning_km: numOrZero(repositioningKm),
        status: legacyStatus,
        booking_status: independentBookingStatus,
        journey_status: independentJourneyStatus,
        fare_type: fareType,
        rate: numOrZero(rate),
        min_km: numOrZero(minKm),
        base_price: numOrZero(basePrice),
        free_km: numOrZero(freeKm),
        fixed_price: numOrZero(fixedPrice),
        estimated_km: distanceCalc.totalChargeableKm,
        chargeable_distance: distanceCalc.totalChargeableKm,
        estimated_fare: liveFinance.estimatedFare,
        booking_fee: feePayableNum,
        pricing_snapshot: pricingSnapshot,
        driver_charge: numOrZero(driverCharge),
        toll: numOrZero(toll),
        waiting_charges: numOrZero(waitingCharges),
        extra_km_charges: numOrZero(extraKmCharges),
        parking: numOrZero(parking),
        night_halt: numOrZero(nightHalt),
        other_charge_name: otherChargeName.trim() || null,
        other_charge: numOrZero(otherCharge),
        discount: liveFinance.discount,
        discount_type: discountType,
        discount_value: numOrZero(discountValue),
        gst_enabled: gstEnabled,
        gst_rate: gstEnabled ? numOrZero(gstRate) : 0,
        gst_type: gstType,
        payment_due_date: paymentDueDate || null,
        note: note.trim() || null,
      };

      const initialPaymentsPayload: Array<
        Parameters<typeof recordBookingPayment>[0] extends infer P ? Omit<P, 'bookingId'> : never
      > = [];

      if (mode === 'confirm' && !isEdit && feePaidNowNum > 0) {
        initialPaymentsPayload.push({
          customerId: customerMode === 'existing' ? customerId : null,
          amount: feePaidNowNum,
          category: 'booking_fee',
          allocation: 'booking_fee',
          mode: advanceMode,
          paidOn: advanceDate || todayYmd,
          reference: advanceReference.trim() || null,
          note: advanceNote.trim() || t.bookingV3.advanceOptions.bookingFeeTitle,
          adjustsBill: false,
          isAdvance: true,
          actor,
        });
      }

      if (mode === 'confirm' && !isEdit && adjAdvancePaidNum > 0) {
        initialPaymentsPayload.push({
          customerId: customerMode === 'existing' ? customerId : null,
          amount: adjAdvancePaidNum,
          category: 'adjustable_advance',
          allocation: 'fare',
          mode: advanceMode,
          paidOn: advanceDate || todayYmd,
          reference: advanceReference.trim() || null,
          note: advanceNote.trim() || t.bookings.advanceDefaultNote,
          adjustsBill: true,
          isAdvance: true,
          actor,
        });
      }

      const request: OfflineBookingPayload = {
        idempotencyKey: submissionKeyRef.current,
        bookingRow: fullBookingPayload,
        vehicleIds: allVehicleIds,
        bookingDate,
        initialPayments: initialPaymentsPayload,
        customerLookupData: {
          existingCustomerId: customerMode === 'existing' ? customerId : null,
          newCustomer:
            customerMode === 'new'
              ? {
                  name: newCustomerName.trim(),
                  phone: normalizePhoneInput(newCustomerPhone),
                  alternate_phone: normalizePhoneInput(newCustomerAltPhone),
                  address: newCustomerAddress.trim() || null,
                  notes: newCustomerNotes.trim() || null,
                  gstin: newCustomerGstin.trim().toUpperCase() || null,
                }
              : undefined,
        },
        editId: existingBooking?.id,
        version: existingBooking?.updated_at,
      };
      if (isOffline) {
        await enqueueOfflineMutation({
          id: submissionKeyRef.current,
          idempotencyKey: submissionKeyRef.current,
          kind: 'create_booking',
          summary: [
            customerMode === 'new' ? newCustomerName : selectedCustomer?.name,
            selectedVehicle?.name,
          ].join(' · '),
          payload: request,
        });
        if (isEdit) {
          setFormDirty(false);
          showToast({ message: t.bookingV3.sync.offlineNotice });
          navigate('/bookings');
          return;
        }
        await clearBookingDraft();
        setFormDirty(false);
        const offlineBookingPreview: BookingWithRelations = {
          id: submissionKeyRef.current,
          booking_number: generatedBkNo,
          booking_date: bookingDate,
          vehicle_id: vehicleId,
          customer_id: customerId || 'offline-cust',
          start_at: scheduleRange.startIso,
          end_at: scheduleRange.endIso,
          pickup: pickup.trim(),
          drop_place: dropPlace.trim() || null,
          status: legacyStatus,
          booking_status: independentBookingStatus,
          journey_status: independentJourneyStatus,
          fare_type: fareType,
          rate: numOrZero(rate),
          min_km: numOrZero(minKm),
          base_price: numOrZero(basePrice),
          free_km: numOrZero(freeKm),
          fixed_price: numOrZero(fixedPrice),
          estimated_km: distanceCalc.totalChargeableKm,
          start_odo: null,
          end_odo: null,
          driver_charge: numOrZero(driverCharge),
          toll: numOrZero(toll),
          parking: numOrZero(parking),
          night_halt: numOrZero(nightHalt),
          discount: liveFinance.discount,
          vehicle: selectedVehicle,
          customer: {
            id: customerId || 'offline',
            name:
              customerMode === 'new'
                ? newCustomerName.trim()
                : (selectedCustomer?.name ?? 'Customer'),
            phone:
              customerMode === 'new'
                ? normalizePhoneInput(newCustomerPhone)
                : (selectedCustomer?.phone ?? null),
            address:
              customerMode === 'new'
                ? newCustomerAddress.trim() || null
                : (selectedCustomer?.address ?? null),
          },
          payments: [],
        };
        setConfirmedModalData({
          booking: offlineBookingPreview,
          bookingNumber: generatedBkNo,
          businessName: profile?.business_name || t.appName,
          scheduleLabel: formatTripScheduleSpan(
            scheduleRange.startIso,
            scheduleRange.endIso,
            returnTimeKnown,
          ),
          stopsText: viaStops.join(' → '),
          totalFare: liveFinance.journeyTotal,
          bookingFee: feePayableNum,
          adjustableAdvancePaid: adjAdvancePaidNum,
          bookingFeePaid: feePaidNowNum,
          totalReceived: feePaidNowNum + adjAdvancePaidNum,
          balanceDue: liveFinance.totalOutstanding,
          isDraft: mode === 'draft',
          isOfflineQueued: true,
        });
        return;
      }

      if (!supabase) {
        setSubmitError('Database not connected');
        return;
      }

      const { booking: savedBooking, customer: resolvedCustomerObj } = await submitTrip(request);
      generatedBkNo = savedBooking.booking_number ?? generatedBkNo;
      setFormDirty(false);
      if (isEdit) {
        showToast({ message: t.common.save });
        navigate('/bookings/' + savedBooking.id);
        return;
      }
      await clearBookingDraft().catch(() =>
        window.dispatchEvent(new Event('safarbook:storage-error')),
      );
      const previewBookingVehicles = allVehicleIds
        .map((vid, idx) => {
          const vObj = vehicles.find((x) => x.id === vid);
          if (!vObj) return null;
          return {
            id: `${savedBooking.id}-v-${idx}`,
            booking_id: savedBooking.id,
            vehicle_id: vid,
            assigned_start_at: scheduleRange.startIso,
            assigned_end_at: scheduleRange.endIso,
            status:
              independentBookingStatus === 'draft' ? ('draft' as const) : ('confirmed' as const),
            vehicle: vObj,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const previewBookingObj: BookingWithRelations = {
        ...savedBooking,
        booking_number: generatedBkNo,
        booking_date: bookingDate,
        via_stops: viaStops,
        vehicle: selectedVehicle,
        customer: resolvedCustomerObj,
        booking_vehicles: previewBookingVehicles.length > 0 ? previewBookingVehicles : undefined,
        payments: [],
      };

      const receiptUrl = null;
      setConfirmedModalData({
        booking: previewBookingObj,
        bookingNumber: generatedBkNo,
        businessName: profile?.business_name || t.appName,
        scheduleLabel: formatTripScheduleSpan(
          scheduleRange.startIso,
          scheduleRange.endIso,
          returnTimeKnown,
        ),
        stopsText: viaStops.join(' → '),
        totalFare: liveFinance.journeyTotal,
        bookingFee: feePayableNum,
        adjustableAdvancePaid: adjAdvancePaidNum,
        bookingFeePaid: feePaidNowNum,
        totalReceived: feePaidNowNum + adjAdvancePaidNum,
        balanceDue: liveFinance.totalOutstanding,
        isDraft: mode === 'draft',
        celebrate: mode === 'confirm' && !isEdit,
        edited: isEdit,
        receiptUrl,
      });
    } catch (err) {
      setSubmitError(
        getDbErrorKind(err) === 'doubleBooking'
          ? t.bookings.doubleBookingError
          : ((err as Error)?.message ?? String(err)),
      );
    } finally {
      savingLock.current = false;
      setSavingTarget(null);
    }
  }

  const inputClass =
    'min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] focus:border-[var(--accent)] focus:outline-none';
  const cardClass =
    'space-y-4 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] shadow-[var(--shadow-sm)]';

  const STEP_LABELS: Array<{ num: WizardStep; label: string }> = [
    { num: 1, label: t.bookingV3.steps.customer },
    { num: 2, label: t.bookingV3.steps.schedule },
    { num: 3, label: t.bookingV3.steps.vehicleRoute },
    { num: 4, label: t.bookingV3.steps.pricing },
    { num: 5, label: t.bookingV3.steps.advancePayment },
    { num: 6, label: t.bookingV3.steps.reviewConfirm },
  ];

  const backTarget = isEdit && existingBooking ? `/bookings/${existingBooking.id}` : '/bookings';

  const selectOnZeroFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (e.target.value === '0') e.target.select();
  };

  function renderBifurcatedBreakdown(includePayments = false) {
    const showTaxableRow =
      liveFinance.additionalCharges > 0 ||
      liveFinance.discount > 0 ||
      (gstEnabled && liveFinance.gst > 0);
    const halfGstRate = Math.round((numOrZero(gstRate) / 2) * 100) / 100;

    return (
      <div className="space-y-1.5 text-xs tabular-nums">
        {/* Core Trip Fare Bifurcation */}
        {fareType === 'base_km' ? (
          <>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--text-muted)]">
                {t.bookingV3.wizard.baseFareComponent}
                {numOrZero(freeKm) > 0
                  ? ` (${t.bookingV3.wizard.freeKmIncludedTag.replace('{km}', String(numOrZero(freeKm)))})`
                  : ''}
              </span>
              <span className="font-semibold text-[var(--text)]">
                {formatINR(fareComponents.baseComponent)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--text-muted)]">
                {t.bookingV3.wizard.distanceChargeComponent} ({fareComponents.extraKmBeyondFree} km
                × {formatINR(numOrZero(rate))}/km)
              </span>
              <span className="font-semibold text-[var(--text)]">
                {formatINR(fareComponents.distanceComponent)}
              </span>
            </div>
          </>
        ) : fareType === 'per_km' ? (
          <div className="flex justify-between gap-2">
            <span className="text-[var(--text-muted)]">
              {t.bookingV3.wizard.distanceChargeComponent} ({fareComponents.billableKm} km ×{' '}
              {formatINR(numOrZero(rate))}/km
              {numOrZero(minKm) > fareComponents.chargeableKm
                ? ` · ${t.bookingV3.wizard.minKmAppliedTag.replace('{km}', String(numOrZero(minKm)))}`
                : ''}
              )
            </span>
            <span className="font-semibold text-[var(--text)]">
              {formatINR(fareComponents.distanceComponent)}
            </span>
          </div>
        ) : (
          <div className="flex justify-between gap-2">
            <span className="text-[var(--text-muted)]">
              {t.bookingV3.wizard.fixedFareComponent}
              {fareComponents.chargeableKm > 0 ? ` (${fareComponents.chargeableKm} km)` : ''}
            </span>
            <span className="font-semibold text-[var(--text)]">
              {formatINR(fareComponents.baseComponent)}
            </span>
          </div>
        )}

        {showTaxableRow ? (
          <div className="flex justify-between gap-2 border-t border-dashed border-[var(--border)] pt-1.5 font-semibold">
            <span className="text-[var(--text)]">{t.bookingV3.wizard.tripFareSubtotal}</span>
            <span className="text-[var(--text)]">{formatINR(liveFinance.estimatedFare)}</span>
          </div>
        ) : null}

        {/* Itemized Extra Charges */}
        {extraChargeLines.map((line, i) => (
          <div key={`${line.label}-${i}`} className="flex justify-between gap-2">
            <span className="text-[var(--text-muted)]">+ {line.label}</span>
            <span className="font-semibold text-[var(--text)]">{formatINR(line.amount)}</span>
          </div>
        ))}
        {extraChargeLines.length > 1 ? (
          <div className="flex justify-between gap-2 font-semibold">
            <span className="text-[var(--text-muted)]">
              {t.bookingV3.wizard.extraChargesSubtotal}
            </span>
            <span className="text-[var(--text)]">+ {formatINR(liveFinance.additionalCharges)}</span>
          </div>
        ) : null}

        {/* Discount */}
        {liveFinance.discount > 0 ? (
          <div className="flex justify-between gap-2 text-[var(--success)]">
            <span>
              {t.bookings.discountSummaryLabel}
              {discountType === 'percentage' ? ` (${numOrZero(discountValue)}%)` : ''}
            </span>
            <span className="font-semibold">− {formatINR(liveFinance.discount)}</span>
          </div>
        ) : null}

        {/* Taxable Subtotal + Bifurcated GST */}
        {gstEnabled && (liveFinance.gst > 0 || numOrZero(gstRate) > 0) ? (
          <>
            <div className="flex justify-between gap-2 border-t border-dashed border-[var(--border)] pt-1.5">
              <span className="text-[var(--text-muted)]">{t.bookingV3.wizard.taxableSubtotal}</span>
              <span className="font-semibold text-[var(--text)]">
                {formatINR(liveFinance.subtotal)}
              </span>
            </div>
            {gstType === 'cgst_sgst' ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">CGST ({halfGstRate}%)</span>
                  <span className="font-semibold text-[var(--text)]">
                    {formatINR(gstSplitBreakdown.cgst)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">SGST ({halfGstRate}%)</span>
                  <span className="font-semibold text-[var(--text)]">
                    {formatINR(gstSplitBreakdown.sgst)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">IGST ({numOrZero(gstRate)}%)</span>
                <span className="font-semibold text-[var(--text)]">
                  {formatINR(gstSplitBreakdown.igst)}
                </span>
              </div>
            )}
          </>
        ) : null}

        {/* Journey Total */}
        <div className="flex justify-between gap-2 border-t border-[var(--border)] pt-2 font-extrabold">
          <span className="text-[var(--text)]">{t.bookingV3.wizard.journeyFareTotal}</span>
          <span className="text-[var(--accent)]">{formatINR(liveFinance.journeyTotal)}</span>
        </div>

        {/* Separate Fee & Payments (Steps 5–6 or when fee > 0) */}
        {includePayments || liveFinance.separateBookingFee > 0 ? (
          <>
            {liveFinance.separateBookingFee > 0 ? (
              <div className="flex justify-between gap-2 font-semibold text-[var(--accent)]">
                <span>{t.bookingV3.wizard.bookingFeeSeparate}</span>
                <span>+ {formatINR(liveFinance.separateBookingFee)}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-2 border-t border-[var(--border)] pt-2 text-sm font-extrabold">
              <span className="text-[var(--text)]">{t.bookingV3.wizard.grandTotalPayable}</span>
              <span className="text-[var(--text)]">{formatINR(liveFinance.grandTotalPayable)}</span>
            </div>
            {includePayments ? (
              <>
                <div className="flex justify-between gap-2 text-[var(--success)]">
                  <span>{t.bookings.paidLabel}</span>
                  <span className="font-bold">{formatINR(liveFinance.netPaymentsReceived)}</span>
                </div>
                <div className="flex justify-between gap-2 text-sm font-extrabold text-[var(--accent)]">
                  <span>{t.bookings.balanceLabel}</span>
                  <span>{formatINR(liveFinance.totalOutstanding)}</span>
                </div>
              </>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  if (loading) {
    return (
      <Page title={isEdit ? t.bookings.editTitle : t.bookings.newTitle} backTo={backTarget}>
        <LoadingState variant="bookings" />
      </Page>
    );
  }

  if (loadError) {
    return (
      <Page title={isEdit ? t.bookings.editTitle : t.bookings.newTitle} backTo={backTarget}>
        <ErrorState message={loadError} onRetry={() => void loadData()} />
      </Page>
    );
  }

  return (
    <Page
      title={isEdit ? t.bookings.editTitle : t.bookings.newTitle}
      backTo={backTarget}
      stickyBar={
        <StickyActionBar>
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setSubmitError(null);
                setStep((s) => Math.max(1, s - 1) as WizardStep);
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] px-3.5 text-xs font-semibold whitespace-nowrap text-[var(--text)] transition active:scale-[0.98] sm:px-4 sm:text-sm"
            >
              {t.bookingV3.actions.previousShort}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (formDirty ? setLeaveConfirmOpen(true) : navigate(backTarget))}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] px-3.5 text-xs font-semibold whitespace-nowrap text-[var(--text)] transition active:scale-[0.98] sm:px-4 sm:text-sm"
            >
              {t.common.cancel}
            </button>
          )}

          {!isEdit ? (
            <button
              type="button"
              disabled={savingTarget !== null}
              onClick={() => void handleSaveBooking('draft')}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-bold whitespace-nowrap text-[var(--text)] transition active:scale-[0.98] disabled:opacity-60 sm:px-4 sm:text-sm"
            >
              {savingTarget === 'draft' ? t.common.saving : t.bookingV3.actions.saveDraftShort}
            </button>
          ) : null}

          {step < 6 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[48px] flex-auto items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3.5 text-xs font-bold whitespace-nowrap text-[var(--on-accent)] shadow-[var(--shadow-sm)] transition active:scale-[0.98] hover:bg-[var(--accent-hover)] sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <span>{t.bookingV3.actions.next}</span>
              <Icon name="arrowRight" size={16} className="shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              disabled={savingTarget !== null}
              data-confirm={
                confirmedModalData?.celebrate
                  ? 'done'
                  : savingTarget === 'confirm'
                    ? 'waiting'
                    : 'ready'
              }
              onClick={() => void handleSaveBooking('confirm')}
              className="inline-flex min-h-[48px] flex-auto items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3.5 text-xs font-bold whitespace-nowrap text-[var(--on-accent)] shadow-[var(--shadow-sm)] transition active:scale-[0.98] hover:bg-[var(--accent-hover)] disabled:opacity-60 sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <Icon
                name={savingTarget === 'confirm' ? 'refresh' : 'checkCircle'}
                size={16}
                className="shrink-0"
              />
              <span>
                {confirmedModalData?.celebrate
                  ? mobile('success')
                  : savingTarget === 'confirm'
                    ? t.common.saving
                    : isEdit
                      ? t.common.save
                      : t.bookingV3.actions.confirmBookingShort}
              </span>
            </button>
          )}
        </StickyActionBar>
      }
    >
      <div className="space-y-4">
        <OfflineSyncBanner />

        {/* Recoverable Draft Banner */}
        {recoverableDraft ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/55 bg-[var(--accent-soft)] p-3.5 text-xs">
            <div>
              <p className="font-bold text-[var(--text)]">
                {t.bookingV3.actions.recoverDraftTitle}
              </p>
              <p className="text-[var(--text-muted)]">{t.bookingV3.actions.recoverDraftBody}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => applyDraft(recoverableDraft)}
                className="min-h-[40px] rounded-xl bg-[var(--primary)] px-3 font-bold text-[var(--on-primary)]"
              >
                {t.bookingV3.actions.restoreDraft}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoverableDraft(null);
                  void clearBookingDraft();
                }}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold text-[var(--text)]"
              >
                {t.bookingV3.actions.discardDraft}
              </button>
            </div>
          </div>
        ) : null}

        {/* 6-Step Horizontal Connected Stepper */}
        <nav
          data-wizard
          aria-label={mobile('step')}
          className="relative rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-1.5 py-2.5 shadow-[var(--shadow-sm)] sm:px-4 sm:py-3"
        >
          <header className="step-caption">
            <span>
              {mobile('step')} {step} / 6
            </span>
            <strong className="flex items-center gap-1.5"><Icon size={16} name={(['user','calendar','car','rupee','wallet','checkCircle'] as const)[step-1]}/>{STEP_LABELS[step - 1].label}</strong>
          </header>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[24px] right-[8.5%] left-[8.5%] h-[2px] bg-[var(--border)] sm:top-[28px]"
          >
            <div
              className="h-full bg-[var(--success)] transition-all duration-300"
              style={{ width: `${((step - 1) / 5) * 100}%` }}
            />
          </div>
          <div className="relative z-10 grid grid-cols-6 gap-0.5 sm:gap-1.5">
            {STEP_LABELS.map((item) => {
              const active = step === item.num;
              const completed = step > item.num;
              return (
                <button
                  key={item.num}
                  aria-label={item.label}
                  aria-current={active ? 'step' : undefined}
                  data-filled={active || completed}
                  type="button"
                  onClick={() => {
                    if (item.num < step) {
                      setSubmitError(null);
                      setStep(item.num);
                    } else if (item.num > step) {
                      const err = validateStep(step);
                      if (err) {
                        setSubmitError(err);
                      } else {
                        setSubmitError(null);
                        setStep(item.num);
                      }
                    }
                  }}
                  className="flex min-h-[54px] flex-col items-center justify-start gap-1 px-0.5 text-center transition focus-visible:outline-2"
                >
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition sm:h-8 sm:w-8 ${
                      completed
                        ? 'bg-[var(--success)] text-[var(--on-success)] shadow-xs'
                        : active
                          ? 'bg-[var(--accent)] text-[var(--on-accent)] ring-4 ring-[var(--accent)]/25 shadow-sm'
                          : 'border border-[var(--border-strong)] bg-[var(--surface-sunken)] text-[var(--text-muted)]'
                    }`}
                  >
                    {completed ? <Icon name="check" size={16} strokeWidth={2.5} /> : item.num}
                  </span>
                  <span
                    className={`w-full text-[9.5px] leading-[1.15] font-semibold break-words sm:text-xs ${
                      active || completed
                        ? 'font-bold text-[var(--text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[var(--danger)]/45 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger)]"
          >
            {submitError}
          </div>
        ) : null}

        {/* Main Grid: Active Wizard Step + Desktop Sticky Financial Summary (Steps 4–6) */}
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          <div
            key={step}
            data-backward={backward}
            data-stage={step}
            className={`sb-step min-w-0 space-y-4 ${step >= 4 ? 'lg:col-span-8' : 'lg:col-span-12'}`}
          >
            {/* STEP 1: CUSTOMER INFORMATION */}
            {step === 1 ? (
              <section className={cardClass}>
                <div className="flex items-center gap-2">
                  <Icon name="user" size={18} className="shrink-0 text-[var(--accent)]" />
                  <h2 className="font-heading text-base font-bold text-[var(--text)]">
                    1. {t.bookingV3.steps.customer}
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormDirty(true);
                      setCustomerMode('existing');
                      setCustomerPickerOpen(true);
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                      customerMode === 'existing'
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                    }`}
                  >
                    {t.bookings.existingCustomerTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormDirty(true);
                      setCustomerMode('new');
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                      customerMode === 'new'
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                        : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                    }`}
                  >
                    {t.bookings.newCustomerTab}
                  </button>
                </div>

                {customerMode === 'existing' ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-[var(--text-muted)]">
                        {t.bookings.customerSectionTitle} *
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomerPickerOpen(true)}
                        className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5 text-left transition hover:border-[var(--accent)]"
                      >
                        <span className="min-w-0 truncate text-sm font-bold text-[var(--text)]">
                          {selectedCustomer
                            ? `${selectedCustomer.name}${selectedCustomer.phone ? ` · ${selectedCustomer.phone}` : ''}`
                            : t.bookings.chooseCustomerPlaceholder}
                        </span>
                        <Icon name="search" size={18} className="shrink-0 text-[var(--accent)]" />
                      </button>
                    </div>

                    {selectedCustomer ? (
                      <div className="divide-y divide-[var(--border)]/60 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/75 px-3.5 py-1 text-xs">
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <span className="flex items-center gap-2 text-[var(--text-muted)]">
                            <Icon name="phone" size={16} />
                            <span>{t.customers.phoneLabel}</span>
                          </span>
                          <span className="font-mono font-bold text-[var(--text)] tabular-nums">
                            {selectedCustomer.phone || '—'}
                            {selectedCustomer.alternate_phone
                              ? ` / ${selectedCustomer.alternate_phone}`
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <span className="flex items-center gap-2 text-[var(--text-muted)]">
                            <Icon name="bookings" size={16} />
                            <span className="capitalize">{t.customers.bookingsCount}</span>
                          </span>
                          <div className="flex items-center gap-2">
                            {selectedCustomerStats.due > 0 ? (
                              <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--warning)] tabular-nums">
                                {t.customers.pendingBalance}: {formatINR(selectedCustomerStats.due)}
                              </span>
                            ) : null}
                            <span className="font-bold text-[var(--text)] tabular-nums">
                              {selectedCustomerStats.count}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <span className="flex items-center gap-2 text-[var(--text-muted)]">
                            <Icon name="receipt" size={16} />
                            <span>GSTIN</span>
                          </span>
                          <span className="font-mono font-semibold text-[var(--text)]">
                            {selectedCustomer.gstin || '—'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          <span className="flex items-center gap-2 text-[var(--text-muted)]">
                            <Icon name="mapPin" size={16} />
                            <span>{t.customers.addressLabel}</span>
                          </span>
                          <span className="max-w-[60%] text-right font-semibold break-words text-[var(--text)]">
                            {selectedCustomer.address || '—'}
                          </span>
                        </div>
                        {selectedCustomer.notes ? (
                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <span className="flex items-center gap-2 text-[var(--text-muted)]">
                              <Icon name="edit" size={16} />
                              <span>{t.bookingV3.fields.customerNotes}</span>
                            </span>
                            <span className="max-w-[60%] text-right break-words text-[var(--text-muted)]">
                              {selectedCustomer.notes}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="c-name"
                          className="block text-xs font-semibold text-[var(--text-muted)]"
                        >
                          {t.customers.nameLabel} *
                        </label>
                        <IconInputRow icon="user">
                          <input
                            id="c-name"
                            type="text"
                            value={newCustomerName}
                            onChange={(e) => {
                              setFormDirty(true);
                              setNewCustomerName(e.target.value);
                            }}
                            placeholder={t.customers.namePlaceholder}
                            className={INNER_INPUT_CLASS}
                          />
                        </IconInputRow>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="c-phone"
                          className="block text-xs font-semibold text-[var(--text-muted)]"
                        >
                          {t.customers.phoneLabel} *
                        </label>
                        <IconInputRow icon="phone">
                          <input
                            id="c-phone"
                            type="tel"
                            value={newCustomerPhone}
                            onChange={(e) => {
                              setFormDirty(true);
                              setNewCustomerPhone(e.target.value);
                            }}
                            placeholder={t.customers.phonePlaceholder}
                            className={INNER_INPUT_CLASS}
                          />
                        </IconInputRow>
                      </div>
                    </div>

                    {duplicateCustomerByPhone ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3 text-xs">
                        <span className="font-semibold text-[var(--warning)]">
                          {t.bookingV3.wizard.existingFound} {duplicateCustomerByPhone.name} (
                          {duplicateCustomerByPhone.phone})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerMode('existing');
                            setCustomerId(duplicateCustomerByPhone.id);
                          }}
                          className="min-h-[44px] rounded-lg bg-[var(--accent)] px-3 font-bold text-[var(--on-accent)]"
                        >
                          {t.bookingV3.wizard.useExisting}
                        </button>
                      </div>
                    ) : null}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="c-alt-phone"
                          className="block text-xs font-semibold text-[var(--text-muted)]"
                        >
                          {t.bookingV3.fields.alternateMobile}
                        </label>
                        <IconInputRow icon="phone">
                          <input
                            id="c-alt-phone"
                            type="tel"
                            value={newCustomerAltPhone}
                            onChange={(e) => {
                              setFormDirty(true);
                              setNewCustomerAltPhone(e.target.value);
                            }}
                            className={INNER_INPUT_CLASS}
                          />
                        </IconInputRow>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="c-gstin"
                          className="block text-xs font-semibold text-[var(--text-muted)]"
                        >
                          {t.bookings.gstinOptionalLabel}
                        </label>
                        <IconInputRow icon="receipt">
                          <input
                            id="c-gstin"
                            type="text"
                            value={newCustomerGstin}
                            onChange={(e) => {
                              setFormDirty(true);
                              setNewCustomerGstin(e.target.value.toUpperCase());
                            }}
                            placeholder={t.bookings.gstinPlaceholder}
                            className={`${INNER_INPUT_CLASS} font-mono uppercase placeholder:font-sans placeholder:normal-case`}
                          />
                        </IconInputRow>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="c-address"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.customers.addressLabel}
                      </label>
                      <IconInputRow icon="mapPin">
                        <input
                          id="c-address"
                          type="text"
                          value={newCustomerAddress}
                          onChange={(e) => {
                            setFormDirty(true);
                            setNewCustomerAddress(e.target.value);
                          }}
                          placeholder={t.customers.addressPlaceholder}
                          className={INNER_INPUT_CLASS}
                        />
                      </IconInputRow>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="c-notes"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookingV3.fields.customerNotes}
                      </label>
                      <IconInputRow icon="edit">
                        <input
                          id="c-notes"
                          type="text"
                          value={newCustomerNotes}
                          onChange={(e) => {
                            setFormDirty(true);
                            setNewCustomerNotes(e.target.value);
                          }}
                          className={INNER_INPUT_CLASS}
                        />
                      </IconInputRow>
                    </div>
                  </div>
                )}
              </section>
            ) : null}

            {/* STEP 2: BOOKING & JOURNEY SCHEDULE */}
            {step === 2 ? (
              <section className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="calendar" size={18} className="shrink-0 text-[var(--accent)]" />
                    <h2 className="font-heading text-base font-bold text-[var(--text)]">
                      2. {t.bookingV3.steps.schedule}
                    </h2>
                  </div>
                  <span className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--accent)]">
                    {bookingNumberPreview}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="s-booking-date"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookingV3.fields.bookingDate} *
                    </label>
                    <input
                      id="s-booking-date"
                      type="date"
                      value={bookingDate}
                      onChange={(e) => {
                        setFormDirty(true);
                        setBookingDate(e.target.value);
                      }}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="s-journey-date"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookingV3.fields.journeyDate} *
                    </label>
                    <input
                      id="s-journey-date"
                      type="date"
                      value={journeyDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setFormDirty(true);
                        setJourneyDate(next);
                        if (!returnDateTouched || returnDate < next) {
                          setReturnDate(next);
                        }
                      }}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>

                  {returnTimeKnown ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="s-return-date"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookingV3.fields.returnDate} *
                      </label>
                      <input
                        id="s-return-date"
                        type="date"
                        min={journeyDate}
                        value={returnDate}
                        onChange={(e) => {
                          setFormDirty(true);
                          setReturnDateTouched(true);
                          setReturnDate(e.target.value);
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-semibold">
                    {t.bookingV3.fields.journeyTime}
                    <input
                      className={inputClass}
                      type="time"
                      value={journeyTime}
                      onChange={(e) => {
                        setJourneyTime(e.target.value);
                        setFormDirty(true);
                      }}
                    />
                  </label>
                  {returnTimeKnown && (
                    <label className="text-xs font-semibold">
                      {t.bookingV3.fields.returnTime}
                      <input
                        className={inputClass}
                        type="time"
                        value={returnTime}
                        onChange={(e) => {
                          setReturnTime(e.target.value);
                          setFormDirty(true);
                        }}
                      />
                    </label>
                  )}
                </div>
                <div className="space-y-2.5 border-t border-[var(--border)] pt-2">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={!returnTimeKnown}
                      onChange={(e) => {
                        setFormDirty(true);
                        setReturnTimeKnown(!e.target.checked);
                      }}
                      className="h-5 w-5 accent-[var(--accent)]"
                    />
                    <span>{t.bookingV3.fields.returnTimeUnknown}</span>
                  </label>

                  {!returnTimeKnown ? (
                    <div className="rounded-xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3 text-xs font-medium text-[var(--warning)]">
                      {t.bookingV3.fields.returnUnknownWarning}
                    </div>
                  ) : null}
                </div>

                {/* Date-wise Vehicle Availability on Schedule Step */}
                <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--success-soft)] text-[var(--success)]">
                        <Icon name="shield" size={16} />
                      </span>
                      <h3 className="text-xs leading-tight font-bold text-[var(--text)]">
                        {t.bookingV3.wizard.dateAvailabilityTitle}
                      </h3>
                    </div>
                    {vehicles.length > 0 ? (
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          availability.freeVehicles.length > 0
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        }`}
                      >
                        {t.bookingV3.wizard.availableCount.replace(
                          '{count}',
                          String(availability.freeVehicles.length),
                        )}
                      </span>
                    ) : null}
                  </div>

                  {vehicles.length > 0 && availability.freeVehicles.length === 0 ? (
                    <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs font-semibold text-[var(--danger)]">
                      {t.bookingV3.wizard.allBusyAlert}
                    </div>
                  ) : null}

                  {dateWiseSchedule.days.length > 0 ? (
                    <div className="space-y-2">
                      {dateWiseSchedule.days.map((day) => {
                        const hasBusy = day.busyEntries.length > 0;
                        return (
                          <div
                            key={day.ymd}
                            className={`rounded-xl border p-2.5 text-xs ${
                              hasBusy
                                ? 'border-[var(--danger)]/35 bg-[var(--danger-soft)]/50'
                                : 'border-[var(--border)] bg-[var(--surface)]/75'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[var(--text)] tabular-nums">
                                {formatDateDDMMMYYYY(day.ymd)}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  hasBusy && day.freeVehicles.length === 0
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    : hasBusy
                                      ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                      : 'bg-[var(--success-soft)] text-[var(--success)]'
                                }`}
                              >
                                {hasBusy
                                  ? `${day.busyEntries.length} ${t.bookingV3.wizard.dateBusyTag}`
                                  : t.bookingV3.wizard.dateAvailableTag}
                              </span>
                            </div>

                            {hasBusy ? (
                              <div className="mt-1.5 space-y-1">
                                {day.busyEntries.map((entry, idx) => (
                                  <p
                                    key={`${entry.vehicle.id}-${entry.slot.id}-${idx}`}
                                    className="font-medium text-[var(--danger)]"
                                  >
                                    {entry.vehicle.name} ({entry.vehicle.reg_number}) —{' '}
                                    {t.bookingV3.wizard.dateBusyTag}
                                    {entry.slot.customer_name
                                      ? ` · ${entry.slot.customer_name}`
                                      : ''}
                                    {entry.slot.pickup
                                      ? ` (${[entry.slot.pickup, entry.slot.drop_place]
                                          .filter(Boolean)
                                          .join(' → ')})`
                                      : ''}
                                  </p>
                                ))}
                                {day.freeVehicles.length > 0 ? (
                                  <p className="text-[11px] font-medium text-[var(--success)]">
                                    {t.bookingV3.wizard.dateAvailableTag}:{' '}
                                    {day.freeVehicles
                                      .map((v) => `${v.name} (${v.reg_number})`)
                                      .join(', ')}
                                  </p>
                                ) : null}
                              </div>
                            ) : (
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {day.freeVehicles.length === 1
                                  ? `${day.freeVehicles[0].name} (${day.freeVehicles[0].reg_number})`
                                  : t.bookingV3.wizard.allAvailableOnDate}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="space-y-1.5 border-t border-[var(--border)]/60 pt-2.5">
                    <p className="text-[11px] font-bold text-[var(--text-muted)]">
                      {t.bookingV3.wizard.upcomingBookedTitle}
                    </p>
                    {dateWiseSchedule.upcomingBooked.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.bookingV3.wizard.noUpcomingBookings}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {dateWiseSchedule.upcomingBooked.slice(0, 6).map((item) => (
                          <div
                            key={`${item.slot.id}-${item.vehicle.id}`}
                            className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                              item.overlapsSelected
                                ? 'border-[var(--danger)]/45 bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'border-[var(--border)] bg-[var(--surface)]/80 text-[var(--text)]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                                <Icon name="calendar" size={16} />
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold tabular-nums">
                                  {formatTripDateSpan(item.slot.start_at, item.slot.end_at)} ·{' '}
                                  {item.vehicle.name}
                                </p>
                                <p className="text-[11px] opacity-80">
                                  {item.slot.customer_name ?? 'Booked'} ·{' '}
                                  {[item.slot.pickup, item.slot.drop_place]
                                    .filter(Boolean)
                                    .join(' → ')}
                                </p>
                              </div>
                            </div>
                            {item.overlapsSelected ? (
                              <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--danger)]">
                                {t.bookingV3.wizard.overlapConflictTag}
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            {/* STEP 3: VEHICLE & ROUTE INFORMATION */}
            {step === 3 && additionalVehicleIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {additionalVehicleIds
                  .filter((x) => x !== vehicleId)
                  .map((id) => (
                    <button
                      type="button"
                      className="sb-action"
                      key={id}
                      onClick={() => {
                        setAdditionalVehicleIds((items) => items.filter((x) => x !== id));
                        setFormDirty(true);
                      }}
                    >
                      {vehicles.find((v) => v.id === id)?.reg_number} ×
                    </button>
                  ))}
              </div>
            )}
            {step === 3 ? (
              <section className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="car" size={18} className="shrink-0 text-[var(--accent)]" />
                    <h2 className="font-heading text-base font-bold text-[var(--text)]">
                      3. {t.bookingV3.steps.vehicleRoute}
                    </h2>
                  </div>
                  {routes.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setRoutePickerOpen(true)}
                      className="min-h-[44px] rounded-full border border-[var(--accent)]/60 bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--text)] transition hover:border-[var(--accent)]"
                    >
                      {t.bookings.applyRouteLabel}
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="sb-map-entry"
                  data-testid="plan-on-map"
                  title={mapKey ? labels.title : labels.setup}
                  onClick={() =>
                    mapKey ? openPlanner(true) : showToast({ message: labels.setup })
                  }
                >
                  <Icon name="route" />
                  <span>
                    {labels.title}
                    <small>
                      {tripMap
                        ? labels.one +
                          ' · ' +
                          (tripMap.meters / 1000).toFixed(1) +
                          ' km · ' +
                          duration(tripMap.seconds)
                        : mapKey
                          ? labels.hint
                          : labels.activate}
                    </small>
                  </span>
                  <Icon name="chevronRight" />
                </button>
                {planner && (
                  <Suspense fallback={<p role="status">{labels.busy}</p>}>
                    <TripPlanner
                      lang={lang}
                      labels={[pickup, ...viaStops, dropPlace]}
                      saved={tripMap}
                      close={() => openPlanner(false)}
                      onApply={applyMapRoute}
                    />
                  </Suspense>
                )}

                {/* Journey Type: One Way & Two Way */}
                <div className="grid grid-cols-3 gap-2">
                  {(['local', 'one_way', 'two_way'] as JourneyType[]).map((jt) => (
                    <button
                      key={jt}
                      type="button"
                      onClick={() => {
                        setFormDirty(true);
                        if (tripMap && jt !== journeyType && distanceInputMode === 'total') {
                          setEnteredKm((tripMap.meters / 1000).toFixed(1));
                          setDistanceInputMode('one_way');
                        }
                        setJourneyType(jt);
                      }}
                      className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                        journeyType === jt
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                          : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                      }`}
                    >
                      {t.bookingV3.fields.journeyType[jt]}
                    </button>
                  ))}
                </div>

                {/* Vehicles (No pricing shown on Step 3) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                      {t.bookings.selectVehicleTitle}
                    </p>
                    <span className="rounded-full bg-[var(--success-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--success)] tabular-nums">
                      {t.bookingV3.wizard.availableCount.replace(
                        '{count}',
                        String(availability.freeVehicles.length),
                      )}
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {availability.freeVehicles.map((v) => {
                      const selected = vehicleId === v.id;
                      const extraSelected = additionalVehicleIds.includes(v.id);
                      const photoUrl = v.photo_path
                        ? signedVehicleUrls.signedUrls[v.photo_path]
                        : null;
                      return (
                        <div
                          key={v.id}
                          className={`rounded-2xl border p-2.5 transition ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                              : 'border-[var(--border)] bg-[var(--surface-sunken)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectVehicle(v)}
                            className="flex w-full items-center gap-3 text-left"
                          >
                            <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface)]/90 p-1">
                              <VehiclePhoto name={v.name} url={photoUrl} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-extrabold text-[var(--text)]">
                                {v.name}
                              </p>
                              <p className="font-mono text-xs text-[var(--text-muted)]">
                                {v.reg_number} · {v.seats} {t.common.seatsUnit}
                              </p>
                              {v.fuel_type ? (
                                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                                  {t.vehicles.fuelTypes[v.fuel_type]}
                                </p>
                              ) : null}
                            </div>
                            {selected ? (
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
                                <Icon name="check" size={16} strokeWidth={2.5} />
                              </span>
                            ) : (
                              <Icon
                                name="chevronRight"
                                size={16}
                                className="shrink-0 text-[var(--text-muted)]"
                              />
                            )}
                          </button>

                          {profile?.allow_multi_vehicle && !selected ? (
                            <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2 border-t border-[var(--border)] pt-2 text-xs font-semibold text-[var(--text-muted)]">
                              <input
                                type="checkbox"
                                checked={extraSelected}
                                onChange={(e) => {
                                  setFormDirty(true);
                                  setAdditionalVehicleIds((prev) =>
                                    e.target.checked
                                      ? [...prev, v.id]
                                      : prev.filter((idItem) => idItem !== v.id),
                                  );
                                }}
                                className="h-4 w-4 accent-[var(--accent)]"
                              />
                              <span>{t.bookingV3.wizard.addExtraVehicle}</span>
                            </label>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {availability.busyVehicles.length > 0 ? (
                    <div className="space-y-1.5 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
                      <p className="font-bold">
                        {t.bookings.busyVehiclesTitle} ({availability.busyVehicles.length}):
                      </p>
                      {availability.busyVehicles.map((bv) => (
                        <p key={bv.vehicle.id}>
                          • {bv.vehicle.name} ({bv.vehicle.reg_number}) —{' '}
                          {bv.conflicts[0]
                            ? `${formatTripDateSpan(bv.conflicts[0].start_at, bv.conflicts[0].end_at)} · `
                            : ''}
                          {bv.conflicts[0]?.pickup} ({bv.conflicts[0]?.customer_name ?? 'Booked'})
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Route & Via Stops */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <label
                      htmlFor="r-vstart"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookingV3.fields.vehicleStartLocation}
                    </label>
                    <IconInputRow icon="car">
                      <input
                        id="r-vstart"
                        type="text"
                        value={vehicleStartLocation}
                        onChange={(e) => {
                          setFormDirty(true);
                          setVehicleStartLocation(e.target.value);
                        }}
                        className={INNER_INPUT_CLASS}
                      />
                    </IconInputRow>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="r-pickup"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookings.pickupLabel} *
                    </label>
                    <IconInputRow icon="mapPin">
                      <input
                        id="r-pickup"
                        type="text"
                        value={pickup}
                        onChange={(e) => {
                          setFormDirty(true);
                          detach();
                          setPickup(e.target.value);
                        }}
                        placeholder={t.bookings.pickupPlaceholder}
                        className={INNER_INPUT_CLASS}
                      />
                    </IconInputRow>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="r-drop"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookings.dropLabel}
                    </label>
                    <IconInputRow icon="route">
                      <input
                        id="r-drop"
                        type="text"
                        value={dropPlace}
                        onChange={(e) => {
                          setFormDirty(true);
                          detach();
                          setDropPlace(e.target.value);
                        }}
                        placeholder={t.bookings.dropPlaceholder}
                        className={INNER_INPUT_CLASS}
                      />
                    </IconInputRow>
                  </div>
                </div>

                {/* Dynamic Intermediate Stops */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--text-muted)]">
                    {t.bookingV3.fields.viaStops}
                  </label>
                  <div className="journey-via flex gap-2">
                    <div className="min-w-0 flex-1">
                      <IconInputRow icon="mapPin">
                        <input
                          type="text"
                          value={newStopText}
                          onChange={(e) => setNewStopText(e.target.value)}
                          placeholder={t.bookingV3.fields.stopPlaceholder}
                          className={INNER_INPUT_CLASS}
                        />
                      </IconInputRow>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newStopText.trim()) return;
                        setFormDirty(true);
                        detach();
                        setViaStops((prev) => [...prev, newStopText.trim()]);
                        setNewStopText('');
                      }}
                      className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] shadow-xs transition active:scale-[0.98]"
                    >
                      <Icon name="plus" size={16} />
                      <span>{t.bookingV3.fields.addStop}</span>
                    </button>
                  </div>
                  {viaStops.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {viaStops.map((stop, idx) => (
                        <span
                          key={`${stop}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-1 text-xs font-semibold text-[var(--text)]"
                        >
                          <span>{stop}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setFormDirty(true);
                              detach();
                              setViaStops((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            aria-label="Remove stop"
                            className="text-[var(--danger)]"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                {staleRoute && (
                  <p role="alert" className="text-sm text-[var(--danger)]">
                    {labels.stale}
                  </p>
                )}
                {tripMap && (
                  <small>
                    {distanceInputMode === 'one_way' &&
                    Number(enteredKm) === Number((tripMap.meters / 1000).toFixed(1))
                      ? labels.mapEstimate
                      : labels.manual}{' '}
                    · {labels.one} {(tripMap.meters / 1000).toFixed(1)} km
                  </small>
                )}
                {/* Distance Entry without Double-Counting */}
                <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/75 p-3.5">
                  {journeyType === 'two_way' ? (
                    <div className="grid grid-cols-2 gap-2">
                      {(['one_way', 'total'] as DistanceInputMode[]).map((modeKey) => (
                        <button
                          key={modeKey}
                          type="button"
                          onClick={() => {
                            setFormDirty(true);
                            if (tripMap && modeKey !== distanceInputMode)
                              setEnteredKm(
                                modeKey === 'total'
                                  ? String(distanceCalc.routeKm)
                                  : (tripMap.meters / 1000).toFixed(1),
                              );
                            setDistanceInputMode(modeKey);
                          }}
                          className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                            distanceInputMode === modeKey
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          {modeKey === 'one_way'
                            ? t.bookingV3.fields.distanceModeOneWay
                            : t.bookingV3.fields.distanceModeTotal}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="d-entered"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookingV3.fields.enteredDistanceKm}
                      </label>
                      <input
                        id="d-entered"
                        type="number"
                        min={0}
                        step="0.1"
                        value={enteredKm}
                        onFocus={selectOnZeroFocus}
                        onChange={(e) => {
                          setFormDirty(true);
                          stale(!e.target.value && staleRoute);
                          setEnteredKm(e.target.value);
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="d-repo"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookingV3.fields.repositioningKm}
                      </label>
                      <input
                        id="d-repo"
                        type="number"
                        min={0}
                        step="0.1"
                        value={repositioningKm}
                        onFocus={selectOnZeroFocus}
                        onChange={(e) => {
                          setFormDirty(true);
                          setRepositioningKm(e.target.value);
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.wizard.repositioningHint}
                      </p>
                    </div>
                  </div>

                  <p className="flex items-center gap-1.5 border-t border-[var(--border)]/60 pt-2.5 text-xs font-bold text-[var(--text)] tabular-nums">
                    <Icon name="alert" size={16} className="shrink-0 text-[var(--accent)]" />
                    <span>
                      {t.bookingV3.fields.chargeableDistanceKm}:{' '}
                      <span className="text-[var(--accent)]">
                        {distanceCalc.totalChargeableKm} KM
                      </span>
                      {distanceCalc.wasDoubled
                        ? ` (${enteredKm || 0} × 2${numOrZero(repositioningKm) > 0 ? ` + ${repositioningKm}` : ''})`
                        : ''}
                    </span>
                  </p>
                </div>
              </section>
            ) : null}

            {/* STEP 4: FARE CALCULATION ENGINE */}
            {step === 4 ? (
              <section className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="rupee" size={18} className="shrink-0 text-[var(--accent)]" />
                    <h2 className="font-heading text-base font-bold text-[var(--text)]">
                      4. {t.bookingV3.steps.pricing}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-lg bg-[var(--surface-sunken)] px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)] transition hover:text-[var(--text)]"
                  >
                    {selectedVehicle?.name ?? t.bookingV3.wizard.reviewVehicle} ·{' '}
                    {distanceCalc.totalChargeableKm} KM
                  </button>
                </div>

                {/* 3 Distinct Selectable Pricing Cards (Side-by-Side Row) */}
                <div className="grid grid-cols-3 gap-2">
                  {FARE_TYPES.map((ft) => {
                    const active = fareType === ft;
                    const hint =
                      ft === 'base_km'
                        ? t.bookingV3.wizard.modelHintBaseKm
                        : ft === 'per_km'
                          ? t.bookingV3.wizard.modelHintPerKm
                          : t.bookingV3.wizard.modelHintFixed;
                    return (
                      <button
                        key={ft}
                        type="button"
                        onClick={() => {
                          setFormDirty(true);
                          setFareType(ft);
                          setRatesCustomized(true);
                        }}
                        className={`flex min-h-[68px] flex-col justify-center rounded-2xl border px-2 py-2.5 text-center transition sm:p-3 sm:text-left ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-sm)]'
                            : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                        }`}
                      >
                        <p className="text-xs leading-tight font-extrabold break-words">
                          {t.bookings.fareTypes[ft]}
                        </p>
                        <p className="mt-1 text-[10px] leading-tight break-words opacity-85 sm:text-[11px]">
                          {hint}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Conditional Model Fields Only */}
                {fareType === 'base_km' ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="f-base"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookings.basePriceLabel}
                      </label>
                      <IconInputRow icon="rupee">
                        <input
                          id="f-base"
                          type="number"
                          min={0}
                          value={basePrice}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setRatesCustomized(true);
                            setBasePrice(e.target.value);
                          }}
                          className={`${INNER_INPUT_CLASS} tabular-nums`}
                        />
                      </IconInputRow>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="f-rate"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookings.rateLabel}
                      </label>
                      <IconInputRow icon="rupee">
                        <input
                          id="f-rate"
                          type="number"
                          min={0}
                          step="0.5"
                          value={rate}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setRatesCustomized(true);
                            setRate(e.target.value);
                          }}
                          className={`${INNER_INPUT_CLASS} tabular-nums`}
                        />
                      </IconInputRow>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="f-free"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookings.freeKmLabel}
                      </label>
                      <IconInputRow icon="route">
                        <input
                          id="f-free"
                          type="number"
                          min={0}
                          value={freeKm}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setFreeKm(e.target.value);
                          }}
                          className={`${INNER_INPUT_CLASS} tabular-nums`}
                        />
                      </IconInputRow>
                    </div>
                  </div>
                ) : fareType === 'per_km' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="f-rate-km"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookings.rateLabel}
                      </label>
                      <IconInputRow icon="rupee">
                        <input
                          id="f-rate-km"
                          type="number"
                          min={0}
                          step="0.5"
                          value={rate}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setRatesCustomized(true);
                            setRate(e.target.value);
                          }}
                          className={`${INNER_INPUT_CLASS} tabular-nums`}
                        />
                      </IconInputRow>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="f-min-km"
                        className="block text-xs font-semibold text-[var(--text-muted)]"
                      >
                        {t.bookings.minKmLabel}
                      </label>
                      <IconInputRow icon="route">
                        <input
                          id="f-min-km"
                          type="number"
                          min={0}
                          value={minKm}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setMinKm(e.target.value);
                          }}
                          className={`${INNER_INPUT_CLASS} tabular-nums`}
                        />
                      </IconInputRow>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label
                      htmlFor="f-fixed"
                      className="block text-xs font-semibold text-[var(--text-muted)]"
                    >
                      {t.bookings.fixedPriceLabel}
                    </label>
                    <IconInputRow icon="rupee">
                      <input
                        id="f-fixed"
                        type="number"
                        min={0}
                        step="50"
                        value={fixedPrice}
                        onFocus={selectOnZeroFocus}
                        onChange={(e) => {
                          setFormDirty(true);
                          setRatesCustomized(true);
                          setFixedPrice(e.target.value);
                        }}
                        className={`${INNER_INPUT_CLASS} tabular-nums`}
                      />
                    </IconInputRow>
                  </div>
                )}

                {/* Collapsible Dropdowns: Extra Charges, Discount & GST (Hidden until clicked) */}
                <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
                  {/* Extra Charges Dropdown */}
                  <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/60">
                    <button
                      type="button"
                      aria-expanded={extrasOpen}
                      onClick={() => setExtrasOpen((open) => !open)}
                      className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text)]"
                    >
                      <span className="flex items-center gap-2">
                        <span>{t.bookingV3.wizard.extraChargesToggle}</span>
                        {liveFinance.additionalCharges > 0 ? (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--text)] tabular-nums">
                            +{formatINR(liveFinance.additionalCharges)}
                          </span>
                        ) : null}
                      </span>
                      <Icon
                        name="chevronDown"
                        size={16}
                        className={`text-[var(--text-muted)] transition-transform duration-150 ${
                          extrasOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {extrasOpen ? (
                      <div className="space-y-3 border-t border-[var(--border)] bg-[var(--surface)] p-3.5">
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-toll"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.tollLabel}
                            </label>
                            <input
                              id="ex-toll"
                              type="number"
                              min={0}
                              value={toll}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setToll(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-driver"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.driverChargeLabel}
                            </label>
                            <input
                              id="ex-driver"
                              type="number"
                              min={0}
                              value={driverCharge}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setDriverCharge(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-park"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.parkingLabel}
                            </label>
                            <input
                              id="ex-park"
                              type="number"
                              min={0}
                              value={parking}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setParking(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-night"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.nightHaltLabel}
                            </label>
                            <input
                              id="ex-night"
                              type="number"
                              min={0}
                              value={nightHalt}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setNightHalt(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-wait"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookingV3.fields.waitingCharges}
                            </label>
                            <input
                              id="ex-wait"
                              type="number"
                              min={0}
                              value={waitingCharges}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setWaitingCharges(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-extrakm"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookingV3.fields.extraKmCharges}
                            </label>
                            <input
                              id="ex-extrakm"
                              type="number"
                              min={0}
                              value={extraKmCharges}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setExtraKmCharges(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-other-name"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.otherChargeNameLabel}
                            </label>
                            <input
                              id="ex-other-name"
                              type="text"
                              value={otherChargeName}
                              onChange={(e) => {
                                setFormDirty(true);
                                setOtherChargeName(e.target.value);
                              }}
                              placeholder={t.bookings.otherChargeNamePlaceholder}
                              className={inputClass}
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="ex-other-amt"
                              className="block text-xs text-[var(--text-muted)]"
                            >
                              {t.bookings.otherChargeAmountLabel}
                            </label>
                            <input
                              id="ex-other-amt"
                              type="number"
                              min={0}
                              value={otherCharge}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setOtherCharge(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Discount Dropdown */}
                  <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/60">
                    <button
                      type="button"
                      aria-expanded={discountOpen}
                      onClick={() => setDiscountOpen((open) => !open)}
                      className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text)]"
                    >
                      <span className="flex items-center gap-2">
                        <span>{t.bookingV3.wizard.discountToggle}</span>
                        {liveFinance.discount > 0 ? (
                          <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--success)] tabular-nums">
                            −{formatINR(liveFinance.discount)}
                          </span>
                        ) : null}
                      </span>
                      <Icon
                        name="chevronDown"
                        size={16}
                        className={`text-[var(--text-muted)] transition-transform duration-150 ${
                          discountOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {discountOpen ? (
                      <div className="space-y-2.5 border-t border-[var(--border)] bg-[var(--surface)] p-3.5">
                        <div className="flex gap-2">
                          {(['fixed', 'percentage'] as DiscountType[]).map((dt) => (
                            <button
                              key={dt}
                              type="button"
                              onClick={() => {
                                setFormDirty(true);
                                setDiscountType(dt);
                              }}
                              className={`min-h-[44px] flex-1 rounded-xl border px-2 text-xs font-bold transition ${
                                discountType === dt
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-xs'
                                  : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                              }`}
                            >
                              {dt === 'fixed'
                                ? t.bookingV3.fields.discountTypeFixed
                                : t.bookingV3.fields.discountTypePercent}
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={discountType === 'percentage' ? 100 : undefined}
                          value={discountValue}
                          onFocus={selectOnZeroFocus}
                          onChange={(e) => {
                            setFormDirty(true);
                            setDiscountValue(e.target.value);
                          }}
                          className={inputClass}
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* GST Dropdown */}
                  <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/60">
                    <button
                      type="button"
                      aria-expanded={gstOpen}
                      onClick={() => setGstOpen((open) => !open)}
                      className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text)]"
                    >
                      <span className="flex items-center gap-2">
                        <span>{t.bookingV3.wizard.gstToggle}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            gstEnabled
                              ? 'bg-[var(--accent-soft)] text-[var(--text)]'
                              : 'bg-[var(--surface)] text-[var(--text-muted)]'
                          }`}
                        >
                          {gstEnabled
                            ? `${numOrZero(gstRate)}% · ${gstType === 'igst' ? 'IGST' : 'CGST+SGST'}`
                            : t.bookingV3.wizard.gstOffTag}
                        </span>
                      </span>
                      <Icon
                        name="chevronDown"
                        size={16}
                        className={`text-[var(--text-muted)] transition-transform duration-150 ${
                          gstOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {gstOpen ? (
                      <div className="space-y-3 border-t border-[var(--border)] bg-[var(--surface)] p-3.5">
                        <label className="flex min-h-[44px] cursor-pointer items-center justify-between text-xs font-bold text-[var(--text)]">
                          <span>{t.bookings.gstToggleLabel}</span>
                          <input
                            type="checkbox"
                            checked={gstEnabled}
                            onChange={(e) => {
                              setFormDirty(true);
                              const on = e.target.checked;
                              setGstEnabled(on);
                              if (on && numOrZero(gstRate) === 0) {
                                setGstRate(String(profile?.gst_rate || 5));
                              }
                            }}
                            className="h-5 w-5 accent-[var(--accent)]"
                          />
                        </label>
                        {gstEnabled ? (
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={gstType}
                              onChange={(e) => {
                                setFormDirty(true);
                                setGstType(e.target.value as GstType);
                              }}
                              className={inputClass}
                            >
                              <option value="cgst_sgst">{t.bookings.gstTypes.cgst_sgst}</option>
                              <option value="igst">{t.bookings.gstTypes.igst}</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={gstRate}
                              onFocus={selectOnZeroFocus}
                              onChange={(e) => {
                                setFormDirty(true);
                                setGstRate(e.target.value);
                              }}
                              className={inputClass}
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Inline Bifurcated Fare Breakdown Card on Pricing Step */}
                <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/75 p-4">
                  <div className="flex items-center gap-2">
                    <Icon name="bills" size={16} className="shrink-0 text-[var(--accent)]" />
                    <h3 className="text-xs font-bold text-[var(--text)]">
                      {t.bookingV3.wizard.bifurcatedSummaryTitle}
                    </h3>
                  </div>
                  {renderBifurcatedBreakdown(false)}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="b-note"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    <Icon name="edit" size={16} />
                    <span>{t.bookings.noteLabel}</span>
                  </label>
                  <textarea
                    id="b-note"
                    rows={2}
                    value={note}
                    onChange={(e) => {
                      setFormDirty(true);
                      setNote(e.target.value);
                    }}
                    placeholder={t.bookings.notePlaceholder}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)]/75 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </section>
            ) : null}

            {/* STEP 5: ADVANCE & BOOKING FEE MANAGEMENT */}
            {step === 5 ? (
              <section className={cardClass}>
                <div className="flex items-center gap-2">
                  <Icon name="wallet" size={18} className="shrink-0 text-[var(--accent)]" />
                  <h2 className="font-heading text-base font-bold text-[var(--text)]">
                    5. {t.bookingV3.advanceOptions.title}
                  </h2>
                </div>

                {isEdit ? (
                  <div className="space-y-3">
                    <p className="rounded-xl border border-[var(--info)]/35 bg-[var(--info-soft)] p-3 text-xs text-[var(--info)]">
                      {t.bookingV3.wizard.editPaymentsNote}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[var(--text-muted)]">
                          {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bookingFeePayable}
                          onChange={(e) => {
                            setFormDirty(true);
                            setBookingFeePayable(e.target.value);
                          }}
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[var(--text-muted)]">
                          {t.bookingV3.fields.paymentDueDate}
                        </label>
                        <input
                          type="date"
                          value={paymentDueDate}
                          onChange={(e) => {
                            setFormDirty(true);
                            setPaymentDueDate(e.target.value);
                          }}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      {(
                        [
                          {
                            id: 'none',
                            title: t.bookingV3.advanceOptions.noneTitle,
                            desc: t.bookingV3.advanceOptions.noneDesc,
                          },
                          {
                            id: 'adjustable',
                            title: t.bookingV3.advanceOptions.adjustableTitle,
                            desc: t.bookingV3.advanceOptions.adjustableDesc,
                          },
                          {
                            id: 'booking_fee',
                            title: t.bookingV3.advanceOptions.bookingFeeTitle,
                            desc: t.bookingV3.advanceOptions.bookingFeeDesc,
                          },
                          {
                            id: 'both',
                            title: t.bookingV3.advanceOptions.bothToggleLabel,
                            desc: t.bookingV3.advanceOptions.bookingFeeNotice,
                          },
                        ] as const
                      ).map((opt) => {
                        const active = advanceOption === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setFormDirty(true);
                              setAdvanceOption(opt.id);
                            }}
                            className={`flex min-h-[58px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-sm)]'
                                : 'border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                active
                                  ? 'border-[var(--on-accent)] bg-transparent'
                                  : 'border-[var(--border-strong)] bg-transparent'
                              }`}
                            >
                              {active ? (
                                <span className="h-2.5 w-2.5 rounded-full bg-[var(--on-accent)]" />
                              ) : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-extrabold leading-tight">
                                {opt.title}
                              </span>
                              <span className="mt-1 block text-xs leading-snug opacity-85">
                                {opt.desc}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {advanceOption === 'booking_fee' || advanceOption === 'both' ? (
                      <div className="space-y-3 rounded-2xl border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3.5">
                        <p className="text-xs font-bold text-[var(--warning)]">
                          {t.bookingV3.advanceOptions.bookingFeeNotice}
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="adv-bf-payable"
                              className="block text-xs font-semibold text-[var(--text)]"
                            >
                              {t.bookingV3.advanceOptions.bookingFeeAmountLabel}
                            </label>
                            <IconInputRow icon="rupee">
                              <input
                                id="adv-bf-payable"
                                type="number"
                                min={0}
                                value={bookingFeePayable}
                                onChange={(e) => {
                                  setFormDirty(true);
                                  const val = e.target.value;
                                  setBookingFeePayable(val);
                                  if (advanceOption === 'booking_fee') {
                                    setBookingFeePaidNow(val);
                                  }
                                }}
                                className={`${INNER_INPUT_CLASS} tabular-nums`}
                              />
                            </IconInputRow>
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="adv-bf-paid"
                              className="block text-xs font-semibold text-[var(--text)]"
                            >
                              {t.bookingV3.advanceOptions.bookingFeeReceivedLabel}
                            </label>
                            <IconInputRow icon="rupee">
                              <input
                                id="adv-bf-paid"
                                type="number"
                                min={0}
                                value={bookingFeePaidNow}
                                onChange={(e) => {
                                  setFormDirty(true);
                                  setBookingFeePaidNow(e.target.value);
                                }}
                                className={`${INNER_INPUT_CLASS} tabular-nums`}
                              />
                            </IconInputRow>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {advanceOption === 'adjustable' || advanceOption === 'both' ? (
                      <div className="space-y-1">
                        <label
                          htmlFor="adv-adj-paid"
                          className="block text-xs font-semibold text-[var(--text-muted)]"
                        >
                          {t.bookingV3.advanceOptions.adjustableAdvanceAmountLabel}
                        </label>
                        <IconInputRow icon="rupee">
                          <input
                            id="adv-adj-paid"
                            type="number"
                            min={0}
                            value={adjustableAdvancePaidNow}
                            onChange={(e) => {
                              setFormDirty(true);
                              setAdjustableAdvancePaidNow(e.target.value);
                            }}
                            className={`${INNER_INPUT_CLASS} tabular-nums`}
                          />
                        </IconInputRow>
                      </div>
                    ) : null}

                    {advanceOption !== 'none' ? (
                      <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-[var(--text-muted)]">
                            {t.bookings.paymentModeLabel}
                          </label>
                          <select
                            value={advanceMode}
                            onChange={(e) => {
                              setFormDirty(true);
                              setAdvanceMode(e.target.value as PaymentMode);
                            }}
                            className={inputClass}
                          >
                            {PAYMENT_MODES.map((m) => (
                              <option key={m} value={m}>
                                {t.bookings.paymentModes[m]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-[var(--text-muted)]">
                            {t.bookings.advanceDateLabel}
                          </label>
                          <input
                            type="date"
                            value={advanceDate}
                            onChange={(e) => {
                              setFormDirty(true);
                              setAdvanceDate(e.target.value);
                            }}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-[var(--text-muted)]">
                            {t.bookings.paymentRefLabel}
                          </label>
                          <input
                            type="text"
                            value={advanceReference}
                            onChange={(e) => {
                              setFormDirty(true);
                              setAdvanceReference(e.target.value);
                            }}
                            placeholder={t.bookings.paymentRefPlaceholder}
                            className={inputClass}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="block text-xs font-semibold text-[var(--text-muted)]">
                            {t.bookings.paymentNoteLabel}
                          </label>
                          <input
                            type="text"
                            value={advanceNote}
                            onChange={(e) => {
                              setFormDirty(true);
                              setAdvanceNote(e.target.value);
                            }}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="space-y-1 border-t border-[var(--border)] pt-3">
                      <label className="block text-xs font-semibold text-[var(--text-muted)]">
                        {t.bookingV3.fields.paymentDueDate}
                      </label>
                      <input
                        type="date"
                        value={paymentDueDate}
                        onChange={(e) => {
                          setFormDirty(true);
                          setPaymentDueDate(e.target.value);
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </>
                )}
              </section>
            ) : null}

            {/* STEP 6: REVIEW & CONFIRM */}
            {step === 6 ? (
              <section className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="checkCircle" size={18} className="shrink-0 text-[var(--accent)]" />
                    <h2 className="font-heading text-base font-bold text-[var(--text)]">
                      6. {t.bookingV3.steps.reviewConfirm}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent)] transition hover:border-[var(--accent)]"
                  >
                    {t.bookingV3.actions.editDetails}
                  </button>
                </div>

                <dl className="divide-y divide-[var(--border)]/60 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/80 px-4 py-1 text-xs">
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon name="user" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.wizard.reviewCustomer}
                      </dt>
                      <dd className="font-bold text-[var(--text)]">
                        {customerMode === 'existing'
                          ? (selectedCustomer?.name ?? '—')
                          : newCustomerName || '—'}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon
                      name="calendar"
                      size={16}
                      className="mt-0.5 shrink-0 text-[var(--accent)]"
                    />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.fields.bookingDate}
                      </dt>
                      <dd className="font-semibold text-[var(--text)] tabular-nums">
                        {formatDateDDMMYYYY(bookingDate)}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon
                      name="calendarCheck"
                      size={16}
                      className="mt-0.5 shrink-0 text-[var(--accent)]"
                    />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.sections.journeySchedule}
                      </dt>
                      <dd className="font-semibold text-[var(--text)]">
                        {formatTripScheduleSpan(
                          scheduleRange.startIso,
                          scheduleRange.endIso,
                          returnTimeKnown,
                        )}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon name="car" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.wizard.reviewVehicle}
                      </dt>
                      <dd className="font-bold text-[var(--text)]">
                        {selectedVehicle
                          ? `${selectedVehicle.name} (${selectedVehicle.reg_number})`
                          : '—'}
                        {additionalVehicleIds.length > 0 ? ` + ${additionalVehicleIds.length}` : ''}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon name="route" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.wizard.reviewRoute}
                      </dt>
                      <dd className="font-semibold text-[var(--text)]">
                        {[pickup, ...viaStops, dropPlace].filter(Boolean).join(' → ')} (
                        {distanceCalc.totalChargeableKm} KM)
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Icon name="rupee" size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] text-[var(--text-muted)]">
                        {t.bookingV3.wizard.reviewModel}
                      </dt>
                      <dd className="font-semibold text-[var(--text)]">
                        {t.bookings.fareTypes[fareType]}
                      </dd>
                    </div>
                  </div>
                  {advanceOption !== 'none' ? (
                    <div className="flex items-start gap-2.5 py-2.5">
                      <Icon
                        name="wallet"
                        size={16}
                        className="mt-0.5 shrink-0 text-[var(--accent)]"
                      />
                      <div className="min-w-0 flex-1">
                        <dt className="text-[11px] text-[var(--text-muted)]">
                          {t.bookingV3.wizard.reviewPaymentMode}
                        </dt>
                        <dd className="font-semibold text-[var(--text)]">
                          {t.bookings.paymentModes[advanceMode]}
                        </dd>
                      </div>
                    </div>
                  ) : null}
                </dl>

                <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/75 p-4 lg:hidden">
                  <div className="flex items-center gap-2">
                    <Icon name="bills" size={16} className="shrink-0 text-[var(--accent)]" />
                    <h3 className="text-xs font-bold text-[var(--text)]">
                      {t.bookingV3.wizard.bifurcatedSummaryTitle}
                    </h3>
                  </div>
                  {renderBifurcatedBreakdown(true)}
                </div>

                <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--info)]/35 bg-[var(--info-soft)] p-3.5 text-xs text-[var(--info)]">
                  <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                  <span>{t.bookingV3.wizard.confirmNote}</span>
                </div>
              </section>
            ) : null}
          </div>

          {/* Desktop Sticky Financial Summary Panel (Steps 4–6 only) */}
          {step >= 4 ? (
            <aside className="hidden space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] lg:sticky lg:top-3 lg:col-span-4 lg:block">
              <div className="flex items-center gap-2">
                <Icon name="bills" size={16} className="shrink-0 text-[var(--accent)]" />
                <h3 className="font-heading text-sm font-bold text-[var(--text)]">
                  {t.bookingV3.wizard.bifurcatedSummaryTitle}
                </h3>
              </div>
              {renderBifurcatedBreakdown(step >= 5)}
            </aside>
          ) : null}
        </div>

        {/* Mobile Expandable Summary Strip (Steps 5–6 only; Step 4 displays full breakdown inline) */}
        {step >= 5 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-sm)] lg:hidden">
            <button
              type="button"
              onClick={() => setMobileSummaryOpen((o) => !o)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2.5 text-left text-xs tabular-nums"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Icon name="wallet" size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-[var(--text)]">
                    <span className="font-semibold text-[var(--text-muted)]">
                      {t.bookingV3.wizard.grandTotalPayable}:{' '}
                    </span>
                    <span className="font-extrabold">
                      {formatINR(liveFinance.grandTotalPayable)}
                    </span>
                  </p>
                  <p className="font-extrabold text-[var(--accent)]">
                    {t.bookings.balanceLabel}: {formatINR(liveFinance.totalOutstanding)}
                  </p>
                </div>
              </div>
              <Icon
                name="chevronDown"
                size={18}
                className={`shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                  mobileSummaryOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {mobileSummaryOpen ? (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                {renderBifurcatedBreakdown(true)}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Customer Picker BottomSheet */}
      <BottomSheet
        open={customerPickerOpen}
        title={t.bookings.chooseCustomerPlaceholder}
        onClose={() => setCustomerPickerOpen(false)}
        size="md"
      >
        <div className="space-y-3">
          <input
            type="search"
            value={customerLookup}
            onChange={(e) => setCustomerLookup(e.target.value)}
            placeholder={t.customers.searchPlaceholder}
            className={inputClass}
          />
          <div className="space-y-2">
            {filteredCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setFormDirty(true);
                  setCustomerMode('existing');
                  setCustomerId(c.id);
                  setCustomerPickerOpen(false);
                }}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2 text-left"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--text)]">{c.name}</p>
                  <p className="font-mono text-xs text-[var(--text-muted)]">{c.phone ?? '—'}</p>
                </div>
                {c.id === customerId ? (
                  <Icon name="checkCircle" size={18} className="text-[var(--success)]" />
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Saved Route Picker BottomSheet */}
      <BottomSheet
        open={routePickerOpen}
        title={t.bookings.applyRouteLabel}
        onClose={() => setRoutePickerOpen(false)}
        size="md"
      >
        <div className="space-y-3">
          <input
            type="search"
            value={routeLookup}
            onChange={(e) => setRouteLookup(e.target.value)}
            placeholder={t.bookings.chooseRoutePlaceholder}
            className={inputClass}
          />
          <div className="space-y-2">
            {filteredRoutes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => applyRoute(r)}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2 text-left text-xs"
              >
                <span className="font-bold text-[var(--text)]">
                  {r.from_place} → {r.to_place}
                </span>
                <span className="font-semibold text-[var(--accent)] tabular-nums">
                  {r.round_trip_price ? formatINR(Number(r.round_trip_price)) : '—'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Unsaved Changes Confirm Sheet */}
      <BottomSheet
        open={leaveConfirmOpen}
        title={t.bookingV3.actions.recoverDraftTitle}
        onClose={() => setLeaveConfirmOpen(false)}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-muted)]">{t.bookingV3.actions.recoverDraftBody}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setLeaveConfirmOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text)]"
            >
              {t.bookingV3.actions.editDetails}
            </button>
            <button
              type="button"
              onClick={() => {
                setLeaveConfirmOpen(false);
                navigate(backTarget);
              }}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--danger)] px-3 text-sm font-bold text-[var(--on-danger)]"
            >
              {t.bookingV3.actions.discardDraft}
            </button>
          </div>
        </div>
      </BottomSheet>

      <BookingConfirmationModal
        data={confirmedModalData}
        onClose={() => {
          const targetId = confirmedModalData?.booking.id;
          const queued = confirmedModalData?.isOfflineQueued;
          setConfirmedModalData(null);
          if (!queued && targetId) {
            navigate(`/bookings/${targetId}`);
          } else {
            navigate('/bookings');
          }
        }}
      />
    </Page>
  );
}
