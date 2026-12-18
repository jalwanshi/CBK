import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { usePreferences } from '../context/PreferencesContext';
import { Icon } from './Icon';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
  hideHeader?: boolean;
}

const MAX_WIDTH_CLASS = {
  sm: 'min-[840px]:max-w-sm',
  md: 'min-[840px]:max-w-lg',
  lg: 'min-[840px]:max-w-2xl',
  full: 'min-[840px]:max-w-3xl',
} as const;

const activeSheetStack: string[] = [];
let ignoreNextPopstate = false;

interface VisualViewportBox {
  top: number;
  height: number;
  width: number;
}

function readVisualViewport(): VisualViewportBox | null {
  if (typeof window === 'undefined') return null;
  const vv = window.visualViewport;
  if (vv) {
    return {
      top: Math.max(0, Math.round(vv.offsetTop)),
      height: Math.max(220, Math.round(vv.height)),
      width: Math.round(vv.width),
    };
  }
  return {
    top: 0,
    height: Math.max(220, window.innerHeight),
    width: window.innerWidth,
  };
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
  size = 'md',
  hideHeader = false,
}: BottomSheetProps) {
  const { t } = usePreferences();
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [viewportBox, setViewportBox] = useState<VisualViewportBox | null>(null);

  // Track visualViewport height & offsetTop so sheets always fit above the iOS keyboard
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setViewportBox(null);
      return;
    }

    const syncViewport = () => {
      setViewportBox(readVisualViewport());
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, [open]);

  // Focus capture (without scroll jump), restore & Escape/Tab trapping
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const timer = window.setTimeout(() => {
      if (
        containerRef.current &&
        !containerRef.current.contains(document.activeElement)
      ) {
        containerRef.current.focus({ preventScroll: true });
      }
    }, 30);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && containerRef.current) {
        const focusables = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Keep focused inputs inside the sheet scrolled clear of the virtual keyboard
  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!open || !bodyEl) return;

    function handleFocusIn(e: FocusEvent) {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches('input, select, textarea')) return;
      window.setTimeout(() => {
        if (window.scrollY !== 0) {
          window.scrollTo(0, 0);
        }
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 180);
    }

    bodyEl.addEventListener('focusin', handleFocusIn);
    return () => bodyEl.removeEventListener('focusin', handleFocusIn);
  }, [open]);

  // Browser / mobile back button closes top open sheet cleanly (safe across sequential sheets)
  useEffect(() => {
    if (!open) {
      setDragOffsetY(0);
      setExpanded(false);
      return;
    }

    if (
      activeSheetStack.length === 0 &&
      !window.history.state?.safarbookSheet
    ) {
      window.history.pushState({ safarbookSheet: titleId }, '');
    } else {
      window.history.replaceState({ safarbookSheet: titleId }, '');
    }

    if (!activeSheetStack.includes(titleId)) {
      activeSheetStack.push(titleId);
    }

    function onPopState() {
      if (ignoreNextPopstate) {
        ignoreNextPopstate = false;
        return;
      }
      if (activeSheetStack[activeSheetStack.length - 1] === titleId) {
        onCloseRef.current();
      }
    }

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      const idx = activeSheetStack.lastIndexOf(titleId);
      if (idx !== -1) {
        activeSheetStack.splice(idx, 1);
      }

      window.setTimeout(() => {
        if (
          activeSheetStack.length === 0 &&
          window.history.state?.safarbookSheet
        ) {
          ignoreNextPopstate = true;
          window.history.back();
          window.setTimeout(() => {
            ignoreNextPopstate = false;
          }, 80);
        }
      }, 0);
    };
  }, [open, titleId]);

  function handlePointerDown(clientY: number) {
    dragStartYRef.current = clientY;
  }

  function handlePointerMove(clientY: number) {
    if (dragStartYRef.current === null) return;
    const delta = clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    } else if (delta < -40) {
      setExpanded(true);
      setDragOffsetY(0);
    }
  }

  function handlePointerEnd() {
    if (dragOffsetY > 90) {
      onClose();
    }
    dragStartYRef.current = null;
    setDragOffsetY(0);
  }

  const maxSheetHeightPx = viewportBox
    ? Math.max(240, Math.floor(viewportBox.height * 0.92))
    : null;
  const isMobileViewport = viewportBox ? viewportBox.width < 840 : true;
  const shouldExpand = (expanded || size === 'full') && isMobileViewport;
  const minSheetHeightPx =
    shouldExpand && maxSheetHeightPx
      ? Math.floor(maxSheetHeightPx * 0.82)
      : undefined;

  const sheetTree = (
    <AnimatePresence>
      {open ? (
        <m.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          style={
            viewportBox
              ? {
                  top: `${viewportBox.top}px`,
                  height: `${viewportBox.height}px`,
                  bottom: 'auto',
                }
              : undefined
          }
          className="fixed inset-x-0 top-0 bottom-0 z-[var(--z-sheet)] flex items-end justify-center bg-[#061121]/65 p-0 min-[840px]:items-center min-[840px]:p-4 print:hidden"
          data-sheet role="dialog"
          aria-modal="true"
          aria-labelledby={hideHeader ? undefined : titleId}
          aria-label={hideHeader ? title : undefined}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <m.div
            ref={containerRef}
            tabIndex={-1}
            initial={reduceMotion ? false : { y: 36, opacity: 0.92 }}
            animate={{ y: dragOffsetY, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 35 }}
            style={{
              maxHeight: maxSheetHeightPx ? `${maxSheetHeightPx}px` : '92dvh',
              ...(minSheetHeightPx ? { minHeight: `${minSheetHeightPx}px` } : {}),
            }}
            className={`relative flex w-full flex-col overflow-hidden rounded-t-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)] focus:outline-none min-[840px]:rounded-[var(--radius-lg)] ${MAX_WIDTH_CLASS[size]}`}
          >
            {hideHeader ? (
              <div
                onTouchStart={(e) => handlePointerDown(e.touches[0].clientY)}
                onTouchMove={(e) => handlePointerMove(e.touches[0].clientY)}
                onTouchEnd={handlePointerEnd}
                className="relative z-10 flex shrink-0 touch-none items-center justify-center pt-2 select-none min-[840px]:hidden"
              >
                <div className="h-1.5 w-11 rounded-full bg-[var(--border-strong)]" />
              </div>
            ) : (
              /* Swipeable drag handle (swipe up to expand, down to close) + pinned header */
              <div
                onTouchStart={(e) => handlePointerDown(e.touches[0].clientY)}
                onTouchMove={(e) => handlePointerMove(e.touches[0].clientY)}
                onTouchEnd={handlePointerEnd}
                className="shrink-0 touch-none select-none border-b border-[var(--border)] px-[var(--space-5)] pt-2.5 pb-3"
              >
                <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--border-strong)] min-[840px]:hidden" />
                <div className="flex items-center justify-between gap-3">
                  <h2
                    id={titleId}
                    className="min-w-0 break-words text-[clamp(0.9375rem,3.8vw,1.125rem)] leading-snug font-bold text-[var(--text)]"
                  >
                    {title}
                  </h2>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={t.common.close}
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition-transform active:scale-[0.98] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]"
                  >
                    <Icon name="x" size={20} />
                  </button>
                </div>
              </div>
            )}

            <div
              ref={bodyRef}
              style={{ WebkitOverflowScrolling: 'touch' }}
              className={`sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-[var(--space-4)] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-[var(--space-5)] ${
                hideHeader ? 'pt-2 sm:pt-4' : 'pt-[var(--space-4)]'
              }`}
            >
              {children}
            </div>
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') {
    return sheetTree;
  }

  return createPortal(sheetTree, document.body);
}
