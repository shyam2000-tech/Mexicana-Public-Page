import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, ExternalLink, MessageCircle, Share2, X } from 'lucide-react';
import { useScrollLock } from '../../hooks/useScrollLock';

interface ShareBottomSheetProps {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  whatsappUrl: string;
  facebookUrl: string;
  canNativeShare: boolean;
  onCopy: () => Promise<boolean>;
  onNativeShare: () => Promise<boolean>;
}

/**
 * Compact mobile bottom sheet fallback when native Web Share API is unavailable.
 */
export function ShareBottomSheet({
  open,
  onClose,
  shareUrl,
  whatsappUrl,
  facebookUrl,
  canNativeShare,
  onCopy,
  onNativeShare,
}: ShareBottomSheetProps) {
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[60] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Share post"
        >
          <motion.button
            type="button"
            aria-label="Close share sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-[#292929] bg-[#181818] px-4 pt-3 pb-safe"
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[#383838]" />

            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0 pr-3">
                <p className="font-display text-sm font-semibold text-[#F5F3EC]">
                  Share Memory
                </p>
                <p className="truncate font-mono text-[11px] text-[#737373]">
                  {shareUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share options"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#242424] hover:text-[#F5F3EC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="divide-y divide-[#292929]/70 pb-4">
              {canNativeShare ? (
                <button
                  type="button"
                  onClick={async () => {
                    onClose();
                    await onNativeShare();
                  }}
                  className="flex min-h-[52px] w-full items-center gap-3 py-3 text-left text-sm font-medium text-[#F5F3EC]"
                >
                  <Share2 className="h-4 w-4 text-[#E64C36]" aria-hidden="true" />
                  <span>Share via device...</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={async () => {
                  await onCopy();
                  onClose();
                }}
                className="flex min-h-[52px] w-full items-center gap-3 py-3 text-left text-sm font-medium text-[#F5F3EC]"
              >
                <Copy className="h-4 w-4 text-[#A3A3A3]" aria-hidden="true" />
                <span>Copy post link</span>
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="flex min-h-[52px] w-full items-center justify-between py-3 text-sm font-medium text-[#F5F3EC]"
              >
                <span className="inline-flex items-center gap-3">
                  <MessageCircle
                    className="h-4 w-4 text-[#A3A3A3]"
                    aria-hidden="true"
                  />
                  <span>Share on WhatsApp</span>
                </span>
                <ExternalLink
                  className="h-3.5 w-3.5 text-[#666666]"
                  aria-hidden="true"
                />
              </a>

              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="flex min-h-[52px] w-full items-center justify-between py-3 text-sm font-medium text-[#F5F3EC]"
              >
                <span className="inline-flex items-center gap-3">
                  <ExternalLink
                    className="h-4 w-4 text-[#A3A3A3]"
                    aria-hidden="true"
                  />
                  <span>Share on Facebook</span>
                </span>
                <ExternalLink
                  className="h-3.5 w-3.5 text-[#666666]"
                  aria-hidden="true"
                />
              </a>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
