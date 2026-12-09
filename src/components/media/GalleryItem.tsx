import { Play } from 'lucide-react';
import type { GalleryMediaEntry } from '../../types';
import {
  formatDuration,
  formatMemoryDate,
  getMediaPreviewUrl,
} from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface GalleryItemProps {
  entry: GalleryMediaEntry;
  showAlbumLabel?: boolean;
  onSelect: (triggerElement: HTMLElement) => void;
}

function getMasonryAspect(width: number, height: number): string {
  const ratio = width && height ? width / height : 4 / 3;
  if (ratio < 0.85) return 'aspect-[3/4]';
  if (ratio <= 1.15) return 'aspect-square';
  if (ratio >= 1.65) return 'aspect-[16/10]';
  return 'aspect-[4/3]';
}

export function GalleryItem({
  entry,
  showAlbumLabel = true,
  onSelect,
}: GalleryItemProps) {
  const { media } = entry;
  const previewSrc = getMediaPreviewUrl(media, 800);
  const isVideo = media.resourceType === 'video';
  const isRoadTrip = previewSrc.includes('mexicana_road_trip');

  return (
    <article className="mb-3 break-inside-avoid sm:mb-4">
      <button
        type="button"
        onClick={(e) => onSelect(e.currentTarget)}
        aria-label={`Open full-screen ${isVideo ? 'video' : 'photo'}: ${
          media.altText || entry.postCaption
        }`}
        className="group relative block w-full overflow-hidden rounded-md border border-[#292929]/70 bg-[#181818] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E64C36]"
      >
        <MediaContainer
          src={previewSrc}
          alt={media.altText || entry.postCaption}
          aspectClass={getMasonryAspect(media.width, media.height)}
          width={800}
          focalPoint={media.focalPoint ?? 'center center'}
          hoverZoom
          trimEdge={isRoadTrip}
        />

        {/* Always-visible minimal video badge */}
        {isVideo ? (
          <span className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-[#101010]/80 px-1.5 py-1 font-mono text-[10px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums">
            <Play className="h-2.5 w-2.5 fill-[#F5F3EC]" aria-hidden="true" />
            <span>{media.duration ? formatDuration(media.duration) : 'Video'}</span>
          </span>
        ) : null}

        {/* Subtle desktop hover metadata overlay */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-[#101010]/90 via-[#101010]/45 to-transparent p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100 md:block"
          aria-hidden="true"
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            {showAlbumLabel && entry.albumTitle ? (
              <span className="truncate font-medium text-[#F5F3EC]">
                {entry.albumTitle}
              </span>
            ) : (
              <span className="truncate font-medium text-[#F5F3EC]">
                {entry.location ?? 'MEXICANA'}
              </span>
            )}
            <span className="shrink-0 font-mono text-[10px] text-[#A3A3A3] tabular-nums">
              {formatMemoryDate(entry.memoryDate, 'monthYear')}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
