import { FolderOpen, Layers, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import type { Album, Post } from '../../types';
import {
  formatDuration,
  formatMemoryDate,
  getMediaPreviewUrl,
  getPostMediaSummary,
} from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface TimelineItemProps {
  post: Post;
  album?: Album | null;
}

export function TimelineItem({ post, album = null }: TimelineItemProps) {
  const { openViewer } = useMediaViewer();
  const { totalMedia, hasMultiple, hasVideo, primaryMedia } =
    getPostMediaSummary(post);
  const dateLabel = formatMemoryDate(post.memoryDate);
  const previewSrc = primaryMedia ? getMediaPreviewUrl(primaryMedia, 900) : '';
  const isRoadTrip = previewSrc.includes('mexicana_road_trip');

  const handleOpenViewer = (triggerElement: HTMLElement) => {
    const sorted = [...post.media].sort((a, b) => a.order - b.order);
    openViewer({
      items: sorted.map((media) => ({
        id: `${post.id}-${media.id}`,
        media,
        caption: post.caption,
        memoryDate: post.memoryDate,
        location: post.location,
        postId: post.id,
        albumTitle: album?.title ?? null,
      })),
      initialIndex: 0,
      triggerElement,
    });
  };

  return (
    <article className="relative pl-6 md:grid md:grid-cols-[150px_1fr] md:gap-8 md:pl-0">
      {/* Mobile subtle vertical marker */}
      <span
        aria-hidden="true"
        className="absolute top-2 left-0 h-2 w-2 rounded-full bg-[#E64C36] md:hidden"
      />

      {/* Desktop left date column */}
      <div className="mb-2 md:mb-0 md:pt-1 md:text-right">
        <time
          dateTime={post.memoryDate}
          className="block font-mono text-xs font-medium text-[#F5F3EC] tabular-nums"
        >
          {dateLabel}
        </time>
        {post.location ? (
          <span className="mt-0.5 block text-xs text-[#A3A3A3]">
            {post.location}
          </span>
        ) : null}
      </div>

      {/* Content card with subtle desktop timeline line */}
      <div className="relative md:border-l md:border-[#292929] md:pl-8 md:pb-8">
        <span
          aria-hidden="true"
          className="absolute top-2 -left-[4.5px] hidden h-2 w-2 rounded-full bg-[#E64C36] md:block"
        />

        <div className="overflow-hidden rounded-md border border-[#292929]/80 bg-[#141414]">
          <div className="grid grid-cols-1 sm:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr]">
            <button
              type="button"
              onClick={(e) => handleOpenViewer(e.currentTarget)}
              aria-label={`Open full-screen media for memory from ${dateLabel}`}
              className="group relative block w-full overflow-hidden bg-[#181818] text-left cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#E64C36]"
            >
              <MediaContainer
                src={previewSrc}
                alt={primaryMedia?.altText ?? post.caption}
                aspectClass="aspect-[4/3] sm:h-full sm:aspect-auto sm:min-h-[170px]"
                width={700}
                focalPoint={primaryMedia?.focalPoint ?? 'center center'}
                hoverZoom
                trimEdge={isRoadTrip}
              />

              {(hasMultiple || hasVideo) ? (
                <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1">
                  {hasVideo ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-1.5 py-0.5 font-mono text-[10px] text-[#F5F3EC] tabular-nums">
                      <Play className="h-2.5 w-2.5 fill-[#F5F3EC]" aria-hidden="true" />
                      <span>
                        {primaryMedia?.duration
                          ? formatDuration(primaryMedia.duration)
                          : 'Video'}
                      </span>
                    </span>
                  ) : null}
                  {hasMultiple ? (
                    <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-1.5 py-0.5 font-mono text-[10px] text-[#F5F3EC] tabular-nums">
                      <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{totalMedia}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </button>

            <div className="flex flex-col justify-between gap-3 p-4">
              <Link
                to={`/feed/${post.id}`}
                className="text-sm leading-relaxed text-[#F5F3EC]/92 transition-colors hover:text-[#F5F3EC] sm:text-[15px]"
              >
                {post.caption}
              </Link>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#292929]/60 pt-2.5 text-xs">
                {album ? (
                  <Link
                    to={`/albums/${album.slug}`}
                    className="inline-flex items-center gap-1.5 text-[#A3A3A3] transition-colors hover:text-[#E64C36]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{album.title}</span>
                  </Link>
                ) : (
                  <span className="font-mono text-[11px] text-[#737373]">
                    Memory
                  </span>
                )}

                <Link
                  to={`/feed/${post.id}`}
                  className="font-medium text-[#F5F3EC] transition-colors hover:text-[#E64C36]"
                >
                  View Post
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
