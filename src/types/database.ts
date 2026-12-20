import type { DiscountType, FareType, GstType } from '../lib/fare';

export type FuelType = 'petrol' | 'diesel' | 'cng' | 'petrol_cng' | 'electric';
export type TripType = 'one_way' | 'round_trip';
export type JourneyType = 'local' | 'one_way' | 'two_way';
export type DistanceInputMode = 'one_way' | 'total';

export type IndependentBookingStatus = 'draft' | 'confirmed' | 'cancelled';
export type JourneyStatus = 'not_started' | 'in_progress' | 'completed' | 'cancelled';
export type RefundStatus = 'none' | 'due' | 'partial' | 'refunded';

export type PaymentCategory =
  | 'adjustable_advance'
  | 'booking_fee'
  | 'pre_journey'
  | 'during_journey'
  | 'completion'
  | 'partial_payment'
  | 'balance_settlement'
  | 'refund'
  | 'reversal';

export type PaymentAllocation = 'fare' | 'booking_fee';
export type TransactionStatus = 'completed' | 'reversed' | 'pending_sync' | 'failed';
export type InvoiceKind = 'final' | 'booking_fee';
export type AdjustmentType =
  | 'credit_note'
  | 'debit_note'
  | 'fare_revision'
  | 'cancellation_retention';

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  business_name: string | null;
  garage_location: string | null;
  upi_id: string | null;
  next_bill_no: number;
  email?: string | null;
  alt_phone?: string | null;
  address?: string | null;
  bank_details?: string | null;
  bill_terms?: string | null;
  logo_path?: string | null;
  signature_path?: string | null;
  gst_enabled?: boolean;
  gstin?: string | null;
  gst_rate?: number;
  sac_code?: string | null;
  allow_multi_vehicle?: boolean;
  booking_prefix?: string | null;
  invoice_prefix?: string | null;
  next_booking_seq?: number;
  created_at: string;
}

export interface ProfileInput {
  full_name: string;
  phone: string;
  business_name: string;
  garage_location?: string | null;
  upi_id: string | null;
  email?: string | null;
  alt_phone?: string | null;
  address?: string | null;
  bank_details?: string | null;
  bill_terms?: string | null;
  logo_path?: string | null;
  signature_path?: string | null;
  gst_enabled?: boolean;
  gstin?: string | null;
  gst_rate?: number;
  sac_code?: string | null;
  allow_multi_vehicle?: boolean;
  booking_prefix?: string | null;
  invoice_prefix?: string | null;
}

export interface Vehicle {
  id: string;
  owner_id: string;
  name: string;
  reg_number: string;
  fuel_type?: FuelType;
  photo_path?: string | null;
  seats: number;
  color: string;
  per_km_rate: number;
  base_price: number;
  insurance_expiry: string | null;
  puc_expiry: string | null;
  permit_expiry: string | null;
  active: boolean;
  created_at: string;
}

export interface VehicleInput {
  name: string;
  reg_number: string;
  fuel_type?: FuelType;
  photo_path?: string | null;
  seats: number;
  color: string;
  per_km_rate: number;
  base_price: number;
  insurance_expiry: string | null;
  puc_expiry: string | null;
  permit_expiry: string | null;
}

