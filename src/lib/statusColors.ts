import type { BookingStatus } from '../types/database';

export interface StatusColorStyle {
  hex: string;
  badgeClass: string;
  pillBgClass: string;
}

/** Distinct semantic colors per booking status (Booked, Ongoing, Completed, Cancelled). */
export const BOOKING_STATUS_COLORS: Record<BookingStatus, StatusColorStyle> = {
  enquiry: {
    hex: '#F59E0B',
    badgeClass:
      'border border-[var(--warning)]/35 bg-[var(--warning-soft)] text-[var(--warning)]',
    pillBgClass: 'bg-[var(--warning)] text-[var(--on-warning)]',
  },
  confirmed: {
    // Booked
    hex: '#2563EB',
    badgeClass:
      'border border-[var(--info)]/30 bg-[var(--info-soft)] text-[var(--info)]',
    pillBgClass: 'bg-[var(--info)] text-[var(--on-info)]',
  },
  ongoing: {
    // Ongoing
    hex: '#16B981',
    badgeClass:
      'border border-[var(--success)]/35 bg-[var(--success-soft)] text-[var(--success)]',
    pillBgClass: 'bg-[var(--success)] text-[var(--on-success)]',
  },
  completed: {
    // Completed
    hex: '#64748b',
    badgeClass:
      'border border-[var(--border-strong)] bg-[var(--surface-sunken)] text-[var(--text-muted)]',
    pillBgClass: 'bg-slate-600 text-white',
  },
  cancelled: {
    // Cancelled
    hex: '#EF4444',
    badgeClass:
      'border border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]',
    pillBgClass: 'bg-[var(--danger)] text-[var(--on-danger)]',
  },
};

