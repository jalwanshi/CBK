import { lifecycle } from '../i18n/translations';
import { tripAction } from '../lib/offlineSync';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { usePreferences } from '../context/PreferencesContext';
import { extractIstTimeHHMM } from '../lib/dateRangeIst';
import { formatDateTimeIST, formatINR, toISTDateInput } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { BookingWithRelations } from '../types/database';

interface StartTripModalProps {
  booking: BookingWithRelations | null;
  onClose: () => void;
  onStarted: (updates: {
    id: string;
    status: 'ongoing';
    journey_status: 'in_progress';
    started_at: string;
    actual_start_at: string;
    start_odo: number | null;
    journey_start_location: string | null;
    journey_notes: string | null;
    note: string | null;
  }) => void;
}

export function StartTripModal({ booking, onClose, onStarted }: StartTripModalProps) {
  const { t, lang } = usePreferences();
  const [startDate, setStartDate] = useState(() => toISTDateInput());
  const [startTime, setStartTime] = useState(
    () => extractIstTimeHHMM(new Date().toISOString()) || '08:00',
  );
  const [startOdo, setStartOdo] = useState('');
  const [startLocation, setStartLocation] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    const nowIso = new Date().toISOString();
    setStartDate(toISTDateInput(nowIso));
    setStartTime(extractIstTimeHHMM(nowIso) || '08:00');
    setStartOdo(booking.start_odo != null ? String(booking.start_odo) : '');
    setStartLocation(
      booking.journey_start_location ?? booking.vehicle_start_location ?? booking.pickup ?? '',
    );
    setNote(booking.journey_notes ?? booking.note ?? '');
    setError(null);
  }, [booking]);

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !booking) return;
    setError(null);

    const parsedStart = startOdo.trim() ? Number(startOdo) : null;
    if (parsedStart !== null && (!Number.isFinite(parsedStart) || parsedStart < 0)) {
      setError(t.bookings.validation.nonNegativeNumber);
      return;
    }

    const roundedOdo = parsedStart !== null ? Math.round(parsedStart * 10) / 10 : null;
    const cleanNote = note.trim() || null;
    const cleanLoc = startLocation.trim() || null;
    const startedAt =
      startDate && startTime ? `${startDate}T${startTime}:00+05:30` : new Date().toISOString();

    if (
      booking.status !== 'confirmed' ||
      booking.archived_at ||
      !Number.isFinite(Date.parse(startedAt)) ||
      Date.parse(startedAt) > Date.now()
    ) {
      setError(lifecycle(lang).time);
      return;
    }
    setSaving(true);
    try {
      const queued = await tripAction(
        {
          bookingId: booking.id,
          action: 'start',
          data: {
            started_at: startedAt,
            start_odo: roundedOdo,
            journey_start_location: cleanLoc,
            journey_notes: cleanNote,
          },
        },
        'start-' + booking.id,
        t.bookings.startTripModal.title,
      );
      if (queued) {
        window.alert(t.bookingV3.sync.offlineNotice);
        onClose();
        return;
      }
      onStarted({
        id: booking.id,
        status: 'ongoing',
        journey_status: 'in_progress',
        started_at: startedAt,
        actual_start_at: startedAt,
        start_odo: roundedOdo,
        journey_start_location: cleanLoc,
        journey_notes: cleanNote,
        note: cleanNote,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={Boolean(booking)} title={t.bookings.startTripModal.title} onClose={onClose}>
      {booking ? (
        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
          <p className="text-sm text-[var(--text-muted)]">{t.bookings.startTripModal.subtitle}</p>

          <div className="space-y-1 rounded-xl bg-[var(--surface-sunken)] p-3 text-sm">
            <p className="font-bold text-[var(--text)]">
              {booking.customer?.name ?? '—'} · {booking.vehicle?.name ?? '—'}
            </p>
            <p className="text-[var(--text)]">
              {booking.pickup}
              {booking.drop_place ? ` → ${booking.drop_place}` : ''}
            </p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {t.bookings.startTripModal.autoStartTimeNote}:{' '}
              <strong>{formatDateTimeIST(`${startDate}T${startTime || '08:00'}:00+05:30`)}</strong>
            </p>
            {booking.fixed_price > 0 ? (
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {t.bookings.fareTypes[booking.fare_type]} · {formatINR(Number(booking.fixed_price))}
              </p>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="st-date"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.journeyDate}
              </label>
              <input
                id="st-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="st-time"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.journeyTime}
              </label>
              <input
                id="st-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="st-odo"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.openingOdometer}
              </label>
              <input
                id="st-odo"
                type="number"
                min={0}
                step="0.1"
                value={startOdo}
                onChange={(e) => setStartOdo(e.target.value)}
                placeholder="e.g. 45120"
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="st-loc"
                className="block text-xs font-semibold text-[var(--text-muted)]"
              >
                {t.bookingV3.fields.journeyStartLocation}
              </label>
              <input
                id="st-loc"
                type="text"
                value={startLocation}
                onChange={(e) => setStartLocation(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="st-note"
              className="block text-xs font-semibold text-[var(--text-muted)]"
            >
              {t.bookingV3.fields.journeyNotes}
            </label>
            <textarea
              id="st-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.bookings.notePlaceholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 text-base text-[var(--text)]"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {saving ? t.common.saving : t.bookings.startTripModal.confirmButton}
            </button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
