import { CheckCircle2, CircleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message, isError = false) => {
      if (!message) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast({ message: String(message), error: Boolean(isError), id: Date.now() });
      timerRef.current = setTimeout(() => setToast(null), 3400);
    },
    []
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div id="toast" className="toast-host" aria-live="polite" aria-atomic="true">
        {toast ? (
          <div
            key={toast.id}
            className={`toast${toast.error ? ' error' : ' success'}`}
            role="status"
          >
            <span className="toast-icon" aria-hidden>
              {toast.error ? (
                <CircleAlert size={18} strokeWidth={2.2} />
              ) : (
                <CheckCircle2 size={18} strokeWidth={2.2} />
              )}
            </span>
            <p className="toast-message">{toast.message}</p>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              <X size={16} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
    };
  }
  return ctx;
}
