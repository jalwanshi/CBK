import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../context/PreferencesContext';
import { Icon } from './Icon';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  badge?: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  badge,
  actionLabel,
  actionTo,
  onAction,
}: EmptyStateProps) {
  return (
    <section
      className="empty52 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center sm:p-10"
      style={{ boxShadow: 'var(--shadow-sm)' }}
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary)] text-[var(--on-primary)] shadow-xs">
        {icon}
      </div>
      {badge ? (
        <span className="mb-3 inline-flex items-center rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
          {badge}
        </span>
      ) : null}
      <h2 className="text-heading font-bold text-[var(--text)]">{title}</h2>
      <p className="text-caption mx-auto mt-2 max-w-md text-[var(--text-muted)]">{description}</p>
      {actionLabel && actionTo ? (
        <Link
          to={actionTo}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-transform active:scale-[0.98] hover:bg-[var(--primary-hover)]"
        >
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] transition-transform active:scale-[0.98] hover:bg-[var(--primary-hover)]"
        >
          {actionLabel}
        </button>
      ) : null}
    </section>
  );
}

export function SkeletonCard({
  lines = 3,
  className = '',
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`sb-placeholder space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] ${className}`}
      style={{ boxShadow: 'var(--shadow-sm)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="h-4 w-2/5 animate-pulse rounded-md bg-[var(--surface-sunken)]" />
        <div className="h-5 w-20 animate-pulse rounded-full bg-[var(--surface-sunken)]" />
      </div>
      {Array.from({ length: Math.max(1, lines - 1) }).map((_, i) => (
        <div
          key={i}
          className={`h-3.5 animate-pulse rounded-md bg-[var(--surface-sunken)] ${
            i === 0 ? 'w-3/4' : 'w-1/2'
          }`}
        />
      ))}
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export type LoadingVariant =
  | 'list'
  | 'bookings'
  | 'detail'
  | 'form'
  | 'settlement'
  | 'bill'
  | 'bills'
  | 'calendar'
  | 'vehicles'
  | 'accounts'
  | 'profile';

export function LoadingState({
  label,
  variant = 'list',
}: {
  label?: string;
  variant?: LoadingVariant;
}) {
  const { t } = usePreferences();

  return (
    <div
      role="status"
      aria-label={label ?? t.states.loading}
      data-variant={variant}
      data-testid="loading-skeleton"
      className="space-y-4"
    >
      <p className="sr-only">{label ?? t.states.loading}</p>

      {variant === 'bookings' ? (
        <div className="space-y-4">
          <div className="h-12 w-full animate-pulse rounded-xl bg-[var(--surface)] border border-[var(--border)]" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 w-20 animate-pulse rounded-full bg-[var(--surface)] border border-[var(--border)]"
              />
            ))}
          </div>
          <div className="grid gap-4 min-[840px]:grid-cols-12">
            <div className="space-y-3 min-[840px]:col-span-7">
              {[0, 1, 2].map((i) => (
                <SkeletonCard key={i} lines={4} className="min-h-[168px]" />
              ))}
            </div>
            <div className="hidden min-[840px]:col-span-5 min-[840px]:block">
              <SkeletonCard lines={6} className="min-h-[280px]" />
            </div>
          </div>
        </div>
      ) : variant === 'detail' ? (
        <div className="space-y-5">
          <SkeletonCard lines={4} className="min-h-[168px]" />
          <div className="grid gap-5 sm:grid-cols-2">
            <SkeletonCard lines={5} className="min-h-[190px]" />
            <SkeletonCard lines={5} className="min-h-[190px]" />
          </div>
          <SkeletonCard lines={4} className="min-h-[144px]" />
        </div>
      ) : variant === 'form' ? (
        <div className="space-y-5">
          <SkeletonCard lines={3} className="min-h-[140px]" />
          <SkeletonCard lines={4} className="min-h-[200px]" />
          <SkeletonCard lines={4} className="min-h-[180px]" />
          <SkeletonCard lines={3} className="min-h-[150px]" />
        </div>
      ) : variant === 'settlement' ? (
        <div className="space-y-5">
          <div className="h-14 w-full animate-pulse rounded-[var(--card-radius)] bg-[#0B1F3A]/85" />
          <SkeletonCard lines={3} className="min-h-[116px]" />
          <SkeletonCard lines={4} className="min-h-[176px]" />
          <SkeletonCard lines={3} className="min-h-[148px]" />
        </div>
      ) : variant === 'bill' ? (
        <div className="rounded-[var(--radius-xl)] bg-[var(--surface-sunken)] p-2 sm:p-5">
          <div className="mx-auto min-h-[540px] w-full max-w-[210mm] animate-pulse rounded-2xl border border-slate-300 bg-white p-6" />
        </div>
      ) : variant === 'bills' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
          <div className="h-12 w-full animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface)]" />
          <SkeletonList count={3} />
        </div>
      ) : variant === 'calendar' ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="sb-placeholder ghost-panel grid h-[76px] grid-cols-3 items-center gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ghost-block h-9" />
            ))}
          </div>
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ghost-panel sb-placeholder h-11 w-24" />
            ))}
          </div>
          <div className="ghost-panel sb-placeholder h-14" />
          <div className="grid gap-4 min-[600px]:grid-cols-[minmax(275px,1.35fr)_minmax(225px,1fr)] md:gap-5">
            <div className="ghost-panel sb-placeholder">
              <div className="mb-5 flex items-center justify-between">
                <div className="ghost-block size-11" />
                <div className="ghost-block h-5 w-2/5" />
                <div className="ghost-block size-11" />
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {Array.from({ length: 42 }, (_, i) => (
                  <div
                    key={i}
                    className={
                      i < 7
                        ? 'ghost-block mx-1 h-3'
                        : 'ghost-block h-12 sm:h-[76px] min-[960px]:h-[88px]'
                    }
                  />
                ))}
              </div>
              <div className="ghost-block mx-auto mt-5 h-3 w-4/5" />
            </div>
            <SkeletonCard lines={5} className="self-start" />
          </div>
        </div>
      ) : variant === 'vehicles' ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className="ghost-panel sb-placeholder">
              <div className="ghost-block -mx-4 -mt-4 h-44" />
              <div className="ghost-block mt-4 h-5 w-1/2" />
              <div className="ghost-block mt-1 h-4 w-1/3" />
              <div className="ghost-block mt-3 h-[60px]" />
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="ghost-block h-11" />
                <div className="ghost-block h-11" />
              </div>
            </div>
          ))}
        </div>
      ) : variant === 'accounts' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)]"
              />
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SkeletonCard lines={4} className="min-h-[160px]" />
            <SkeletonCard lines={4} className="min-h-[160px]" />
          </div>
        </div>
      ) : variant === 'profile' ? (
        <div className="space-y-5">
          <div className="h-20 w-full animate-pulse rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)]" />
          <SkeletonCard lines={5} className="min-h-[190px]" />
          <SkeletonCard lines={4} className="min-h-[160px]" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} className="min-h-[144px]" />
          ))}
        </div>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = usePreferences();
  return (
    <div
      role="alert"
      className="rounded-[var(--card-radius)] border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-6 text-center"
    >
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--danger)] text-[var(--on-danger)]">
        <Icon name="alert" size={20} />
      </div>
      <h2 className="text-base font-bold text-[var(--danger)]">{t.states.errorTitle}</h2>
      {message ? <p className="mt-1 text-sm text-[var(--text)] opacity-90">{message}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--danger)] px-5 text-sm font-semibold text-[var(--on-danger)] transition-transform active:scale-[0.98]"
        >
          <Icon name="refresh" size={16} />
          <span>{t.states.retry}</span>
        </button>
      ) : null}
    </div>
  );
}
