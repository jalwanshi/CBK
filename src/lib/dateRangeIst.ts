import { addDaysYmd } from './calendarUtils';
import { formatDateDDMMYYYY, formatTimeIST, toISTDateInput } from './format';

/**
 * Builds an inclusive whole-day IST timestamp span [journey 00:00, return+1 00:00).
 */
export function wholeDayRangeIso(
  journeyYmd: string,
  returnYmd: string,
): { startIso: string; endIso: string } {
  const safeReturn = returnYmd >= journeyYmd ? returnYmd : journeyYmd;
  return {
    startIso: `${journeyYmd}T00:00:00+05:30`,
    endIso: `${addDaysYmd(safeReturn, 1)}T00:00:00+05:30`,
  };
}

/**
 * Builds exact Asia/Kolkata timestamps from separate date + optional time inputs.
 * When return date/time is unknown (`returnTimeKnown === false`), conservatively
 * blocks until end of return/journey day (+1 00:00 IST) so overlapping bookings are prevented.
 */
export function scheduleRangeIso(params: {
  journeyDate: string;
  journeyTime?: string | null;
  returnDate?: string | null;
  returnTime?: string | null;
  returnTimeKnown?: boolean;
}): { startIso: string; endIso: string; valid: boolean } {
  const jDate = params.journeyDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jDate)) {
    return { startIso: '', endIso: '', valid: false };
  }
  const jTime =
    params.journeyTime && /^\d{2}:\d{2}$/.test(params.journeyTime.trim())
      ? params.journeyTime.trim()
      : '00:00';
  const startIso = `${jDate}T${jTime}:00+05:30`;

  if (params.returnTimeKnown === false) {
    const conservativeEndDate =
      params.returnDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(params.returnDate.trim()) &&
        params.returnDate.trim() >= jDate
        ? params.returnDate.trim()
        : jDate;
    return {
      startIso,
      endIso: `${addDaysYmd(conservativeEndDate, 1)}T00:00:00+05:30`,
      valid: true,
    };
  }

  const rDate =
    params.returnDate && /^\d{4}-\d{2}-\d{2}$/.test(params.returnDate.trim())
      ? params.returnDate.trim()
      : jDate;

  if (params.returnTime && /^\d{2}:\d{2}$/.test(params.returnTime.trim())) {
    const endIso = `${rDate}T${params.returnTime.trim()}:00+05:30`;
    if (Date.parse(endIso) <= Date.parse(startIso)) {
      return { startIso, endIso, valid: false };
    }
    return { startIso, endIso, valid: true };
  }

  if (rDate < jDate) {
    return { startIso, endIso: `${rDate}T00:00:00+05:30`, valid: false };
  }

  return {
    startIso,
    endIso: `${addDaysYmd(rDate, 1)}T00:00:00+05:30`,
    valid: true,
  };
}

/**
 * Extracts IST journey and return YYYY-MM-DD dates from stored booking start_at / end_at.
 */
export function extractWholeDayDates(
  startAtIso: string,
  endAtIso: string,
): { journeyYmd: string; returnYmd: string } {
  const startDate = new Date(startAtIso);
  const endDate = new Date(endAtIso);
  const journeyYmd = Number.isNaN(startDate.getTime())
    ? toISTDateInput()
    : toISTDateInput(startDate);

  if (Number.isNaN(endDate.getTime())) {
    return { journeyYmd, returnYmd: journeyYmd };
  }

  const endIstYmd = toISTDateInput(endDate);
  const endIstTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(endDate);

  const candidateReturn =
    endIstTime === '00:00' ? addDaysYmd(endIstYmd, -1) : endIstYmd;

  return {
    journeyYmd,
    returnYmd: candidateReturn >= journeyYmd ? candidateReturn : journeyYmd,
  };
}

export function extractIstTimeHHMM(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  let hh = '00';
  let mm = '00';
  for (const p of parts) {
    if (p.type === 'hour') hh = p.value === '24' ? '00' : p.value;
    if (p.type === 'minute') mm = p.value;
  }
  return `${hh}:${mm}`;
}

export function formatTripDateSpan(startAtIso: string, endAtIso: string): string {
  const { journeyYmd, returnYmd } = extractWholeDayDates(startAtIso, endAtIso);
  const startLabel = formatDateDDMMYYYY(journeyYmd);
  if (journeyYmd === returnYmd) {
    return startLabel;
  }
  return `${startLabel} – ${formatDateDDMMYYYY(returnYmd)}`;
}

export function formatTripScheduleSpan(
  startAtIso: string,
  endAtIso: string,
  returnTimeKnown = true,
): string {
  const { journeyYmd, returnYmd } = extractWholeDayDates(startAtIso, endAtIso);
  const sTime = extractIstTimeHHMM(startAtIso);
  const eTime = extractIstTimeHHMM(endAtIso);
  const startText =
    sTime && sTime !== '00:00'
      ? `${formatDateDDMMYYYY(journeyYmd)}, ${formatTimeIST(startAtIso)}`
      : formatDateDDMMYYYY(journeyYmd);

  if (!returnTimeKnown) {
    return `${startText} (Return tentative)`;
  }

  const endText =
    eTime && eTime !== '00:00'
      ? `${formatDateDDMMYYYY(returnYmd)}, ${formatTimeIST(endAtIso)}`
      : formatDateDDMMYYYY(returnYmd);

  if (journeyYmd === returnYmd && (!sTime || sTime === '00:00') && (!eTime || eTime === '00:00')) {
    return formatDateDDMMYYYY(journeyYmd);
  }
  return `${startText} → ${endText}`;
}

/**
 * Resolves the stored bookings.created_at timestamp for an owner-picked YYYY-MM-DD booking date.
 */
export function resolveBookingCreatedAtIso(
  bookingDateYmd: string,
  existingCreatedAtIso?: string | null,
  todayYmd: string = toISTDateInput(),
  nowIso: string = new Date().toISOString(),
): string {
  if (
    existingCreatedAtIso &&
    toISTDateInput(existingCreatedAtIso) === bookingDateYmd
  ) {
    return existingCreatedAtIso;
  }
  if (bookingDateYmd === todayYmd) {
    return nowIso;
  }
  return `${bookingDateYmd}T12:00:00+05:30`;
}
