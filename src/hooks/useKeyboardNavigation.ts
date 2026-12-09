import { useEffect } from 'react';

interface KeyboardNavigationOptions {
  enabled: boolean;
  onEscape?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetZoom?: () => void;
}

export function useKeyboardNavigation({
  enabled,
  onEscape,
  onPrev,
  onNext,
  onZoomIn,
  onZoomOut,
  onResetZoom,
}: KeyboardNavigationOptions) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onEscape) {
        event.preventDefault();
        onEscape();
        return;
      }
      if (event.key === 'ArrowLeft' && onPrev) {
        event.preventDefault();
        onPrev();
        return;
      }
      if (event.key === 'ArrowRight' && onNext) {
        event.preventDefault();
        onNext();
        return;
      }
      if ((event.key === '+' || event.key === '=') && onZoomIn) {
        event.preventDefault();
        onZoomIn();
        return;
      }
      if (event.key === '-' && onZoomOut) {
        event.preventDefault();
        onZoomOut();
        return;
      }
      if (event.key === '0' && onResetZoom) {
        event.preventDefault();
        onResetZoom();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onEscape, onPrev, onNext, onZoomIn, onZoomOut, onResetZoom]);
}
