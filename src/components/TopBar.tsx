import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../context/PreferencesContext';
import { BrandIcon, BrandLogo } from './BrandLogo';
import { Icon } from './Icon';

export interface TopBarProps {
  title: string;
  backTo?: string | null;
  backLabel?: string;
  actions?: ReactNode;
  showBrandLogo?: boolean;
}

export function OwnerAvatar({
  name,
  small = false,
}: {
  name?: string | null;
  small?: boolean;
}) {
  const initial = (name?.trim()?.[0] ?? 'S').toUpperCase();
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-heading font-extrabold text-[var(--on-accent)] ring-2 ring-[var(--accent)]/35 ${
        small ? 'h-9 w-9 text-xs' : 'h-10 w-10 text-sm'
      }`}
    >
      {initial}
    </span>
  );
}

/**
 * Fixed-height top app bar rendered identically in Row 1 of AppShell across every route.
 * Theme switching lives in Settings / More; TopBar holds navigation, brand, and route actions.
 */
export function TopBar({
  title,
  backTo,
  backLabel,
  actions,
  showBrandLogo = false,
}: TopBarProps) {
  const { t } = usePreferences();

  return (
    <header
      data-testid="top-bar"
      className="z-[var(--z-sticky)] h-[calc(var(--topbar-height)+env(safe-area-inset-top))] w-full min-w-0 shrink-0 overflow-hidden border-b border-[var(--border)] bg-[var(--surface)] pt-[env(safe-area-inset-top)] print:hidden"
    >
      <div className="mx-auto flex h-[var(--topbar-height)] w-full max-w-[var(--content-max-width)] min-w-0 items-center justify-between gap-2 px-[var(--page-px)]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {backTo ? (
            <>
              <Link
                to={backTo}
                aria-label={backLabel ?? t.common.close}
                className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-2 text-[var(--text)] transition-transform active:scale-[0.98] hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <Icon name="arrowLeft" size={20} />
                {backLabel ? (
                  <span className="ml-1.5 hidden text-sm font-semibold sm:inline">
                    {backLabel}
                  </span>
                ) : null}
              </Link>
              <h1 className="min-w-0 line-clamp-2 text-[clamp(0.875rem,3.6vw,1.0625rem)] leading-tight font-bold text-[var(--text)]">
                {title}
              </h1>
            </>
          ) : showBrandLogo ? (
            <>
              <Link
                to="/"
                aria-label={t.appName}
                className="inline-flex min-h-[44px] min-w-0 items-center rounded-xl transition-transform active:scale-[0.98] min-[1200px]:hidden"
              >
                <BrandLogo className="h-6 w-auto min-[360px]:h-7 sm:h-8" />
              </Link>
              <h1 className="hidden min-w-0 line-clamp-2 text-[clamp(0.875rem,3.6vw,1.0625rem)] leading-tight font-bold text-[var(--text)] min-[1200px]:block">
                {title}
              </h1>
            </>
          ) : (
            <>
              <Link
                to="/"
                aria-label={t.appName}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform active:scale-[0.98] min-[840px]:hidden"
              >
                <BrandIcon className="h-8 w-8 ring-1 ring-[var(--accent)]/35" />
              </Link>
              <h1 className="min-w-0 line-clamp-2 text-[clamp(0.875rem,3.6vw,1.0625rem)] leading-tight font-bold text-[var(--text)]">
                {title}
              </h1>
            </>
          )}
        </div>

        {actions ? (
          <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
