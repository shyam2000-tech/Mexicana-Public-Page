import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Info, X } from 'lucide-react';
import { useToast, type ToastVariant } from '../../context/ToastContext';

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') {
    return <Check className="h-3.5 w-3.5 shrink-0 text-[#E64C36]" aria-hidden="true" />;
  }
  if (variant === 'error') {
    return (
      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#E64C36]" aria-hidden="true" />
    );
  }
  return <Info className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" aria-hidden="true" />;
}

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-md border border-[#292929] bg-[#181818]/95 px-3.5 py-2.5 text-xs font-medium text-[#F5F3EC] shadow-lg backdrop-blur-md"
          >
            <ToastIcon variant={toast.variant} />
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#737373] transition-colors hover:bg-[#242424] hover:text-[#F5F3EC] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
