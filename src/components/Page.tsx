import { useEffect, type ReactNode } from 'react';
import { usePageLayout } from '../context/PageLayoutContext';

export interface PageProps {
  title?: string;
  subtitle?: string;
  backTo?: string | null;
  backLabel?: string;
  actions?: ReactNode;
  stickyBar?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Standard screen wrapper used inside AppShell.
 * Screens pass optional TopBar title/actions and bottom StickyActionBar; spacing and
 * scrolling are owned exclusively by AppShell and PageContent.
 */
export function Page({
  title,
  subtitle,
  backTo,
  backLabel,
  actions,
  stickyBar,
  children,
  className = '',
}: PageProps) {
  const layout = usePageLayout();
  const setOverrides = layout?.setOverrides;

  useEffect(() => {
    if (!setOverrides) return;
    setOverrides({ title, backTo, backLabel, actions, stickyBar });
  }, [setOverrides, title, backTo, backLabel, actions, stickyBar]);

  useEffect(() => {
    if (!setOverrides) return;
    return () => setOverrides(null);
  }, [setOverrides]);

  return (
    <div className={`page52 min-w-0 space-y-[var(--section-gap)] ${className}`}>
      {subtitle ? (
        <p className="intro52 text-caption text-[var(--text-muted)]">{subtitle}</p>
      ) : null}
      {children}
    </div>
  );
}

