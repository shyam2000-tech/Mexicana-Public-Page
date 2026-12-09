import { Expand, Layers, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import type { Post } from '../../types';
import {
  formatDuration,
  formatMemoryDate,
  getMediaPreviewUrl,
  getPostMediaSummary,
} from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface PostCardProps {
  post: Post;
}

export function PostCard({ post }: PostCardProps) {
  const { openViewer } = useMediaViewer();
  const { totalMedia, hasMultiple, hasVideo, primaryMedia } =
    getPostMediaSummary(post);
  const dateLabel = formatMemoryDate(post.memoryDate);
  const previewSrc = primaryMedia ? getMediaPreviewUrl(primaryMedia, 900) : '';
  const isRoadTripAsset = previewSrc.includes('mexicana_road_trip');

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
      })),
      initialIndex: 0,
      triggerElement,
    });
  };

  return (
    <article className="group flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-md border border-[#292929]/70 bg-[#181818]">
        <Link
          to={`/feed/${post.id}`}
          className="block focus-visible:outline-2 focus-visible:outline-[#E64C36]"
        >
          <MediaContainer
            src={previewSrc}
            alt={primaryMedia?.altText ?? post.caption}
            aspectClass="aspect-[4/3]"
            width={900}
            focalPoint={primaryMedia?.focalPoint ?? 'center center'}
            hoverZoom
            trimEdge={isRoadTripAsset}
          />
        </Link>

        {/* Quick-view full-screen viewer trigger (opens MediaViewer directly from Home, Member, Album, Related posts) */}
        <button
          type="button"
          onClick={(e) => handleOpenViewer(e.currentTarget)}
          aria-label={`Open full-screen viewer for memory from ${dateLabel}`}
          className="absolute bottom-2.5 right-2.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded bg-[#101010]/78 text-[#F5F3EC] backdrop-blur-xs transition-all hover:bg-[#101010] md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 cursor-pointer"
        >
          <Expand className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {/* Subtle media type indicators */}
        {(hasMultiple || hasVideo) ? (
          <div className="pointer-events-none absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {hasVideo ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-2 py-1 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums">
                <Play className="h-3 w-3 fill-[#F5F3EC] text-[#F5F3EC]" aria-hidden="true" />
                <span>
                  {primaryMedia?.duration
                    ? formatDuration(primaryMedia.duration)
                    : 'Video'}
                </span>
              </span>
            ) : null}

            {hasMultiple ? (
              <span className="inline-flex items-center gap-1 rounded bg-[#101010]/80 px-2 py-1 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums">
                <Layers className="h-3 w-3 text-[#F5F3EC]" aria-hidden="true" />
                <span>{totalMedia}</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <Link
        to={`/feed/${post.id}`}
        className="space-y-1.5 rounded px-0.5 focus-visible:outline-2 focus-visible:outline-[#E64C36]"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
          <time dateTime={post.memoryDate}>{dateLabel}</time>
          {post.location ? (
            <>
              <span aria-hidden="true" className="text-[#525252]">
                ·
              </span>
              <span className="truncate font-sans text-xs text-[#A3A3A3]">
                {post.location}
              </span>
            </>
          ) : null}
        </div>

        <p className="line-clamp-2 text-sm leading-relaxed text-[#F5F3EC]/90 transition-colors duration-150 group-hover:text-[#F5F3EC]">
          {post.caption}
        </p>
      </Link>
    </article>
  );
}
