// Small "Client added" / "Changes saved" notes in the bottom corner.
// Only for successes: errors stay next to the thing that failed.
//
// Any component calls `const showToast = useToast()` and then showToast("...").
// The messages live in one place (ToastProvider), so they show up the same way
// on every page and survive navigating to another page.

import { createContext, type ReactNode, useCallback, useContext, useState } from "react";

const TOAST_MS = 3000;

const ToastContext = createContext<(message: string) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);

  const showToast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), TOAST_MS);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {/* Always in the page, so screen readers announce each new message (aria-live). */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:items-end"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className="flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg motion-safe:animate-fade-in"
          >
            <span aria-hidden="true" className="text-emerald-300">✓</span>
            {toast.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
