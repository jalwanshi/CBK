import { useEffect, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { usePageLayout } from '../context/PageLayoutContext';

export interface PageContentProps {
  children: ReactNode;
  hasBottomNav?: boolean;
  hasStickyBar?: boolean;
}

/**
 * The single scrollable container inside AppShell.
 * Uses semantic spacing tokens, reserves bottom clearance above BottomNav/FAB,
 * restores scroll on POP navigation, and scrolls focused inputs clear of keyboards.
 */
export function PageContent({
  children,
  hasBottomNav = false,
  hasStickyBar = false,
}: PageContentProps) {
  const layout = usePageLayout();
  const { pathname } = useLocation();
  const navType = useNavigationType();

  // Save scroll position as the user scrolls this container
  useEffect(() => {
    const el = layout?.scrollRef.current;
    if (!el || !layout) return;

    function handleScroll() {
      if (el && layout) {
        layout.saveScroll(pathname, el.scrollTop);
      }
    }

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [layout, pathname]);

  // Restore scroll on browser back/forward (POP) or reset to top on PUSH/REPLACE
  useEffect(() => {
    const el = layout?.scrollRef.current;
    if (!el || !layout) return;

    if (navType === 'POP') {
      const saved = layout.getSavedScroll(pathname) ?? 0;
      el.scrollTop = saved;
    } else {
      el.scrollTop = 0;
    }
  }, [layout, pathname, navType]);

  // Keep focused form controls in view inside PageContent without triggering window scroll
  useEffect(() => {
    const el = layout?.scrollRef.current;
    if (!el) return;

    function handleFocusIn(e: FocusEvent) {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches('input, select, textarea')) return;
      window.setTimeout(() => {
        target.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' });
      }, 120);
    }

    el.addEventListener('focusin', handleFocusIn);
    return () => el.removeEventListener('focusin', handleFocusIn);
  }, [layout]);

  const bottomPaddingClass = hasBottomNav
    ? 'pb-[var(--page-pb)] min-[840px]:pb-[var(--space-8)]'
    : hasStickyBar
      ? 'pb-[var(--space-6)] min-[840px]:pb-[var(--space-8)]'
      : 'pb-[max(1.5rem,env(safe-area-inset-bottom))] min-[840px]:pb-[var(--space-8)]';

  return (
    <main
      ref={layout?.scrollRef}
      data-page-content
      data-testid="page-content"
      className="page-scroll-container min-h-0 flex-1 print:overflow-visible"
    >
      <div
        data-travel={navType==='POP'?'back':pathname.split('/').length>2?'push':'tab'} data-screen={pathname.split('/')[1] || 'home'} key={pathname} className={`sb-page mx-auto flex min-h-full w-full max-w-[var(--content-max-width)] min-w-0 flex-col px-[var(--page-px)] pt-[var(--space-4)] ${bottomPaddingClass} print:max-w-none print:p-0`}
      >
        {children}
      </div>
    </main>
  );
}

