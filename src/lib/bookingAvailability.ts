import type { BookingStatus, Vehicle } from '../types/database';

export interface BookingSlot {
  id: string;
  vehicle_id: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  pickup: string;
  drop_place: string | null;
  booking_vehicles?: { vehicle_id: string; status?: string }[];
  customer_name?: string | null;
}

export interface BusyVehicleInfo {
  vehicle: Vehicle;
  conflicts: BookingSlot[];
}

export interface VehicleAvailabilityResult {
  freeVehicles: Vehicle[];
  busyVehicles: BusyVehicleInfo[];
}

export function assignedIds(b: Pick<BookingSlot, 'vehicle_id' | 'booking_vehicles'>) {
  return [
    ...new Set([
      b.vehicle_id,
      ...(b.booking_vehicles ?? [])
        .filter((x) => x.status !== 'cancelled')
        .map((x) => x.vehicle_id),
    ]),
  ];
}
export function isBlockingStatus(status: BookingStatus): boolean {
  return status !== 'cancelled' && status !== 'enquiry';
}

export function rangesOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const aStart = Date.parse(aStartIso);
  const aEnd = Date.parse(aEndIso);
  const bStart = Date.parse(bStartIso);
  const bEnd = Date.parse(bEndIso);

  if (Number.isNaN(aStart) || Number.isNaN(aEnd) || Number.isNaN(bStart) || Number.isNaN(bEnd)) {
    return false;
  }
  if (aEnd <= aStart || bEnd <= bStart) return false;
  return aStart < bEnd && aEnd > bStart;
}

export function partitionVehiclesByAvailability(
  vehicles: Vehicle[],
  bookings: BookingSlot[],
  startAtIso: string | null,
  endAtIso: string | null,
  options?: {
    excludeBookingId?: string;
    currentVehicleId?: string;
  },
): VehicleAvailabilityResult {
  const validRange =
    Boolean(startAtIso && endAtIso) && Date.parse(endAtIso!) > Date.parse(startAtIso!);

  const candidateVehicles = vehicles.filter((v) => v.active || v.id === options?.currentVehicleId);

  if (!validRange || !startAtIso || !endAtIso) {
    return { freeVehicles: candidateVehicles, busyVehicles: [] };
  }

  const freeVehicles: Vehicle[] = [];
  const busyVehicles: BusyVehicleInfo[] = [];

  for (const vehicle of candidateVehicles) {
    const conflicts = bookings.filter(
      (b) =>
        assignedIds(b).includes(vehicle.id) &&
        b.id !== options?.excludeBookingId &&
        isBlockingStatus(b.status) &&
        rangesOverlap(startAtIso, endAtIso, b.start_at, b.end_at),
    );

    if (conflicts.length === 0) {
      freeVehicles.push(vehicle);
    } else {
      busyVehicles.push({ vehicle, conflicts });
    }
  }

  return { freeVehicles, busyVehicles };
}

function addOneDayUtcYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface DateWiseBusyEntry {
  vehicle: Vehicle;
  slot: BookingSlot;
}

export interface DateWiseAvailabilityDay {
  ymd: string;
  freeVehicles: Vehicle[];
  busyEntries: DateWiseBusyEntry[];
}

export interface UpcomingBookedSlot {
  vehicle: Vehicle;
  slot: BookingSlot;
  overlapsSelected: boolean;
}

export interface DateWiseScheduleResult {
  days: DateWiseAvailabilityDay[];
  truncated: boolean;
  upcomingBooked: UpcomingBookedSlot[];
}

export function buildDateWiseAvailability(
  vehicles: Vehicle[],
  bookings: BookingSlot[],
  startYmd: string,
  endYmd: string,
  options?: {
    excludeBookingId?: string;
    currentVehicleId?: string;
    referenceTodayYmd?: string;
    maxDays?: number;
  },
): DateWiseScheduleResult {
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(startYmd);
  if (!validStart) {
    return { days: [], truncated: false, upcomingBooked: [] };
  }
  const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(endYmd) && endYmd >= startYmd ? endYmd : startYmd;

  const candidateVehicles = vehicles.filter((v) => v.active || v.id === options?.currentVehicleId);
  const vehicleById = new Map(candidateVehicles.map((v) => [v.id, v]));

  const activeSlots = bookings
    .flatMap((b) => assignedIds(b).map((vehicle_id) => ({ ...b, vehicle_id })))
    .filter((b) => b.id !== options?.excludeBookingId && isBlockingStatus(b.status));

  const days: DateWiseAvailabilityDay[] = [];
  const maxDays = options?.maxDays ?? 31;
  let cur = startYmd;
  let truncated = false;

  while (cur <= safeEnd) {
    if (days.length >= maxDays) {
      truncated = true;
      break;
    }
    const next = addOneDayUtcYmd(cur);
    const dayStartIso = `${cur}T00:00:00+05:30`;
    const dayEndIso = `${next}T00:00:00+05:30`;

    const freeVehicles: Vehicle[] = [];
    const busyEntries: DateWiseBusyEntry[] = [];

    for (const vehicle of candidateVehicles) {
      const overlaps = activeSlots.filter(
        (slot) =>
          slot.vehicle_id === vehicle.id &&
          rangesOverlap(dayStartIso, dayEndIso, slot.start_at, slot.end_at),
      );
      if (overlaps.length === 0) {
        freeVehicles.push(vehicle);
      } else {
        for (const slot of overlaps) {
          busyEntries.push({ vehicle, slot });
        }
      }
    }

    days.push({ ymd: cur, freeVehicles, busyEntries });
    cur = next;
  }

  const selectedStartIso = `${startYmd}T00:00:00+05:30`;
  const selectedEndIso = `${addOneDayUtcYmd(safeEnd)}T00:00:00+05:30`;
  const minHorizonYmd =
    options?.referenceTodayYmd && options.referenceTodayYmd < startYmd
      ? options.referenceTodayYmd
      : startYmd;
  const horizonMs = Date.parse(`${minHorizonYmd}T00:00:00+05:30`);

  const upcomingBooked: UpcomingBookedSlot[] = activeSlots
    .filter((slot) => {
      if (!vehicleById.has(slot.vehicle_id)) return false;
      const endMs = Date.parse(slot.end_at);
      return Number.isNaN(endMs) ? true : endMs > horizonMs;
    })
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
    .slice(0, 20)
    .map((slot) => ({
      vehicle: vehicleById.get(slot.vehicle_id)!,
      slot,
      overlapsSelected: rangesOverlap(selectedStartIso, selectedEndIso, slot.start_at, slot.end_at),
    }));

  return { days, truncated, upcomingBooked };
}

/** Report attribution only, never changes the customer's price. Keep rounding on the primary car. */
export function allocateVehiclePaise(
  b: Pick<BookingSlot, 'vehicle_id' | 'booking_vehicles'>,
  amount: number,
) {
  const ids = assignedIds(b);
  const portion = Math.trunc(amount / ids.length);
  return ids.map((id, i) => ({
    id,
    paise: portion + (i === 0 ? amount - portion * ids.length : 0),
  }));
}
