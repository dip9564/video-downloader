import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../stores/useToastStore';

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-20 z-50 flex flex-col items-center gap-2 px-4"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.variant === 'success'
              ? CheckCircle2
              : toast.variant === 'error'
                ? AlertCircle
                : Info;
          const borderBarClass =
            toast.variant === 'success'
              ? 'border-l-success'
              : toast.variant === 'error'
                ? 'border-l-error'
                : toast.variant === 'warning'
                  ? 'border-l-warning'
                  : 'border-l-accent';
          const iconColorClass =
            toast.variant === 'success'
              ? 'text-success'
              : toast.variant === 'error'
                ? 'text-error'
                : toast.variant === 'warning'
                  ? 'text-warning'
                  : 'text-accent';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`pointer-events-auto surface-card flex w-full max-w-sm items-center gap-3 border-l-[3px] px-4 py-3 ${borderBarClass}`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${iconColorClass}`} />
              <p className="flex-1 text-sm font-medium text-ink">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="flex h-9 w-9 items-center justify-center rounded-chip text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
