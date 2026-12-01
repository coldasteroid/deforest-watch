import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export type ToastTone = 'info' | 'success' | 'error' | 'alert';

export type ToastInput = {
  message: string;
  tone?: ToastTone;
  /** Milliseconds before auto-dismiss. 0 keeps the toast until dismissed. */
  ttl?: number;
  /** Optional link rendered inside the toast. */
  action?: { label: string; onClick: () => void };
};

type Toast = ToastInput & { id: number };

/**
 * One toast host for the whole app.
 *
 * The map's live feed (spec §4.1: "toasts bottom-right on alert.created,
 * stack up to three, auto-dismiss after 8s") and the write confirmations on
 * Alerts/Regions/Settings were both unimplemented, and the `Toast` primitive
 * that existed rendered a single fixed-position element with no stacking, so
 * two at once would have overlapped exactly.
 */
const ToastContext = createContext<{ push: (toast: ToastInput) => void }>({ push: () => {} });

export const useToasts = () => useContext(ToastContext);

const MAX_VISIBLE = 3;

const tone: Record<ToastTone, { ring: string; icon: ReactNode }> = {
  info: { ring: 'border-l-4 border-l-[--info]', icon: <Info size={16} aria-hidden /> },
  success: { ring: 'border-l-4 border-l-[--verified]', icon: <Check size={16} aria-hidden /> },
  error: { ring: 'border-l-4 border-l-[--danger]', icon: <AlertTriangle size={16} aria-hidden /> },
  alert: { ring: 'border-l-4 border-l-[--alert]', icon: <AlertTriangle size={16} aria-hidden /> },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback((toast: ToastInput) => {
    const id = (nextId.current += 1);
    // Newest first, and never more than three on screen at once.
    setToasts((items) => [{ ...toast, id }, ...items].slice(0, MAX_VISIBLE));
    const ttl = toast.ttl ?? 8000;
    if (ttl > 0) {
      timers.current.set(id, window.setTimeout(() => dismiss(id), ttl));
    }
  }, [dismiss]);

  // Clear outstanding timers on unmount so a dismissed host leaves nothing behind.
  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* A single polite live region: one per toast would make them compete. */}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[1100] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
        role="status"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const look = tone[toast.tone ?? 'info'];
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-md border border-border bg-surface px-3 py-2.5 text-sm shadow-md motion-safe:animate-toast-in ${look.ring}`}
            >
              <span className="mt-0.5 shrink-0 text-muted">{look.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="break-words">{toast.message}</p>
                {toast.action && (
                  <button
                    type="button"
                    className="focus-ring mt-1 cursor-pointer font-medium text-[--info] underline"
                    onClick={() => {
                      toast.action?.onClick();
                      dismiss(toast.id);
                    }}
                  >
                    {toast.action.label}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="focus-ring shrink-0 cursor-pointer rounded p-0.5 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
