import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}

interface ToastContextType {
  showToast: (toast: Omit<Toast, 'id'>) => void;
  showSuccess: (title: string, message?: string) => void;
  showError: (title: string, message?: string) => void;
  showWarning: (title: string, message?: string) => void;
  showInfo: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Date.now().toString() + Math.random().toString(36);
    setToasts(prev => [...prev, { ...toast, id }]);
    
    // Auto remove after a few seconds
    setTimeout(() => removeToast(id), 3500);
  }, [removeToast]);

  // Notices that used the browser's alert() appear as in-app toasts instead
  useEffect(() => {
    const original = window.alert;
    window.alert = (message?: unknown) => {
      const text = String(message ?? '').trim();
      const first = text.split(/\r?\n/)[0];
      showToast({ type: /fail|error|could not|unable|invalid|denied/i.test(text) ? 'error' : 'info', title: first.slice(0, 120), message: text.slice(first.length).trim() || undefined });
    };
    return () => {
      window.alert = original;
    };
  }, [showToast]);

  const showSuccess = useCallback((title: string, message?: string) => {
    showToast({ type: 'success', title, message });
  }, [showToast]);

  const showError = useCallback((title: string, message?: string) => {
    showToast({ type: 'error', title, message });
  }, [showToast]);

  const showWarning = useCallback((title: string, message?: string) => {
    showToast({ type: 'warning', title, message });
  }, [showToast]);

  const showInfo = useCallback((title: string, message?: string) => {
    showToast({ type: 'info', title, message });
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError, showWarning, showInfo }}>
      {children}
      
      {/* Toasts — bottom centre, above the mobile bar, easy to reach and read */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[9999] flex flex-col items-center gap-2 px-4 lg:bottom-8" aria-live="polite">
        {toasts.map((toast) => {
          return (
            <div key={toast.id} className={`pointer-events-auto flex w-auto max-w-xs animate-rise-in items-center gap-2 rounded-full px-4 py-2 text-maroon-900 shadow-soft ring-1 ${toast.type === 'error' ? 'bg-rose-50 ring-rose-300' : 'bg-brand-50 ring-brand-300'}`}>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold leading-snug">{toast.title}</p>
                {toast.message && <p className="text-[11px] leading-snug text-[#6B5D58]">{toast.message}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
