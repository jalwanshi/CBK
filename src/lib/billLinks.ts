import { extractWholeDayDates, formatTripDateSpan } from './dateRangeIst';
import { formatINR, normalizePhoneInput, toISTDateInput } from './format';

export type BillCategory =
  | 'advance'
  | 'partial'
  | 'fully_completed'
  | 'overdue'
  | 'pending'
  | 'cancelled';

export interface ClassifyBillInput {
  status?: string | null;
  billStatus?: string | null;
  paid: number;
  balance: number;
  startAt: string;
  endAt: string;
  todayYmd?: string;
}

const BILL_CATEGORY_EN: Record<BillCategory, string> = {
  advance: 'Advance Bill',
  partial: 'Partial Payment Bill',
  fully_completed: 'Fully Completed Bill',
  overdue: 'Overdue Bill',
  pending: 'Pending Bill',
  cancelled: 'Cancellation Receipt',
};

/**
 * Classifies a bill/booking into one clear payment status label for UI badges & WhatsApp share.
 */
export function classifyBillCategory(input: ClassifyBillInput): BillCategory {
  if (input.status === 'cancelled' || input.billStatus === 'cancelled') {
    return 'cancelled';
  }
  const cleanBalance = Math.round(Number(input.balance ?? 0) * 100) / 100;
  const cleanPaid = Math.round(Number(input.paid ?? 0) * 100) / 100;
  if (cleanBalance <= 0) {
    return 'fully_completed';
  }
  const todayYmd = input.todayYmd ?? toISTDateInput();
  const { returnYmd } = extractWholeDayDates(input.startAt, input.endAt);
  if (returnYmd && returnYmd < todayYmd) {
    return 'overdue';
  }
  if (
    cleanPaid > 0 &&
    (input.status === 'confirmed' || input.status === 'ongoing' || input.status === 'enquiry')
  ) {
    return 'advance';
  }
  if (cleanPaid > 0) {
    return 'partial';
  }
  return 'pending';
}

export interface UpiLinkInput {
  upiId: string | null | undefined;
  businessName: string | null | undefined;
  balance: number;
  billNo: string | number | null | undefined;
}

export function buildUpiUri({
  upiId,
  businessName,
  balance,
  billNo,
}: UpiLinkInput): string | null {
  const cleanUpi = upiId?.trim();
  const rounded = Math.round(balance * 100) / 100;
  if (!cleanUpi || rounded <= 0 || billNo == null || String(billNo).trim() === '') {
    return null;
  }

  const amountStr = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2);
  const pa = encodeURIComponent(cleanUpi);
  const pn = encodeURIComponent(businessName?.trim() || 'SafarBook');
  const am = encodeURIComponent(amountStr);
  const tn = encodeURIComponent(`Bill-${String(billNo).trim()}`);

  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function extractIndian10Digits(
  phone: string | null | undefined,
): string | null {
  if (!phone) return null;
  const normalized = normalizePhoneInput(phone);
  return normalized && /^\d{10}$/.test(normalized) ? normalized : null;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  summary: string,
): string {
  const digits = extractIndian10Digits(phone);
  const encodedText = encodeURIComponent(summary);
  if (digits) {
    return `https://wa.me/91${digits}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export interface BillSummaryInput {
  businessName: string;
  billNo: string | number;
  customerName: string;
  vehicleLabel: string;
  startAt: string;
  endAt: string;
  pickup: string;
  dropPlace: string | null;
  total: number;
  paid: number;
  balance: number;
  upiId: string | null;
  bookingStatus?: string | null;
  billStatus?: string | null;
  billTypeLabel?: string;
  billUrl?: string | null;
  todayYmd?: string;
}

export function buildBillWhatsAppSummary(input: BillSummaryInput): string {
  const datesLine = formatTripDateSpan(input.startAt, input.endAt);
  const routeLine = input.dropPlace
    ? `${input.pickup} -> ${input.dropPlace}`
    : input.pickup;
  const billLabel = String(input.billNo).startsWith('SB/')
    ? String(input.billNo)
    : `#${input.billNo}`;

  const category = classifyBillCategory({
    status: input.bookingStatus,
    billStatus: input.billStatus,
    paid: input.paid,
    balance: input.balance,
    startAt: input.startAt,
    endAt: input.endAt,
    todayYmd: input.todayYmd,
  });
  const typeText = input.billTypeLabel ?? BILL_CATEGORY_EN[category];

  const lines = [
    `${input.businessName} - Bill ${billLabel} (${typeText})`,
    `Bill Type: ${typeText}`,
    `Customer: ${input.customerName}`,
    `Vehicle: ${input.vehicleLabel}`,
    `Trip: ${routeLine} (${datesLine})`,
    `Total: ${formatINR(input.total)} | Paid: ${formatINR(input.paid)} | Balance: ${formatINR(input.balance)}`,
  ];

  if (input.balance > 0 && input.upiId?.trim()) {
    lines.push(`UPI ID: ${input.upiId.trim()}`);
  }
  if (input.billUrl?.trim()) {
    lines.push(`View & Download Full Bill: ${input.billUrl.trim()}`);
  }
  lines.push('SafarBook');
  return lines.join('\n');
}

/**
 * Builds the unauthenticated customer-facing public bill / booking confirmation receipt URL.
 */
export function buildPublicReceiptUrl(
  billId: string,
  publicToken: string,
  origin?: string,
  asConfirmationReceipt = true,
): string {
  const cleanId = encodeURIComponent(billId.trim());
  const cleanToken = encodeURIComponent(publicToken.trim());
  const baseOrigin =
    origin?.trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const query = asConfirmationReceipt
    ? `t=${cleanToken}&doc=receipt`
    : `t=${cleanToken}`;
  return `${baseOrigin}/public-bill/${cleanId}?${query}`;
}
