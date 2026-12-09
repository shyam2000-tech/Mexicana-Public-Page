import { Layers, Play } from 'lucide-react';
import type { MediaItem } from '../../types';
import { formatDuration, getMediaPreviewUrl } from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface PostMediaProps {
  media: MediaItem[];
  variant?: 'feed' | 'detail';
  fallbackAlt: string;
}

function getAspectClass(item: MediaItem, variant: 'feed' | 'detail'): string {
  const ratio = item.width && item.height ? item.width / item.height : 4 / 3;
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

export function PostMedia({
  media,
  variant = 'feed',
  fallbackAlt,
}: PostMediaProps) {
  const sorted = [...media].sort((a, b) => a.order - b.order);
  if (sorted.length === 0) return null;

  const primary = sorted[0];
  const hasMultiple = sorted.length > 1;
  const videoCount = sorted.filter((m) => m.resourceType === 'video').length;
  const photoCount = sorted.length - videoCount;

  // Detail view renders all attached media cleanly without hiding secondary frames
  if (variant === 'detail') {
    return (
      <div className="space-y-4">
        {sorted.map((item, idx) => {
          const previewSrc = getMediaPreviewUrl(item, 1400);
          const isRoadTrip = previewSrc.includes('mexicana_road_trip');
          const isVideo = item.resourceType === 'video';

          return (
            <figure
              key={item.id}
              className="relative overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818]"
            >
              <MediaContainer
                src={previewSrc}
                alt={item.altText || fallbackAlt}
                aspectClass={getAspectClass(item, 'detail')}
                width={1400}
                priority={idx === 0}
                focalPoint={item.focalPoint ?? 'center center'}
                trimEdge={isRoadTrip}
              />

              {isVideo ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#101010]/20">
                  <div className="flex items-center gap-2 rounded-md border border-[#F5F3EC]/20 bg-[#101010]/80 px-3.5 py-2 text-xs font-medium text-[#F5F3EC] backdrop-blur-xs">
                    <Play
                      className="h-4 w-4 fill-[#F5F3EC] text-[#F5F3EC]"
                      aria-hidden="true"
                    />
                    <span className="font-mono tabular-nums">
                      {item.duration ? formatDuration(item.duration) : 'Video'}
                    </span>
                  </div>
                </div>
              ) : null}

              {hasMultiple ? (
                <figcaption className="absolute right-3 bottom-3 rounded bg-[#101010]/80 px-2 py-0.5 font-mono text-[11px] text-[#F5F3EC]/90 backdrop-blur-xs tabular-nums">
                  {idx + 1} / {sorted.length}
                </figcaption>
              ) : null}
            </figure>
          );
        })}
      </div>
    );
  }

  // Feed card presentation: primary frame + subtle secondary indicators (prepared for Step 4 carousel)
  const previewSrc = getMediaPreviewUrl(primary, 1000);
  const isRoadTrip = previewSrc.includes('mexicana_road_trip');
  const isPrimaryVideo = primary.resourceType === 'video';
  const secondaryThumbs = sorted.slice(1, 4);

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-md border border-[#292929]/70 bg-[#181818]">
        <MediaContainer
          src={previewSrc}
          alt={primary.altText || fallbackAlt}
          aspectClass={getAspectClass(primary, 'feed')}
          width={1000}
          focalPoint={primary.focalPoint ?? 'center center'}
          hoverZoom
          trimEdge={isRoadTrip}
        />

        {isPrimaryVideo ? (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#101010]/15"
            aria-hidden="true"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#F5F3EC]/25 bg-[#101010]/75 text-[#F5F3EC] backdrop-blur-xs transition-transform duration-200 group-hover:scale-105">
              <Play className="ml-0.5 h-4 w-4 fill-[#F5F3EC]" />
            </span>
          </div>
        ) : null}

        {(hasMultiple || videoCount > 0) ? (
          <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {isPrimaryVideo && primary.duration ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-2 py-1 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums">
                <Play className="h-3 w-3 fill-[#F5F3EC]" aria-hidden="true" />
                <span>{formatDuration(primary.duration)}</span>
              </span>
            ) : null}

            {hasMultiple ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-2 py-1 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums">
                <Layers className="h-3 w-3" aria-hidden="true" />
                <span>
                  {photoCount > 0 && videoCount > 0
                    ? `${photoCount}P · ${videoCount}V`
                    : `${sorted.length}`}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Compact preview strip for 3+ item posts */}
      {secondaryThumbs.length >= 2 ? (
        <div
          className={`grid gap-1.5 ${
            secondaryThumbs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          }`}
          aria-hidden="true"
        >
          {secondaryThumbs.map((thumb, idx) => {
            const thumbSrc = getMediaPreviewUrl(thumb, 400);
            const isExtraCount = idx === 2 && sorted.length > 4;
            return (
              <div
                key={thumb.id}
                className="relative overflow-hidden rounded border border-[#292929]/70 bg-[#181818]"
              >
                <MediaContainer
                  src={thumbSrc}
                  alt=""
                  aspectClass="aspect-[4/3]"
                  width={400}
                  trimEdge={thumbSrc.includes('mexicana_road_trip')}
                />
                {thumb.resourceType === 'video' ? (
                  <span className="absolute right-1.5 bottom-1.5 rounded bg-[#101010]/80 p-1 text-[#F5F3EC]">
                    <Play className="h-2.5 w-2.5 fill-[#F5F3EC]" />
                  </span>
                ) : null}
                {isExtraCount ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#101010]/70 font-mono text-xs font-medium text-[#F5F3EC] tabular-nums">
                    +{sorted.length - 4}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
