"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type AlertKind = "success" | "error" | "info";

type ToastOptions = {
  kind: AlertKind;
  title: string;
  message?: string;
  duration?: number;
};

type ConfirmationOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
};

type Toast = ToastOptions & { id: number };

type AppAlertsValue = {
  notify: (options: ToastOptions) => void;
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
};

const AppAlertsContext = createContext<AppAlertsValue | null>(null);

const toastStyles: Record<AlertKind, string> = {
  success: "border-emerald-200 bg-white text-emerald-950",
  error: "border-rose-200 bg-white text-rose-950",
  info: "border-sky-200 bg-white text-sky-950",
};

const toastIconStyles: Record<AlertKind, string> = {
  success: "bg-emerald-100 text-emerald-800",
  error: "bg-rose-100 text-rose-800",
  info: "bg-sky-100 text-sky-800",
};

const toastIcons: Record<AlertKind, string> = {
  success: "✓",
  error: "!",
  info: "i",
};

export function AppAlertsProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmation, setConfirmation] = useState<ConfirmationOptions | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const nextIdRef = useRef(0);
  const timersRef = useRef(new Map<number, number>());
  const confirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback((options: ToastOptions) => {
    const id = ++nextIdRef.current;
    const duration = Number.isFinite(options.duration) ? Math.max(1000, options.duration ?? 5000) : 5000;
    setToasts((current) => [...current, { ...options, id }]);
    timersRef.current.set(
      id,
      window.setTimeout(() => dismissToast(id), duration)
    );
  }, [dismissToast]);

  const confirm = useCallback((options: ConfirmationOptions) => {
    return new Promise<boolean>((resolve) => {
      if (confirmResolverRef.current) {
        resolve(false);
        return;
      }
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      confirmResolverRef.current = resolve;
      setConfirmation(options);
    });
  }, []);

  const finishConfirmation = useCallback((confirmed: boolean) => {
    confirmResolverRef.current?.(confirmed);
    confirmResolverRef.current = null;
    setConfirmation(null);
    const returnFocus = returnFocusRef.current;
    returnFocusRef.current = null;
    window.setTimeout(() => returnFocus?.focus(), 0);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (confirmation) {
      if (dialog && !dialog.open) dialog.showModal();
      cancelButtonRef.current?.focus();
    } else if (dialog?.open) {
      dialog.close();
    }
  }, [confirmation]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      confirmResolverRef.current?.(false);
    };
  }, []);

  return (
    <AppAlertsContext.Provider value={{ notify, confirm }}>
      {children}
      <div
        role="region"
        aria-label="Notificaciones"
        className="pointer-events-none fixed inset-x-4 z-[100] mx-auto flex max-w-md flex-col gap-3 sm:inset-x-auto sm:right-6"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 1rem)" }}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl shadow-slate-950/10 ${toastStyles[toast.kind]}`}
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black ${toastIconStyles[toast.kind]}`}
            >
              {toastIcons[toast.kind]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{toast.title}</p>
              {toast.message ? <p className="mt-0.5 text-sm leading-5 text-slate-600">{toast.message}</p> : null}
            </div>
            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={() => dismissToast(toast.id)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="app-confirm-title"
        aria-describedby="app-confirm-message"
        onCancel={(event) => {
          event.preventDefault();
          finishConfirmation(false);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm"
      >
        {confirmation ? (
          <div className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg font-black ${
                  confirmation.tone === "danger"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                !
              </span>
              <div>
                <h2 id="app-confirm-title" className="text-lg font-black tracking-tight sm:text-xl">
                  {confirmation.title}
                </h2>
                <p id="app-confirm-message" className="mt-2 text-sm leading-6 text-slate-600">
                  {confirmation.message}
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                ref={cancelButtonRef}
                type="button"
                onClick={() => finishConfirmation(false)}
                className="min-h-11 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {confirmation.cancelLabel ?? "Cancelar"}
              </button>
              <button
                type="button"
                onClick={() => finishConfirmation(true)}
                className={`min-h-11 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition ${
                  confirmation.tone === "danger"
                    ? "bg-rose-700 hover:bg-rose-800"
                    : "bg-slate-950 hover:bg-sky-950"
                }`}
              >
                {confirmation.confirmLabel ?? "Confirmar"}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </AppAlertsContext.Provider>
  );
}

export function useAppAlerts() {
  const context = useContext(AppAlertsContext);
  if (!context) {
    throw new Error("useAppAlerts debe utilizarse dentro de AppAlertsProvider.");
  }
  return context;
}
