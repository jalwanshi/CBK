const IST_TIMEZONE = 'Asia/Kolkata';

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safe * 100) / 100;
  return Number.isInteger(rounded)
    ? inrWholeFormatter.format(rounded)
    : inrDecimalFormatter.format(rounded);
}

function getISTParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

export function formatDateDDMMYYYY(value: string | Date | null | undefined): string {
  if (!value) return '—';
  if (typeof value === 'string') {
    const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      return `${dateOnlyMatch[3]}-${dateOnlyMatch[2]}-${dateOnlyMatch[1]}`;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const parts = getISTParts(date);
  return parts.day && parts.month && parts.year
    ? `${parts.day}-${parts.month}-${parts.year}`
    : '—';
}

const MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatDateDDMMMYYYY(value: string | Date | null | undefined): string {
  const dmy = formatDateDDMMYYYY(value);
  if (dmy === '—') return '—';
  const [dd, mm, yyyy] = dmy.split('-');
  const monthIdx = Number(mm) - 1;
  const mon = MONTH_ABBR[monthIdx] ?? mm;
  return `${dd} ${mon} ${yyyy}`;
}

export function formatTimeIST(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatDateTimeIST(value: string | Date | null | undefined): string {
  const d = formatDateDDMMYYYY(value);
  if (d === '—') return '—';
  const t = formatTimeIST(value);
  return t ? `${d}, ${t}` : d;
}

export function toISTDateInput(value: string | Date = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const p = getISTParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function toISTDateTimeInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const p = getISTParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function fromISTDateTimeInput(localValue: string): string | null {
  const trimmed = localValue.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (!match) return null;
  const isoWithOffset = `${match[1]}T${match[2]}:00+05:30`;
  const parsed = new Date(isoWithOffset);
  return Number.isNaN(parsed.getTime()) ? null : isoWithOffset;
}

export function toTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

export function normalizePhoneInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits || trimmed;
}
