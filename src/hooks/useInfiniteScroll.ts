import { useEffect, useRef } from 'react';

interface UseInfiniteScrollOptions {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
  enabled?: boolean;
}

/**
 * Triggers incremental pagination via IntersectionObserver when the sentinel
 * approaches the viewport, with strict guards against duplicate fetches.
 */
export function useInfiniteScroll({
  hasMore,
  isLoading,
  onLoadMore,
  rootMargin = '280px 0px',
  enabled = true,
}: UseInfiniteScrollOptions) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    inFlightRef.current = isLoading;
  }, [isLoading]);

  useEffect(() => {
    if (!enabled || !hasMore || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const target = sentinelRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !inFlightRef.current) {
          inFlightRef.current = true;
          onLoadMore();
        }
      },
      { rootMargin, threshold: 0.01 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [enabled, hasMore, onLoadMore, rootMargin]);

  return { sentinelRef };
}
