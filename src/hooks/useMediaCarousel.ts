import { useCallback, useMemo, useRef, useState, type TouchEvent } from 'react';
import { getPreloadIndices, getStepIndex } from '../utils/interactive';

interface UseMediaCarouselOptions {
  total: number;
  initialIndex?: number;
  onSlideChange?: (index: number) => void;
}

/**
 * Manages slide index, horizontal touch swipe with vertical scroll preservation,
 * and nearby slide preloading without heavy third-party carousel libraries.
 */
export function useMediaCarousel({
  total,
  initialIndex = 0,
  onSlideChange,
}: UseMediaCarouselOptions) {
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.min(Math.max(0, total - 1), Math.max(0, initialIndex))
  );
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const touchStartRef = useRef<{
    x: number;
    y: number;
    axis: 'horizontal' | 'vertical' | null;
  } | null>(null);

  const goTo = useCallback(
    (nextIndex: number) => {
      const clamped = Math.min(Math.max(0, total - 1), Math.max(0, nextIndex));
      setActiveIndex((prev) => {
        if (prev !== clamped) {
          onSlideChange?.(clamped);
        }
        return clamped;
      });
    },
    [total, onSlideChange]
  );

  const step = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => {
        const next = getStepIndex(prev, total, delta);
        if (next !== prev) {
          onSlideChange?.(next);
        }
        return next;
      });
    },
    [total, onSlideChange]
  );

  const onTouchStart = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      if (total <= 1 || event.touches.length !== 1) return;
      const touch = event.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, axis: null };
      setDragOffsetX(0);
    },
    [total]
  );

  const onTouchMove = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      const start = touchStartRef.current;
      if (!start || total <= 1 || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;

      if (!start.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        start.axis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      }

      if (start.axis === 'horizontal') {
        setIsDragging(true);
        // Apply light resistance at outer bounds
        const atStart = activeIndex === 0 && dx > 0;
        const atEnd = activeIndex === total - 1 && dx < 0;
        setDragOffsetX(atStart || atEnd ? dx * 0.25 : dx);
      }
    },
    [activeIndex, total]
  );

  const onTouchEnd = useCallback(() => {
    const start = touchStartRef.current;
    touchStartRef.current = null;

    if (start?.axis === 'horizontal') {
      const threshold = 48;
      if (dragOffsetX <= -threshold) {
        step(1);
      } else if (dragOffsetX >= threshold) {
        step(-1);
      }
    }

    setDragOffsetX(0);
    setIsDragging(false);
  }, [dragOffsetX, step]);

  const preloadSet = useMemo(
    () => new Set(getPreloadIndices(activeIndex, total, 1)),
    [activeIndex, total]
  );

  return {
    activeIndex,
    dragOffsetX,
    isDragging,
    canPrev: activeIndex > 0,
    canNext: activeIndex < total - 1,
    preloadSet,
    goTo,
    goPrev: () => step(-1),
    goNext: () => step(1),
    touchHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}
