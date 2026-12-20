import { usePreferences } from '../context/PreferencesContext';
import { BOOKING_STATUS_COLORS } from '../lib/statusColors';
import type { IconName } from '../lib/iconMap';
import type { BookingStatus } from '../types/database';
import { Icon } from './Icon';

const STATUS_ICON: Record<BookingStatus, IconName> = {
  enquiry: 'clock',
  confirmed: 'clock',
  ongoing: 'play',
  completed: 'check',
  cancelled: 'x',
};

export function BookingStatusBadge({
  status,
  fullyPaid = false,
}: {
  status: BookingStatus;
  fullyPaid?: boolean;
}) {
  const { t } = usePreferences();

  if (status !== 'cancelled' && fullyPaid) {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success)] px-2.5 py-0.5 text-xs font-semibold text-[var(--on-success)]">
          <Icon name="checkCircle" size={16} className="h-3.5 w-3.5" />
          <span>{t.bookings.fullyCompletedBadge}</span>
        </span>
      );
    }

    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${BOOKING_STATUS_COLORS[status].badgeClass}`}
        >
          <Icon name={STATUS_ICON[status]} size={16} className="h-3.5 w-3.5" />
          <span>{t.customers.statuses[status]}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success)] px-2.5 py-0.5 text-xs font-semibold text-[var(--on-success)]">
          <Icon name="checkCircle" size={16} className="h-3.5 w-3.5" />
          <span>{t.bookings.fullyCompletedBadge}</span>
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${BOOKING_STATUS_COLORS[status].badgeClass}`}
    >
      <Icon name={STATUS_ICON[status]} size={16} className="h-3.5 w-3.5" />
      <span>{t.customers.statuses[status]}</span>
    </span>
  );
}
