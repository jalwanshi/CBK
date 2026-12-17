import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal';
import { usePreferences } from '../context/PreferencesContext';

interface DeleteRecordModalProps {
  open: boolean;
  finalizedBillNumber?: string | null;
  onClose: () => void;
  onCancelInstead?: () => void;
  onConfirmDelete: () => Promise<void>;
}

export function DeleteRecordModal({
  open,
  finalizedBillNumber,
  onClose,
  onCancelInstead,
  onConfirmDelete,
}: DeleteRecordModalProps) {
  const { t } = usePreferences();
  const [typedBillNo, setTypedBillNo] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTypedBillNo('');
    setError(null);
    setDeleting(false);
  }, [open, finalizedBillNumber]);

  const isFinalized = Boolean(finalizedBillNumber?.trim());
  const canDelete = isFinalized
    ? typedBillNo.trim().toUpperCase() ===
      finalizedBillNumber!.trim().toUpperCase()
    : true;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canDelete) return;
    setError(null);
    setDeleting(true);
    try {
      await onConfirmDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal
      open={open}
      title={
        isFinalized
          ? t.bookings.deleteModal.finalizedTitle
          : t.bookings.deleteModal.draftTitle
      }
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            isFinalized
              ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200'
              : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200'
          }`}
        >
          {isFinalized
            ? t.bookings.deleteModal.finalizedWarning.replace(
                '{billNumber}',
                finalizedBillNumber ?? '',
              )
            : t.bookings.deleteModal.draftWarning}
        </div>

        {isFinalized ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t.bookings.deleteModal.recommendCancelNote}
            </p>
            <label
              htmlFor="del-bill-no"
              className="block text-sm font-semibold text-[#0B1F3A] dark:text-slate-100"
            >
              {t.bookings.deleteModal.typeBillNumberLabel} ({finalizedBillNumber})
            </label>
            <input
              id="del-bill-no"
              type="text"
              value={typedBillNo}
              onChange={(e) => setTypedBillNo(e.target.value)}
              placeholder={t.bookings.deleteModal.typeBillNumberPlaceholder}
              className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 font-mono text-base uppercase text-[var(--text)] focus:border-[var(--danger)] focus:outline-none"
            />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            {error}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          {onCancelInstead && isFinalized ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onCancelInstead();
              }}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
            >
              {t.bookings.deleteModal.cancelInsteadButton}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
          )}

          <button
            type="submit"
            disabled={deleting || !canDelete}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--danger)] px-4 text-sm font-bold text-[var(--on-danger)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {deleting
              ? t.common.saving
              : t.bookings.deleteModal.confirmDeleteButton}
          </button>
        </div>
      </form>
    </Modal>
  );
}

