import { CheckCircle2, Info, AlertTriangle, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types/voter';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
              ? AlertTriangle
              : toast.tone === 'error'
                ? XCircle
                : Info;

        const toneClasses =
          toast.tone === 'success'
            ? 'border-emerald-200 text-emerald-950 bg-white/95'
            : toast.tone === 'warning'
              ? 'border-amber-200 text-amber-950 bg-white/95'
              : toast.tone === 'error'
                ? 'border-rose-200 text-rose-950 bg-white/95'
                : 'border-slate-200 text-slate-900 bg-white/95';

        const iconColor =
          toast.tone === 'success'
            ? 'text-emerald-600'
            : toast.tone === 'warning'
              ? 'text-amber-600'
              : toast.tone === 'error'
                ? 'text-rose-600'
                : 'text-blue-600';

        return (
          <button
            key={toast.id}
            type="button"
            onClick={() => onDismiss(toast.id)}
            className={`pointer-events-auto w-full text-left flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg glass-surface transition-transform duration-150 active:scale-[0.99] ${toneClasses}`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
            <span className="text-sm font-medium leading-snug">{toast.text}</span>
          </button>
        );
      })}
    </div>
  );
}
