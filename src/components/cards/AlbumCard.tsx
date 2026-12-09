import { Link } from 'react-router-dom';
import type { Album } from '../../types';
import { formatDateRange } from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface AlbumCardProps {
  album: Album;
  showDescription?: boolean;
}

export function AlbumCard({ album, showDescription = false }: AlbumCardProps) {
  const dateLabel = formatDateRange(album.startDate, album.endDate);
  const coverSrc = album.coverMedia?.secureUrl ?? '';
  const isRoadTripAsset = coverSrc.includes('mexicana_road_trip');

  return (
    <article className="group">
      <Link
        to={`/albums/${album.slug}`}
        className="relative block overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818] focus-visible:outline-2 focus-visible:outline-[#E64C36]"
      >
        {coverSrc ? (
          <MediaContainer
            src={coverSrc}
            alt={album.coverMedia?.altText ?? `${album.title} album cover`}
            aspectClass="aspect-[3/4] sm:aspect-[4/5]"
            width={800}
            focalPoint={album.coverMedia?.focalPoint ?? 'center center'}
            hoverZoom
            trimEdge={isRoadTripAsset}
          />
        ) : (
          <div
            className="aspect-[3/4] sm:aspect-[4/5] w-full bg-[radial-gradient(circle_at_top_right,_rgba(230,76,54,0.12),_#181818_68%)]"
            aria-hidden="true"
          />
        )}

        {/* Measured readability scrim */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101010]/94 via-[#101010]/35 to-transparent"
          aria-hidden="true"
        />

        <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
          <h3 className="font-display text-base font-bold leading-snug text-[#F5F3EC] transition-colors duration-150 group-hover:text-[#E64C36] sm:text-lg">
            {album.title}
          </h3>
          {showDescription && album.description ? (
            <p className="mt-1 hidden line-clamp-2 text-xs leading-relaxed text-[#F5F3EC]/75 sm:block">
              {album.description}
            </p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
            <span>
              {album.mediaCount} {album.mediaCount === 1 ? 'item' : 'items'}
            </span>
            {dateLabel ? (
              <>
                <span aria-hidden="true" className="text-[#525252]">
                  ·
                </span>
                <span>{dateLabel}</span>
              </>
            ) : null}
          </div>
        </div>
      </Link>
    </article>
  );
}
