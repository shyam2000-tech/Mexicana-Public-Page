import { useCallback, useMemo } from 'react';
import { useToast } from '../context/ToastContext';
import {
  buildFacebookShareUrl,
  buildSharePayload,
  buildWhatsAppShareUrl,
  isAbortError,
} from '../utils/share';

interface UseShareOptions {
  postId: string;
  caption: string;
  brandName?: string;
}

export function useShare({
  postId,
  caption,
  brandName = 'MEXICANA',
}: UseShareOptions) {
  const { showToast } = useToast();

  const payload = useMemo(
    () => buildSharePayload({ postId, caption, brandName }),
    [postId, caption, brandName]
  );

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const whatsappUrl = useMemo(() => buildWhatsAppShareUrl(payload), [payload]);
  const facebookUrl = useMemo(() => buildFacebookShareUrl(payload), [payload]);

  const copyLink = useCallback(async (): Promise<boolean> => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(payload.url);
        showToast('Link copied', 'success');
        return true;
      } catch {
        // Fall through to textarea copy fallback (e.g. iframe Clipboard API restriction)
      }
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = payload.url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);

      if (copied) {
        showToast('Link copied', 'success');
        return true;
      }

      showToast('Unable to copy link', 'error');
      return false;
    } catch {
      showToast('Unable to copy link', 'error');
      return false;
    }
  }, [payload.url, showToast]);

  const triggerNativeShare = useCallback(async (): Promise<boolean> => {
    if (!canNativeShare) {
      showToast('Native sharing is unavailable on this device', 'info');
      return false;
    }

    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return true;
    } catch (error) {
      // Do not show an error when the visitor intentionally cancels sharing
      if (isAbortError(error)) {
        return false;
      }
      showToast('Sharing unavailable right now', 'error');
      return false;
    }
  }, [canNativeShare, payload, showToast]);

  return {
    payload,
    canNativeShare,
    whatsappUrl,
    facebookUrl,
    copyLink,
    triggerNativeShare,
  };
}
