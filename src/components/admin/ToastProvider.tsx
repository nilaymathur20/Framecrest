"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type ToastKind = "success" | "error" | "info";
type ToastAction = { label: string; onClick: () => boolean | void | Promise<boolean | void> };
type Toast = { id: string; message: string; kind: ToastKind; action?: ToastAction };
type ToastOptions = { kind?: ToastKind; duration?: number; action?: ToastAction };

const ToastCtx = createContext<{
  toast: (message: string, opts?: ToastOptions) => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const timeouts = useRef(new Map<string, number>());
  const running = useRef(new Set<string>());
  const [pending, setPending] = useState<string[]>([]);

  useEffect(() => {
    const timers = timeouts.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    window.clearTimeout(timeouts.current.get(id));
    timeouts.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, opts: ToastOptions = {}) => {
      const id = `t${++seq.current}`;
      setToasts((prev) => {
        const recentNotices = prev.filter((item) => !item.action).slice(-3).map((item) => item.id);
        return [...prev.filter((item) => item.action || recentNotices.includes(item.id)), { id, message, kind: opts.kind ?? "success", action: opts.action }];
      });
      timeouts.current.set(id, window.setTimeout(() => dismiss(id), opts.duration ?? 5000));
    },
    [dismiss],
  );

  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-[70] flex w-[min(92vw,20rem)] flex-col gap-2 sm:bottom-4 sm:left-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`admin-toast pointer-events-auto flex items-start gap-3 border border-white/15 bg-[#212121] px-4 py-3 text-sm text-white shadow-lg ${
              t.kind === "error" ? "border-[#e0a030]/60" : ""
            }`}
            role="status"
          >
            <span
              aria-hidden
              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                t.kind === "error" ? "bg-[#e0a030]" : t.kind === "info" ? "bg-white" : "bg-[#3ea66b]"
              }`}
            />
            <p className="flex-1 leading-snug text-white/90">{t.message}</p>
            {t.action && (
              <button
                type="button"
                disabled={pending.includes(t.id)}
                onClick={async () => {
                  if (!t.action || running.current.has(t.id)) return;
                  running.current.add(t.id);
                  setPending((current) => [...current, t.id]);
                  try {
                    if (await t.action.onClick() !== false) dismiss(t.id);
                  } catch {
                    toast("Could not complete the action. Try again.", { kind: "error" });
                  } finally {
                    running.current.delete(t.id);
                    setPending((current) => current.filter((id) => id !== t.id));
                  }
                }}
                className="min-h-11 shrink-0 text-[11px] uppercase tracking-[0.14em] text-[#ff3b30] hover:text-white"
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => dismiss(t.id)}
              className="min-h-11 min-w-11 shrink-0 text-white/65 hover:text-white"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}