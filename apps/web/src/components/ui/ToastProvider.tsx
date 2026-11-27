"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info";

export interface ToastInput {
  variant?: ToastVariant;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  variant: ToastVariant;
  title?: string;
  message: string;
}

export interface ToastApi {
  toast: (input: ToastInput) => string;
  success: (message: string, title?: string) => string;
  error: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
  dismiss: (id: string) => void;
}

const DEFAULT_DURATION_MS = 4200;
const MAX_VISIBLE_TOASTS = 4;

const noopToastApi: ToastApi = {
  toast: () => "",
  success: () => "",
  error: () => "",
  info: () => "",
  dismiss: () => undefined,
};

const ToastContext = createContext<ToastApi>(noopToastApi);

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    container: string;
    iconWrap: string;
    icon: typeof CheckCircle2;
  }
> = {
  success: {
    container: "border-primary/35 bg-card",
    iconWrap: "bg-accent text-primary",
    icon: CheckCircle2,
  },
  error: {
    container: "border-destructive/45 bg-card",
    iconWrap: "bg-destructive/10 text-destructive",
    icon: AlertCircle,
  },
  info: {
    container: "border-border bg-card",
    iconWrap: "bg-secondary text-foreground",
    icon: Info,
  },
};

/**
 * Application-wide toast notification provider and viewport stack.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const dismiss = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const toast = useCallback(
    (input: ToastInput): string => {
      const id = `pf-toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const variant = input.variant ?? "info";
      const durationMs = input.durationMs ?? DEFAULT_DURATION_MS;

      setToasts((prev) => {
        const next = [
          ...prev,
          {
            id,
            variant,
            title: input.title,
            message: input.message,
          },
        ];
        return next.slice(-MAX_VISIBLE_TOASTS);
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          dismiss(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      success: (message, title) => toast({ variant: "success", message, title }),
      error: (message, title) => toast({ variant: "error", message, title }),
      info: (message, title) => toast({ variant: "info", message, title }),
      dismiss,
    }),
    [dismiss, toast],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifications"
          className="pointer-events-none fixed bottom-4 right-4 z-60 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
        >
          {toasts.map((item) => {
            const style = VARIANT_STYLES[item.variant];
            const Icon = style.icon;
            return (
              <div
                key={item.id}
                role="status"
                className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-xl ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-2 duration-150 ${style.container}`}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${style.iconWrap}`}
                >
                  <Icon className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  {item.title && (
                    <p className="font-heading text-xs font-bold text-foreground">
                      {item.title}
                    </p>
                  )}
                  <p className="text-xs leading-relaxed text-foreground">
                    {item.message}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(item.id)}
                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}
