import { useCallback, useMemo, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react';
import type { ViewerMediaItem } from '../../context/MediaViewerContext';
import { useMediaCarousel } from '../../hooks/useMediaCarousel';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import type { MediaItem } from '../../types';
import { getMediaPreviewUrl } from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';
import { VideoPlayer } from './VideoPlayer';

interface MediaCarouselProps {
  media: MediaItem[];
  variant?: 'feed' | 'detail';
  fallbackAlt: string;
  postId?: string;
  caption?: string;
  memoryDate?: string;
  location?: string | null;
  albumTitle?: string | null;
}

function getCarouselAspectClass(
  primary: MediaItem,
  variant: 'feed' | 'detail'
): string {
  const ratio =
    primary.width && primary.height ? primary.width / primary.height : 4 / 3;
  if (ratio < 0.85) {
    return variant === 'detail' ? 'aspect-[3/4]' : 'aspect-[4/5] lg:aspect-[5/4]';
  }
  if (ratio <= 1.15) {
    return 'aspect-square';
  }
  if (ratio >= 1.65) {
    return 'aspect-[16/10] sm:aspect-[16/9]';
  }
  return 'aspect-[4/3]';
}

export function MediaCarousel({
  media,
  variant = 'feed',
  fallbackAlt,
  postId,
  caption,
  memoryDate,
  location,
  albumTitle,
}: MediaCarouselProps) {
  const { openViewer } = useMediaViewer();

  const sorted = useMemo(
    () => [...media].sort((a, b) => a.order - b.order),
    [media]
  );

  const total = sorted.length;
  const hasMultiple = total > 1;

  const {
    activeIndex,
    dragOffsetX,
    isDragging,
    canPrev,
    canNext,
    preloadSet,
    goTo,
    goPrev,
    goNext,
    touchHandlers,
  } = useMediaCarousel({ total });

  const viewerItems: ViewerMediaItem[] = useMemo(
    () =>
      sorted.map((item) => ({
        id: `${postId ?? 'media'}-${item.id}`,
        media: item,
        caption: caption ?? fallbackAlt,
        memoryDate,
        location,
        postId,
        albumTitle,
      })),
    [sorted, postId, caption, fallbackAlt, memoryDate, location, albumTitle]
  );

  const handleOpenFullscreen = useCallback(
    (index: number, triggerElement?: HTMLElement | null) => {
      openViewer({
        items: viewerItems,
        initialIndex: index,
        triggerElement,
      });
    },
    [openViewer, viewerItems]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasMultiple) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  if (total === 0) return null;

  const primary = sorted[0];
  const aspectClass = getCarouselAspectClass(primary, variant);
  const primaryRatio =
    primary.width && primary.height ? primary.width / primary.height : 4 / 3;

  return (
    <div
      role="region"
      aria-roledescription={hasMultiple ? 'carousel' : undefined}
      aria-label={hasMultiple ? `Memory media (${total} items)` : undefined}
      tabIndex={hasMultiple ? 0 : undefined}
      onKeyDown={handleKeyDown}
      className="group/carousel relative select-none focus-visible:outline-2 focus-visible:outline-[#E64C36] rounded-md"
    >
      {/* Fixed-ratio viewport prevents layout shift across slides */}
      <div
        className={`relative w-full overflow-hidden rounded-md border border-[#292929]/70 bg-[#121212] touch-pan-y ${aspectClass}`}
        {...touchHandlers}
      >
        <div
          className="flex h-full w-full will-change-transform"
          style={{
            transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetX}px), 0, 0)`,
            transition: isDragging
              ? 'none'
              : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {sorted.map((item, idx) => {
            const shouldLoad = preloadSet.has(idx);
            const isSlideActive = idx === activeIndex;
            const previewSrc = getMediaPreviewUrl(
              item,
              variant === 'detail' ? 1400 : 1000
            );
            const isRoadTrip = previewSrc.includes('mexicana_road_trip');
            const itemRatio =
              item.width && item.height ? item.width / item.height : 4 / 3;
            const differsStrongly =
              hasMultiple && Math.abs(itemRatio - primaryRatio) > 0.35;

            return (
              <div
                key={item.id}
                aria-hidden={!isSlideActive}
                className="relative h-full w-full shrink-0 bg-[#121212]"
              >
                {item.resourceType === 'video' ? (
                  <VideoPlayer
                    item={item}
                    alt={item.altText || fallbackAlt}
                    aspectClass="h-full w-full"
                    isActive={isSlideActive}
                    fit={differsStrongly ? 'contain' : 'cover'}
                    onOpenFullscreen={() => handleOpenFullscreen(idx)}
                  />
                ) : shouldLoad ? (
                  <button
                    type="button"
                    onClick={(e) => handleOpenFullscreen(idx, e.currentTarget)}
                    aria-label={`Open full-screen photo ${
                      hasMultiple ? `${idx + 1} of ${total}: ` : ''
                    }${item.altText || fallbackAlt}`}
                    className="group/photo relative block h-full w-full cursor-zoom-in focus-visible:outline-none"
                  >
                    <MediaContainer
                      src={previewSrc}
                      alt={item.altText || fallbackAlt}
                      aspectClass="h-full w-full"
                      width={variant === 'detail' ? 1400 : 1000}
                      priority={variant === 'detail' && idx === 0}
                      focalPoint={item.focalPoint ?? 'center center'}
                      trimEdge={!differsStrongly && isRoadTrip}
                      imgClassName={
                        differsStrongly
                          ? '!object-contain bg-[#101010]'
                          : 'transition-transform duration-500 ease-out group-hover/photo:scale-[1.02]'
                      }
                    />
                  </button>
                ) : (
                  <div
                    className="h-full w-full bg-[#161616]"
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Top-right position indicator (only when multiple media exist) + subtle expand icon */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
          {hasMultiple ? (
            <span
              aria-live="polite"
              className="rounded bg-[#101010]/80 px-2 py-1 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums"
            >
              {activeIndex + 1} / {total}
            </span>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenFullscreen(activeIndex, e.currentTarget);
            }}
            aria-label="Open full-screen media viewer"
            className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded bg-[#101010]/75 text-[#F5F3EC]/90 backdrop-blur-xs transition-colors hover:bg-[#101010] hover:text-[#F5F3EC] md:opacity-0 md:group-hover/carousel:opacity-100 md:focus-visible:opacity-100 cursor-pointer"
          >
            <Expand className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop Prev / Next controls (hidden on single-media posts) */}
        {hasMultiple ? (
          <>
            {canPrev ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous media"
                className="absolute top-1/2 left-2.5 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#F5F3EC]/15 bg-[#101010]/75 text-[#F5F3EC] backdrop-blur-xs transition-all hover:bg-[#101010] focus-visible:opacity-100 md:inline-flex md:opacity-0 md:group-hover/carousel:opacity-100 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}

            {canNext ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next media"
                className="absolute top-1/2 right-2.5 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#F5F3EC]/15 bg-[#101010]/75 text-[#F5F3EC] backdrop-blur-xs transition-all hover:bg-[#101010] focus-visible:opacity-100 md:inline-flex md:opacity-0 md:group-hover/carousel:opacity-100 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      {/* Pagination dots (hidden on single-media posts) */}
      {hasMultiple ? (
        <div
          className="mt-2.5 flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Choose slide"
        >
          {sorted.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`View item ${idx + 1} of ${total}`}
                onClick={() => goTo(idx)}
                className="inline-flex h-6 min-w-[20px] items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E64C36] rounded"
              >
                <span
                  className={[
                    'block rounded-full transition-all duration-200',
                    active
                      ? 'h-1.5 w-5 bg-[#E64C36]'
                      : 'h-1.5 w-1.5 bg-[#525252] hover:bg-[#A3A3A3]',
                  ].join(' ')}
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
