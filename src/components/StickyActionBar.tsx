import type { ReactNode } from 'react';

export interface StickyActionBarProps {
  children: ReactNode;
  className?: string;
}

/**
 * Shared bottom action bar rendered cleanly in AppShell Row 3 (or standalone footer slot)
 * with consistent height, safe-area-bottom padding, and max-width alignment.
 */
export function StickyActionBar({ children, className = '' }: StickyActionBarProps) {
  return (
    <div
      data-testid="sticky-action-bar"
      className={`z-[var(--z-sticky)] min-h-[calc(var(--stickybar-height)+var(--stickybar-safe-pb))] shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-[var(--page-px)] pt-2 pb-[var(--stickybar-safe-pb)] shadow-[var(--shadow-md)] print:hidden ${className}`}
    >
      <div className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-wrap items-center justify-between gap-2.5">
        {children}
      </div>
    </div>
  );
}

