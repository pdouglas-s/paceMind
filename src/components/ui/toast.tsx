"use client";

import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from "react";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface ShowToastInput {
  title: string;
  message?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (input: ShowToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function getToastStyles(variant: ToastVariant) {
  switch (variant) {
    case "success":
      return "border-emerald-700 bg-emerald-950/90 text-emerald-100";
    case "error":
      return "border-red-700 bg-red-950/90 text-red-100";
    default:
      return "border-zinc-700 bg-zinc-900/95 text-zinc-100";
  }
}

function getDefaultDurationMs(variant: ToastVariant) {
  switch (variant) {
    case "success":
      return 3200;
    case "error":
      return 7000;
    default:
      return 4500;
  }
}

function sanitizeToastMessage(message: string) {
  const normalized = message.replace(/\s+/g, " ").trim();

  const isLikelyTechnicalDump =
    normalized.length > 220 ||
    /https?:\/\//i.test(normalized) ||
    /googleapis|googlegenerativeai|stack|trace|quota exceeded|too many requests/i.test(normalized);

  if (isLikelyTechnicalDump) {
    return "Não foi possível concluir a ação agora. Tente novamente em instantes.";
  }

  return normalized;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, variant = "info", durationMs }: ShowToastInput) => {
      const id = crypto.randomUUID();
      const resolvedDurationMs = durationMs ?? getDefaultDurationMs(variant);
      const sanitizedMessage = message ? sanitizeToastMessage(message) : undefined;

      setToasts((current) => [...current, { id, title, message: sanitizedMessage, variant }]);

      window.setTimeout(() => {
        removeToast(id);
      }, resolvedDurationMs);
    },
    [removeToast],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 shadow-lg backdrop-blur ${getToastStyles(
              toast.variant,
            )}`}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.message ? (
                  <p className="mt-1 text-sm opacity-90 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {toast.message}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                className="rounded p-1 text-xs opacity-80 transition-opacity hover:opacity-100"
                onClick={() => removeToast(toast.id)}
                aria-label="Fechar notificação"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast precisa ser usado dentro de ToastProvider.");
  }

  return context;
}
