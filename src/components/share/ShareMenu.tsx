import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, ExternalLink, MessageCircle, Share2 } from 'lucide-react';

interface ShareMenuProps {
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
 * Compact desktop share popover anchored to the post's Share button.
 */
export function ShareMenu({
  open,
  onClose,
  shareUrl,
  whatsappUrl,
  facebookUrl,
  canNativeShare,
  onCopy,
  onNativeShare,
}: ShareMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          ref={menuRef}
          role="dialog"
          aria-label="Share post options"
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="absolute right-0 z-30 mt-2 w-64 rounded-md border border-[#292929] bg-[#181818] p-2 shadow-xl"
        >
          <p className="truncate border-b border-[#292929]/70 px-2.5 pt-1 pb-2 font-mono text-[10px] text-[#737373]">
            {shareUrl}
          </p>

          <div className="mt-1 space-y-0.5">
            {canNativeShare ? (
              <button
                type="button"
                onClick={async () => {
                  onClose();
                  await onNativeShare();
                }}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#222222] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5 text-[#E64C36]" aria-hidden="true" />
                <span>Share via device...</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={async () => {
                await onCopy();
                onClose();
              }}
              className="flex min-h-[38px] w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#222222] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-[#A3A3A3]" aria-hidden="true" />
              <span>Copy post link</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex min-h-[38px] w-full items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#222222]"
            >
              <span className="inline-flex items-center gap-2.5">
                <MessageCircle
                  className="h-3.5 w-3.5 text-[#A3A3A3]"
                  aria-hidden="true"
                />
                <span>Share on WhatsApp</span>
              </span>
              <ExternalLink className="h-3 w-3 text-[#666666]" aria-hidden="true" />
            </a>

            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex min-h-[38px] w-full items-center justify-between rounded px-2.5 py-2 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#222222]"
            >
              <span className="inline-flex items-center gap-2.5">
                <ExternalLink
                  className="h-3.5 w-3.5 text-[#A3A3A3]"
                  aria-hidden="true"
                />
                <span>Share on Facebook</span>
              </span>
              <ExternalLink className="h-3 w-3 text-[#666666]" aria-hidden="true" />
            </a>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
