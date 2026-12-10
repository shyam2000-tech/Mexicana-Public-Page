import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
  type WheelEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link } from '@/src/lib/router';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import { useKeyboardNavigation } from '../../hooks/useKeyboardNavigation';
import { useScrollLock } from '../../hooks/useScrollLock';
import {
  clampPan,
  clampZoom,
  getPreloadIndices,
} from '../../utils/interactive';
import { formatMemoryDate, getMediaPreviewUrl } from '../../utils/media';
import { MediaErrorFallback } from '../ui/MediaErrorFallback';
import { VideoPlayer } from './VideoPlayer';

export function MediaViewer() {
  const { isOpen, items, currentIndex, closeViewer, step } = useMediaViewer();
  useScrollLock(isOpen);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [swipeDownY, setSwipeDownY] = useState(0);
  const [swipeX, setSwipeX] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgAttempt, setImgAttempt] = useState(0);

  // Pointer drag state (desktop mouse pan when zoomed)
  const pointerDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  // Touch gesture state (pinch / pan / horizontal swipe / swipe-down close)
  const touchRef = useRef<{
    mode: 'none' | 'pan' | 'pinch' | 'swipe-x' | 'swipe-y';
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    startPinchDist: number;
    startZoom: number;
    lastTapTime: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
    startPinchDist: 0,
    startZoom: 1,
    lastTapTime: 0,
  });

  const current = items[currentIndex] ?? null;
  const total = items.length;
  const hasMultiple = total > 1;
  const canPrev = currentIndex > 0;
  const canNext = currentIndex < total - 1;
  const isImage = current?.media.resourceType === 'image';

  const resetTransform = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSwipeDownY(0);
    setSwipeX(0);
  }, []);

  // Reset zoom/pan and image error state when changing slide or opening
  useEffect(() => {
    resetTransform();
    setImgFailed(false);
    setImgAttempt(0);
  }, [currentIndex, isOpen, resetTransform]);

  // Focus dialog close button cleanly when opened
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  // Focus trap inside modal dialog for keyboard accessibility
  useEffect(() => {
    if (!isOpen) return;
    const handleTabTrap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleTabTrap);
    return () => window.removeEventListener('keydown', handleTabTrap);
  }, [isOpen]);

  // Preload only current +/- 1 image items while open
  useEffect(() => {
    if (!isOpen || total <= 1) return;
    const indices = getPreloadIndices(currentIndex, total, 1);
    const images: HTMLImageElement[] = [];
    for (const idx of indices) {
      if (idx === currentIndex) continue;
      const entry = items[idx];
      if (entry && entry.media.resourceType === 'image') {
        const img = new Image();
        img.src = getMediaPreviewUrl(entry.media, 1600);
        images.push(img);
      }
    }
    return () => {
      images.length = 0;
    };
  }, [isOpen, currentIndex, items, total]);

  const applyZoom = useCallback((nextScale: number) => {
    const clamped = clampZoom(nextScale, 1, 3);
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    } else {
      const rect = stageRef.current?.getBoundingClientRect();
      setPan((prev) =>
        clampPan(prev, clamped, {
          width: rect?.width ?? 900,
          height: rect?.height ?? 650,
        })
      );
    }
  }, []);

  const handleZoomIn = useCallback(() => {
    if (!isImage) return;
    applyZoom(zoom >= 2.5 ? 3 : Number((zoom + 0.75).toFixed(2)));
  }, [isImage, zoom, applyZoom]);

  const handleZoomOut = useCallback(() => {
    if (!isImage) return;
    applyZoom(zoom <= 1.5 ? 1 : Number((zoom - 0.75).toFixed(2)));
  }, [isImage, zoom, applyZoom]);

  useKeyboardNavigation({
    enabled: isOpen,
    onEscape: closeViewer,
    onPrev: canPrev ? () => step(-1) : undefined,
    onNext: canNext ? () => step(1) : undefined,
    onZoomIn: isImage ? handleZoomIn : undefined,
    onZoomOut: isImage ? handleZoomOut : undefined,
    onResetZoom: isImage ? resetTransform : undefined,
  });

  // Desktop wheel zoom
  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!isImage) return;
    if (Math.abs(event.deltaY) < 4) return;
    const delta = event.deltaY < 0 ? 0.35 : -0.35;
    applyZoom(zoom + delta);
  };

  // Desktop mouse drag-to-pan when zoomed
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch' || !isImage || zoom <= 1) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = pointerDragRef.current;
    if (!drag.active) return;
    const rect = stageRef.current?.getBoundingClientRect();
    const next = clampPan(
      {
        x: drag.originX + (event.clientX - drag.startX),
        y: drag.originY + (event.clientY - drag.startY),
      },
      zoom,
      { width: rect?.width ?? 900, height: rect?.height ?? 650 }
    );
    setPan(next);
  };

  const handlePointerUp = () => {
    pointerDragRef.current.active = false;
  };

  // Touch gestures: pinch-to-zoom, double-tap zoom, drag-to-pan, swipe left/right, swipe-down close
  const getTouchDistance = (touches: TouchEvent['touches']) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2 && isImage) {
      touchRef.current.mode = 'pinch';
      touchRef.current.startPinchDist = getTouchDistance(event.touches);
      touchRef.current.startZoom = zoom;
      return;
    }

    if (event.touches.length === 1) {
      const touch = event.touches[0];
      const now = Date.now();
      const isDoubleTap = isImage && now - touchRef.current.lastTapTime < 280;
      touchRef.current.lastTapTime = isDoubleTap ? 0 : now;

      if (isDoubleTap) {
        if (zoom > 1) resetTransform();
        else applyZoom(2.2);
        touchRef.current.mode = 'none';
        return;
      }

      touchRef.current.startX = touch.clientX;
      touchRef.current.startY = touch.clientY;
      touchRef.current.originPanX = pan.x;
      touchRef.current.originPanY = pan.y;
      touchRef.current.mode = zoom > 1 && isImage ? 'pan' : 'none';
    }
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const state = touchRef.current;

    if (state.mode === 'pinch' && event.touches.length === 2 && isImage) {
      const dist = getTouchDistance(event.touches);
      if (state.startPinchDist > 0) {
        const nextScale = state.startZoom * (dist / state.startPinchDist);
        applyZoom(nextScale);
      }
      return;
    }

    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;

    if (state.mode === 'pan' && zoom > 1 && isImage) {
      const rect = stageRef.current?.getBoundingClientRect();
      setPan(
        clampPan(
          { x: state.originPanX + dx, y: state.originPanY + dy },
          zoom,
          { width: rect?.width ?? window.innerWidth, height: rect?.height ?? window.innerHeight }
        )
      );
      return;
    }

    // Only decide swipe-x vs swipe-y when NOT zoomed (prevents gesture conflict)
    if (zoom <= 1) {
      if (state.mode === 'none') {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        state.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe-x' : 'swipe-y';
      }

      if (state.mode === 'swipe-x' && hasMultiple) {
        setSwipeX(dx);
      } else if (state.mode === 'swipe-y' && dy > 0) {
        setSwipeDownY(dy);
      }
    }
  };

  const handleTouchEnd = () => {
    const state = touchRef.current;
    if (state.mode === 'swipe-x') {
      if (swipeX <= -54 && canNext) {
        step(1);
      } else if (swipeX >= 54 && canPrev) {
        step(-1);
      }
      setSwipeX(0);
    } else if (state.mode === 'swipe-y') {
      if (swipeDownY >= 92) {
        closeViewer();
      } else {
        setSwipeDownY(0);
      }
    }
    state.mode = 'none';
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && zoom <= 1) {
      closeViewer();
    }
  };

  const backdropOpacity =
    swipeDownY <= 0 ? 1 : Math.max(0.35, 1 - swipeDownY / 300);

  return (
    <AnimatePresence>
      {isOpen && current ? (
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen media viewer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[65] flex flex-col bg-[#080808] text-[#F5F3EC] pt-safe pb-safe"
          style={{ backgroundColor: `rgba(8, 8, 8, ${backdropOpacity})` }}
        >
          {/* Minimal Top Control Bar */}
          <div className="relative z-20 flex items-center justify-between gap-3 px-3 py-2.5 sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-3">
              {hasMultiple ? (
                <span
                  aria-live="polite"
                  className="font-mono text-xs font-medium text-[#F5F3EC]/90 tabular-nums"
                >
                  {currentIndex + 1} / {total}
                </span>
              ) : (
                <span className="font-display text-xs font-bold tracking-wider text-[#F5F3EC]/80">
                  MEXICANA
                </span>
              )}

              {current.postId ? (
                <Link
                  to={`/feed/${current.postId}`}
                  onClick={closeViewer}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-[#A3A3A3] transition-colors hover:bg-[#1E1E1E] hover:text-[#F5F3EC]"
                >
                  <span>View Post</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              {isImage ? (
                <div className="hidden items-center gap-1 rounded-md border border-[#292929] bg-[#141414]/90 p-0.5 sm:inline-flex">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={zoom <= 1}
                    aria-label="Zoom out"
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-[#F5F3EC] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[40px] text-center font-mono text-[11px] text-[#F5F3EC]/90 tabular-nums">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={zoom >= 3}
                    aria-label="Zoom in"
                    className="inline-flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-[#F5F3EC] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {zoom > 1 ? (
                    <button
                      type="button"
                      onClick={resetTransform}
                      aria-label="Reset zoom"
                      className="inline-flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#222222] hover:text-[#F5F3EC] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeViewer}
                aria-label="Close media viewer"
                className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#292929]/80 bg-[#141414]/90 text-[#F5F3EC] transition-colors hover:bg-[#222222] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Center Media Stage */}
          <div
            ref={stageRef}
            onClick={handleBackdropClick}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="relative flex flex-1 items-center justify-center overflow-hidden px-3 sm:px-14 touch-none select-none"
          >
            {/* Desktop Previous / Next Buttons */}
            {hasMultiple && canPrev ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
                aria-label="Previous media"
                className="absolute left-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-[#292929] bg-[#141414]/85 text-[#F5F3EC] backdrop-blur-xs transition-colors hover:bg-[#222222] sm:inline-flex cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}

            {hasMultiple && canNext ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
                aria-label="Next media"
                className="absolute right-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-[#292929] bg-[#141414]/85 text-[#F5F3EC] backdrop-blur-xs transition-colors hover:bg-[#222222] sm:inline-flex cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}

            <motion.div
              key={current.id}
              initial={{ opacity: 0.4, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex max-h-full max-w-full items-center justify-center"
              style={{
                transform: `translate3d(${swipeX}px, ${swipeDownY}px, 0)`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {current.media.resourceType === 'video' ? (
                <div className="w-[min(92vw,960px)] max-h-[74dvh] overflow-hidden rounded-md bg-[#0E0E0E]">
                  <VideoPlayer
                    item={current.media}
                    alt={current.media.altText || current.caption || 'MEXICANA video'}
                    aspectClass="aspect-video max-h-[74dvh] w-full"
                    fit="contain"
                    isActive={isOpen}
                  />
                </div>
              ) : imgFailed ? (
                <div className="h-[320px] w-[min(88vw,460px)] overflow-hidden rounded-md border border-[#292929]">
                  <MediaErrorFallback
                    kind="image"
                    label="Photograph could not be loaded."
                    onRetry={() => {
                      setImgFailed(false);
                      setImgAttempt((prev) => prev + 1);
                    }}
                  />
                </div>
              ) : (
                <div className="overflow-hidden rounded-sm">
                  <img
                    key={`${current.id}-${imgAttempt}`}
                    src={getMediaPreviewUrl(current.media, 1800)}
                    alt={current.media.altText || current.caption || 'MEXICANA memory'}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() => setImgFailed(true)}
                    onDoubleClick={() => {
                      if (zoom > 1) resetTransform();
                      else applyZoom(2.2);
                    }}
                    style={{
                      transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${
                        current.media.secureUrl.includes('mexicana_road_trip')
                          ? zoom * 1.05
                          : zoom
                      })`,
                      transition: pointerDragRef.current.active
                        ? 'none'
                        : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                    className={[
                      'max-h-[76dvh] max-w-[94vw] sm:max-w-[84vw] w-auto h-auto object-contain will-change-transform',
                      zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in',
                    ].join(' ')}
                  />
                </div>
              )}
            </motion.div>
          </div>

          {/* Optional Minimal Caption & Date Footer */}
          {current.caption || current.memoryDate ? (
            <div className="relative z-20 mx-auto w-full max-w-2xl px-4 pt-2 pb-3 text-center sm:px-6 sm:pb-5">
              {current.caption ? (
                <p className="line-clamp-2 text-xs leading-relaxed text-[#F5F3EC]/90 sm:text-sm">
                  {current.caption}
                </p>
              ) : null}
              {(current.memoryDate || current.location) ? (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-[11px] text-[#A3A3A3]">
                  {current.memoryDate ? (
                    <time
                      dateTime={current.memoryDate}
                      className="font-mono tabular-nums"
                    >
                      {formatMemoryDate(current.memoryDate)}
                    </time>
                  ) : null}
                  {current.memoryDate && current.location ? (
                    <span aria-hidden="true" className="text-[#525252]">
                      ·
                    </span>
                  ) : null}
                  {current.location ? <span>{current.location}</span> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
