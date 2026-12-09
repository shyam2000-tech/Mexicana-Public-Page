import { Loader2 } from 'lucide-react';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';
import { Button } from './Button';

interface LoadMoreProps {
  hasMore: boolean;
  isLoading: boolean;
  loadedCount: number;
  totalCount?: number;
  onLoadMore: () => void;
  buttonLabel?: string;
  endMessage?: string;
  autoLoad?: boolean;
}

/**
 * Combines automatic IntersectionObserver incremental loading with a reliable
 * Load More button fallback and a subtle end-of-collection indicator.
 */
export function LoadMore({
  hasMore,
  isLoading,
  loadedCount,
  totalCount,
  onLoadMore,
  buttonLabel = 'Load More',
  endMessage = 'You have reached the end.',
  autoLoad = true,
}: LoadMoreProps) {
  const { sentinelRef } = useInfiniteScroll({
    hasMore,
    isLoading,
    onLoadMore,
    enabled: autoLoad,
  });

  if (loadedCount === 0 && (totalCount === undefined || totalCount === 0)) {
    return null;
  }

  return (
    <div className="mt-10 flex flex-col items-center gap-2.5">
      {hasMore ? (
        <>
          <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />
          <Button
            variant="secondary"
            size="md"
            onClick={onLoadMore}
            disabled={isLoading}
          >
            {isLoading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Loading...</span>
              </span>
            ) : (
              buttonLabel
            )}
          </Button>
          <p className="font-mono text-[11px] text-[#737373] tabular-nums">
            {totalCount !== undefined
              ? `Showing ${loadedCount} of ${totalCount}`
              : `Showing ${loadedCount}`}
          </p>
        </>
      ) : (
        <p className="font-mono text-[11px] text-[#737373] tabular-nums">
          {endMessage} ({totalCount ?? loadedCount})
        </p>
      )}
    </div>
  );
}