export interface Customer {
  id: string;
  owner_id: string;
  name: string;
  phone: string | null;
  alternate_phone?: string | null;
  address: string | null;
  notes?: string | null;
  gstin?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CustomerInput {
  name: string;
  phone: string | null;
  alternate_phone?: string | null;
  address: string | null;
  notes?: string | null;
  gstin?: string | null;
}

export interface RouteItem {
  id: string;
  owner_id: string;
  from_place: string;
  to_place: string;
  one_way_price: number | null;
  round_trip_price: number | null;
  created_at: string;
}

export interface RouteInput {
  from_place: string;
  to_place: string;
  one_way_price: number | null;
  round_trip_price: number | null;
}

export type BookingStatus =
  | 'enquiry'
  | 'confirmed'
  | 'ongoing'
  | 'completed'
  | 'cancelled';

export type PaymentMode =
  | 'cash'
  | 'upi'
  | 'bank'
  | 'card'
  | 'cheque'
  | 'other';

export type ExpenseType =
  | 'petrol'
  | 'diesel'
  | 'cng'
  | 'ev_charging'
  | 'toll_tax'
  | 'driver_allowance'
  | 'service'
  | 'driver'
  | 'insurance'
  | 'other';

export interface Expense {
  id: string;
  owner_id: string;
  vehicle_id: string;
  booking_id?: string | null;
  type: ExpenseType;
  amount: number;
  spent_on: string;
  payment_method?: PaymentMode;
  recoverable_from_customer?: boolean;
  recovered_charge_applied?: boolean;
  receipt_path?: string | null;
  note: string | null;
  created_at?: string;
  vehicle?: Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'> | null;
}

export interface PaymentSummary {
  id: string;
  booking_id?: string;
  customer_id?: string | null;
  invoice_id?: string | null;
  receipt_number?: string | null;
  category?: PaymentCategory;
  allocation?: PaymentAllocation;
  amount: number;
  mode: PaymentMode;
  paid_on: string;
  paid_at?: string | null;
  adjusts_bill?: boolean;
  reference?: string | null;
  is_advance?: boolean;
  transaction_status?: TransactionStatus;
  original_transaction_id?: string | null;
  idempotency_key?: string | null;
  recorded_by?: string | null;
  note?: string | null;
  created_at?: string;
}

export interface BookingVehicleRecord {
  id: string;
  owner_id?: string;
  booking_id: string;
  vehicle_id: string;
  vehicle_snapshot?: {
    name?: string;
    reg_number?: string;
    color?: string;
    fuel_type?: FuelType;
    seats?: number;
  } | null;
  assigned_start_at: string;
  assigned_end_at: string;
  pricing_snapshot?: Record<string, unknown> | null;
  status: IndependentBookingStatus;
  vehicle?: (Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'> &
    Partial<Pick<Vehicle, 'fuel_type' | 'photo_path'>>) | null;
}

export interface BookingPricingSnapshot {
  route_map?: import('../lib/tripMap').TripMap;
  fare_type: FareType;
  rate: number;
  min_km: number;
  base_price: number;
  free_km: number;
  fixed_price: number;
  estimated_km: number;
  one_way_distance: number;
  repositioning_km: number;
  distance_input_mode: DistanceInputMode;
  booking_fee: number;
  discount_type: DiscountType;
  discount_value: number;
  gst_enabled: boolean;
  gst_rate: number;
  gst_type: GstType;
  captured_at: string;
}

export interface BookingWithRelations {
  id: string;
  owner_id?: string;
  archived_at?: string | null;
  booking_number?: string | null;
  booking_date?: string | null;
  vehicle_id: string;
  customer_id: string;
  start_at: string;
  end_at: string;
  return_time_known?: boolean;
  pickup: string;
  drop_place: string | null;
  vehicle_start_location?: string | null;
  via_stops?: string[] | null;
  trip_type?: TripType;
  journey_type?: JourneyType;
  distance_input_mode?: DistanceInputMode;
  one_way_distance?: number;
  repositioning_km?: number;
  status: BookingStatus;
  booking_status?: IndependentBookingStatus;
  journey_status?: JourneyStatus;
  fare_type: FareType;
  rate: number;
  min_km: number;
  base_price: number;
  free_km: number;
  fixed_price: number;
  estimated_km: number;
  estimated_fare?: number;
  final_approved_fare?: number | null;
  booking_fee?: number;
  pricing_snapshot?: BookingPricingSnapshot | null;
  start_odo: number | null;
  end_odo: number | null;
  actual_start_at?: string | null;
  actual_return_at?: string | null;
  actual_distance?: number | null;
  chargeable_distance?: number | null;
  journey_start_location?: string | null;
  journey_notes?: string | null;
  driver_charge: number;
  toll: number;
  parking: number;
  night_halt: number;
  waiting_charges?: number;
  extra_km?: number;
  extra_km_charges?: number;
  other_charge_name?: string | null;
  other_charge?: number;
  discount: number;
  discount_type?: DiscountType;
  discount_value?: number;
  gst_enabled?: boolean;
  gst_rate?: number;
  gst_type?: GstType;
  payment_due_date?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  retained_booking_fee?: number;
  retained_advance?: number;
  refund_amount?: number;
  refund_method?: string | null;
  refund_reference?: string | null;
  refund_status?: RefundStatus;
  diesel_included?: boolean;
  note?: string | null;
  bill_no?: number | null;
  created_at?: string;
  updated_at?: string;
  vehicle:
    | (Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'> &
        Partial<Pick<Vehicle, 'fuel_type' | 'photo_path'>>)
    | null;
  booking_vehicles?: BookingVehicleRecord[];
  customer?:
    | (Pick<Customer, 'id' | 'name' | 'phone' | 'address'> &
        Partial<Pick<Customer, 'alternate_phone' | 'notes' | 'gstin'>>)
    | null;
  payments: PaymentSummary[];
  expenses?: Expense[];
}

export type BillStatus =
  | 'draft'
  | 'finalized'
  | 'adjusted'
  | 'replaced'
  | 'cancelled';

export interface BillAuditEntry {
  action: string;
  by?: string;
  at: string;
  reason?: string;
  print_count?: number;
  old_bill_number?: string;
  new_bill_number?: string;
  receipt_number?: string;
  category?: string;
  allocation?: string;
  adjustment_type?: string;
  amount?: number;
  mode?: string;
  reference?: string | null;
  paid_on?: string;
}

export interface InvoiceAdjustmentRecord {
  id: string;
  owner_id: string;
  invoice_id: string | null;
  booking_id: string;
  adjustment_type: AdjustmentType;
  amount: number;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  owner_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  performed_by: string | null;
  created_at: string;
}

export interface BillSnapshot {
  version: number;
  invoice_kind?: InvoiceKind;
  owner: {
    business_name: string;
    full_name: string | null;
    phone: string | null;
    alt_phone: string | null;
    email: string | null;
    address: string | null;
    garage_location: string | null;
    upi_id: string | null;
    bank_details: string | null;
    bill_terms: string | null;
    logo_path: string | null;
    signature_path: string | null;
    gstin: string | null;
    sac_code: string | null;
  };
  customer: {
    name: string;
    phone: string | null;
    alternate_phone?: string | null;
    address: string | null;
    gstin: string | null;
  };
  vehicle: {
    name: string;
    reg_number: string;
    fuel_type: FuelType;
    photo_path: string | null;
  };
  vehicles?: Array<{
    name: string;
    reg_number: string;
    fuel_type?: FuelType;
  }>;
  trip: {
    booking_id: string;
    booking_number?: string | null;
    booking_date?: string | null;
    booking_created_at: string | null;
    start_at: string;
    end_at: string;
    actual_start_at?: string | null;
    actual_return_at?: string | null;
    pickup: string;
    drop_place: string | null;
    vehicle_start_location?: string | null;
    via_stops?: string[];
    trip_type: TripType;
    journey_type?: JourneyType;
    status: BookingStatus;
    fare_type: FareType;
    rate: number;
    min_km: number;
    base_price: number;
    free_km: number;
    fixed_price: number;
    estimated_km: number;
    chargeable_km?: number;
    repositioning_km?: number;
    start_odo: number | null;
    end_odo: number | null;
    km: number;
    driver_charge: number;
    toll: number;
    parking: number;
    night_halt: number;
    waiting_charges?: number;
    extra_km?: number;
    extra_km_charges?: number;
    other_charge_name: string | null;
    other_charge: number;
    discount: number;
    discount_type?: DiscountType;
    discount_value?: number;
    booking_fee?: number;
    gst_enabled: boolean;
    gst_rate: number;
    gst_type: GstType;
    note: string | null;
  };
  amounts: {
    fare: number;
    extras: number;
    discount: number;
    subtotal: number;
    gst: number;
    cgst: number;
    sgst: number;
    igst: number;
    booking_fee?: number;
    total: number;
  };
}

export interface BillRecord {
  id: string;
  owner_id: string;
  booking_id: string;
  bill_number: string;
  financial_year: string;
  seq_no: number;
  status: BillStatus;
  invoice_kind?: InvoiceKind;
  bill_date: string;
  snapshot: BillSnapshot;
  total_amount: number;
  finalized_at: string | null;
  first_printed_at: string | null;
  last_printed_at: string | null;
  print_count: number;
  replaces_bill_id: string | null;
  replaced_by_bill_id: string | null;
  revision_reason: string | null;
  public_token?: string;
  link_revoked?: boolean; link_expires_at?:string;
  audit_log: BillAuditEntry[];
  created_at: string;
  updated_at: string;
}
