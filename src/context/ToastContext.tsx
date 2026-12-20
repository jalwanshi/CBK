import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Icon } from '../components/Icon';

export type ToastTone = 'success' | 'info' | 'danger';

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const dismissToast = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (input: ToastInput) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const nextId = ++seqRef.current;
      setToast({ ...input, id: nextId });
      timerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.id === nextId ? null : cur));
      }, input.durationMs ?? 3800);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const value = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--bottomnav-height)+var(--bottomnav-safe-pb)+12px)] z-[var(--z-toast)] mx-auto flex max-w-md justify-center min-[840px]:bottom-6 print:hidden"
      >
        <AnimatePresence>
          {toast ? (
            <m.div
              key={toast.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[#0B1F3A] px-4 py-3 text-sm text-white shadow-[var(--shadow-lg)] dark:bg-[var(--surface-raised)]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    toast.tone === 'danger'
                      ? 'bg-red-500/20 text-red-300'
                      : toast.tone === 'info'
                        ? 'bg-[#D4A24C]/20 text-[#D4A24C]'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  <Icon
                    name={
                      toast.tone === 'danger'
                        ? 'alert'
                        : toast.tone === 'info'
                          ? 'sparkles'
                          : 'checkCircle'
                    }
                    size={18}
                  />
                </span>
                <span className="truncate font-medium">{toast.message}</span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {toast.actionLabel && toast.onAction ? (
                  <button
                    type="button"
                    onClick={() => {
                      const fn = toast.onAction;
                      dismissToast();
                      if (fn) void fn();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#D4A24C]/20 px-2.5 text-xs font-bold text-[#D4A24C] transition active:scale-[0.96]"
                  >
                    <Icon name="undo" size={16} />
                    <span>{toast.actionLabel}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Dismiss notification"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}

