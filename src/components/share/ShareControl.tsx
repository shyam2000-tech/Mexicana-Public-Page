import { useCallback, useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useShare } from '../../hooks/useShare';
import { ShareBottomSheet } from './ShareBottomSheet';
import { ShareMenu } from './ShareMenu';

interface ShareControlProps {
  postId: string;
  caption: string;
  brandName?: string;
  variant?: 'icon' | 'button';
  ariaLabel?: string;
}

/**
 * Unified Share control:
 * - On mobile with Web Share API support: triggers native device share sheet.
 * - On mobile without Web Share API: opens compact ShareBottomSheet.
 * - On desktop: opens compact ShareMenu popover.
 */
export function ShareControl({
  postId,
  caption,
  brandName = 'MEXICANA',
  variant = 'icon',
  ariaLabel = 'Share post',
}: ShareControlProps) {
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const { pathname } = useLocation();

  const {
    payload,
    canNativeShare,
    whatsappUrl,
    facebookUrl,
    copyLink,
    triggerNativeShare,
  } = useShare({ postId, caption, brandName });

  useEffect(() => {
    setDesktopOpen(false);
    setMobileSheetOpen(false);
  }, [pathname]);

  const handleClick = useCallback(async () => {
    const isMobileViewport =
      typeof window !== 'undefined' && window.innerWidth < 768;

    if (isMobileViewport) {
      if (canNativeShare) {
        await triggerNativeShare();
      } else {
        setMobileSheetOpen(true);
      }
      return;
    }

    setDesktopOpen((prev) => !prev);
  }, [canNativeShare, triggerNativeShare]);

  return (
    <div className="relative">
      {variant === 'button' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-expanded={desktopOpen || mobileSheetOpen}
          aria-haspopup="dialog"
          aria-label={ariaLabel}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3.5 py-2 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020] cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5 text-[#A3A3A3]" aria-hidden="true" />
          <span>Share</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-expanded={desktopOpen || mobileSheetOpen}
          aria-haspopup="dialog"
          aria-label={ariaLabel}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] cursor-pointer"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      <ShareMenu
        open={desktopOpen}
        onClose={() => setDesktopOpen(false)}
        shareUrl={payload.url}
        whatsappUrl={whatsappUrl}
        facebookUrl={facebookUrl}
        canNativeShare={canNativeShare}
        onCopy={copyLink}
        onNativeShare={triggerNativeShare}
      />

      <ShareBottomSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        shareUrl={payload.url}
        whatsappUrl={whatsappUrl}
        facebookUrl={facebookUrl}
        canNativeShare={canNativeShare}
        onCopy={copyLink}
        onNativeShare={triggerNativeShare}
      />
    </div>
  );
}
