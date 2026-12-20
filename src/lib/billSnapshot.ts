import { buildFareInputFromBooking } from './customerBalance';
import { calculateFare, splitGst, toPaise, fromPaise, type GstType } from './fare';
import type {
  BillSnapshot,
  BookingWithRelations,
  Customer,
  FuelType,
  InvoiceKind,
  Profile,
  TripType,
  Vehicle,
} from '../types/database';

export function buildBillSnapshot(params: {
  booking: BookingWithRelations;
  profile: Profile | null;
  vehicle?: Vehicle | BookingWithRelations['vehicle'] | null;
  customer?: Customer | BookingWithRelations['customer'] | null;
  gstTypeOverride?: GstType;
  invoiceKind?: InvoiceKind;
}): { snapshot: BillSnapshot; total: number } {
  const { booking, profile } = params;
  const v = params.vehicle ?? booking.vehicle;
  const c = params.customer ?? booking.customer;
  const invoiceKind: InvoiceKind = params.invoiceKind ?? 'final';

  const gstEnabled = Boolean(booking.gst_enabled);
  const gstRate = gstEnabled ? Number(booking.gst_rate ?? 0) : 0;
  const gstType: GstType =
    params.gstTypeOverride ?? booking.gst_type ?? 'cgst_sgst';

  const fareInput = buildFareInputFromBooking(booking);
  const fareResult = calculateFare(fareInput);
  const bookingFee = Math.max(0, Number(booking.booking_fee ?? 0));

  const businessName =
    profile?.business_name?.trim() || profile?.full_name?.trim() || 'SafarBook';
  const fuelType: FuelType = v?.fuel_type ?? 'diesel';
  const tripType: TripType = booking.trip_type ?? 'round_trip';

  const vehiclesList =
    booking.booking_vehicles && booking.booking_vehicles.length > 0
      ? booking.booking_vehicles.map((bv) => ({
          name: bv.vehicle?.name ?? bv.vehicle_snapshot?.name ?? 'Vehicle',
          reg_number: bv.vehicle?.reg_number ?? bv.vehicle_snapshot?.reg_number ?? '—',
          fuel_type: bv.vehicle?.fuel_type ?? bv.vehicle_snapshot?.fuel_type ?? 'diesel',
        }))
      : [
          {
            name: v?.name ?? 'Vehicle',
            reg_number: v?.reg_number ?? '—',
            fuel_type: fuelType,
          },
        ];

  let amounts: BillSnapshot['amounts'];
  if (invoiceKind === 'booking_fee') {
    const feePaise = toPaise(bookingFee);
    const feeGstPaise = gstEnabled ? Math.round((feePaise * gstRate) / 100) : 0;
    const feeGstParts = splitGst(fromPaise(feeGstPaise), gstType);
    amounts = {
      fare: 0,
      extras: 0,
      discount: 0,
      subtotal: fromPaise(feePaise),
      gst: fromPaise(feeGstPaise),
      cgst: feeGstParts.cgst,
      sgst: feeGstParts.sgst,
      igst: feeGstParts.igst,
      booking_fee: bookingFee,
      total: fromPaise(feePaise + feeGstPaise),
    };
  } else {
    const gstParts = splitGst(fareResult.gst, gstType);
    const grandTotal = fromPaise(toPaise(fareResult.total) + toPaise(bookingFee));
    amounts = {
      fare: fareResult.fare,
      extras: fareResult.extras,
      discount: fareResult.discount,
      subtotal: fareResult.subtotal,
      gst: fareResult.gst,
      cgst: gstParts.cgst,
      sgst: gstParts.sgst,
      igst: gstParts.igst,
      booking_fee: bookingFee,
      total: grandTotal,
    };
  }

  const snapshot: BillSnapshot = {
    version: 3,
    invoice_kind: invoiceKind,
    owner: {
      business_name: businessName,
      full_name: profile?.full_name ?? null,
      phone: profile?.phone ?? null,
      alt_phone: profile?.alt_phone ?? null,
      email: profile?.email ?? null,
      address: profile?.address ?? null,
      garage_location: profile?.garage_location ?? null,
      upi_id: profile?.upi_id ?? null,
      bank_details: profile?.bank_details ?? null,
      bill_terms: profile?.bill_terms ?? null,
      logo_path: profile?.logo_path ?? null,
      signature_path: profile?.signature_path ?? null,
      gstin: gstEnabled ? profile?.gstin ?? null : null,
      sac_code: gstEnabled ? profile?.sac_code ?? null : null,
    },
    customer: {
      name: c?.name ?? 'Customer',
      phone: c?.phone ?? null,
      alternate_phone: c?.alternate_phone ?? null,
      address: c?.address ?? null,
      gstin: gstEnabled ? c?.gstin ?? null : null,
    },
    vehicle: {
      name: v?.name ?? 'Vehicle',
      reg_number: v?.reg_number ?? '—',
      fuel_type: fuelType,
      photo_path: v?.photo_path ?? null,
    },
    vehicles: vehiclesList,
    trip: {
      booking_id: booking.id,
      booking_number: booking.booking_number ?? null,
      booking_date: booking.booking_date ?? null,
      booking_created_at: booking.created_at ?? null,
      start_at: booking.start_at,
      end_at: booking.end_at,
      actual_start_at: booking.actual_start_at ?? booking.started_at ?? null,
      actual_return_at: booking.actual_return_at ?? booking.completed_at ?? null,
      pickup: booking.pickup,
      drop_place: booking.drop_place ?? null,
      vehicle_start_location: booking.vehicle_start_location ?? null,
      via_stops: booking.via_stops ?? [],
      trip_type: tripType,
      journey_type: booking.journey_type ?? (tripType === 'one_way' ? 'one_way' : 'two_way'),
      status: booking.status,
      fare_type: booking.fare_type,
      rate: Number(booking.rate ?? 0),
      min_km: Number(booking.min_km ?? 0),
      base_price: Number(booking.base_price ?? 0),
      free_km: Number(booking.free_km ?? 0),
      fixed_price: Number(booking.fixed_price ?? 0),
      estimated_km: Number(booking.estimated_km ?? 0),
      chargeable_km:
        booking.chargeable_distance != null
          ? Number(booking.chargeable_distance)
          : fareResult.km,
      repositioning_km: Number(booking.repositioning_km ?? 0),
      start_odo: booking.start_odo != null ? Number(booking.start_odo) : null,
      end_odo: booking.end_odo != null ? Number(booking.end_odo) : null,
      km: fareResult.km,
      driver_charge: Number(booking.driver_charge ?? 0),
      toll: Number(booking.toll ?? 0),
      parking: Number(booking.parking ?? 0),
      night_halt: Number(booking.night_halt ?? 0),
      waiting_charges: Number(booking.waiting_charges ?? 0),
      extra_km: Number(booking.extra_km ?? 0),
      extra_km_charges: Number(booking.extra_km_charges ?? 0),
      other_charge_name: booking.other_charge_name ?? null,
      other_charge: Number(booking.other_charge ?? 0),
      discount: fareResult.discount,
      discount_type: booking.discount_type ?? 'fixed',
      discount_value: Number(booking.discount_value ?? booking.discount ?? 0),
      booking_fee: bookingFee,
      gst_enabled: gstEnabled,
      gst_rate: gstRate,
      gst_type: gstType,
      note: booking.note ?? null,
    },
    amounts,
  };

  return { snapshot, total: amounts.total };
}
