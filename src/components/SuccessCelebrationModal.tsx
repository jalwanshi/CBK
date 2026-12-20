import { useState, type ReactNode } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { Icon, type IconProps } from './Icon';
import { BottomSheet } from './BottomSheet';

export interface SuccessCelebrationModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeCopyValue?: string;
  copyLabel?: string;
  copiedLabel?: string;
  details?: Array<{ label: string; value: string; highlight?: 'accent' | 'success' }>;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  footerNote?: string;
  iconName?: IconProps['name'];
}

/**
 * Reusable celebration sheet/dialog for Booking Confirmation and Payment Recorded moments.
 * Animates only transform & opacity cleanly once on open, honoring prefers-reduced-motion.
 */
export function SuccessCelebrationModal({
  open,
  onClose,
  title,
  subtitle,
  badgeText,
  badgeCopyValue,
  copyLabel = 'Copy',
  copiedLabel = 'Copied!',
  details = [],
  primaryAction,
  secondaryAction,
  footerNote,
  iconName = 'check',
}: SuccessCelebrationModalProps) {
  const reduceMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!badgeCopyValue || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(badgeCopyValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  }

  return (
    <BottomSheet open={open} title={title} onClose={onClose} size="sm">
      <div className="space-y-5 py-2 text-center">
        {/* Animated green success emblem */}
        <m.div
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={
            reduceMotion
              ? { duration: 0.14 }
              : { type: 'spring', stiffness: 360, damping: 22 }
          }
          className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[var(--success)]/15 ring-8 ring-[var(--success)]/10"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--success)] text-[var(--on-success)] shadow-md">
            <Icon name={iconName} size={24} strokeWidth={2.5} />
          </span>
        </m.div>

        <div className="space-y-1">
          <h3 className="font-heading text-title font-extrabold text-[var(--text)]">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-sm text-[var(--text-muted)]">{subtitle}</p>
          ) : null}
        </div>

        {badgeText ? (
          <div className="mx-auto flex max-w-xs items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 py-3 text-left">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                ID
              </p>
              <p className="truncate font-mono text-sm font-bold text-[var(--text)] tabular-nums">
                {badgeText}
              </p>
            </div>
            {badgeCopyValue ? (
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label={copyLabel}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
              >
                <Icon name={copied ? 'check' : 'copy'} size={16} className="text-[var(--accent)]" />
                <span>{copied ? copiedLabel : copyLabel}</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {details.length > 0 ? (
          <dl className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)]/70 px-4 text-left text-sm">
            {details.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-xs font-medium text-[var(--text-muted)]">{row.label}</dt>
                <dd
                  className={`text-right font-bold tabular-nums ${
                    row.highlight === 'accent'
                      ? 'text-[var(--accent)]'
                      : row.highlight === 'success'
                        ? 'text-[var(--success)]'
                        : 'text-[var(--text)]'
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {primaryAction || secondaryAction ? (
          <div className="flex flex-col gap-2.5 sm:flex-row">
            {primaryAction}
            {secondaryAction}
          </div>
        ) : null}

        {footerNote ? (
          <p className="text-xs text-[var(--text-muted)]">{footerNote}</p>
        ) : null}
      </div>
    </BottomSheet>
  );
}

