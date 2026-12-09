import { FolderOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import type { Album, Member, Post } from '../../types';
import { formatMemoryDate } from '../../utils/media';
import { MediaCarousel } from '../media/MediaCarousel';
import { ShareControl } from '../share/ShareControl';

interface FeedPostCardProps {
  post: Post;
  membersById?: Map<string, Member>;
  albumsById?: Map<string, Album>;
}

export function FeedPostCard({
  post,
  membersById,
  albumsById,
}: FeedPostCardProps) {
  const { settings } = useSiteSettings();
  const taggedMembers = membersById
    ? post.taggedMemberIds
        .map((id) => membersById.get(id))
        .filter((m): m is Member => Boolean(m))
    : [];
  const album = post.albumId && albumsById ? albumsById.get(post.albumId) ?? null : null;
  const publishedLabel = formatMemoryDate(post.publishedAt ?? post.createdAt);
  const postPath = `/feed/${post.id}`;

  return (
    <article className="flex flex-col rounded-md border border-[#292929]/75 bg-[#141414]">
      {/* Compact MEXICANA Author Header */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/about"
            aria-label={settings.brandName}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#292929] bg-[#101010] font-display text-xs font-extrabold tracking-tight text-[#F5F3EC]"
          >
            M<span className="text-[#E64C36]">.</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold tracking-wide text-[#F5F3EC]">
                {settings.brandName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#A3A3A3]">
              <time
                dateTime={post.publishedAt ?? post.createdAt}
                className="font-mono tabular-nums"
              >
                {publishedLabel}
              </time>
              {post.location ? (
                <>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <span className="truncate">{post.location}</span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <ShareControl
          postId={post.id}
          caption={post.caption}
          brandName={settings.brandName}
          variant="icon"
          ariaLabel={`Share memory from ${publishedLabel}`}
        />
      </div>

      {/* Interactive Media Carousel (Swipe, Arrows, Video Player, Full-Screen Lightbox) */}
      <div className="px-2 sm:px-4">
        <MediaCarousel
          media={post.media}
          variant="feed"
          fallbackAlt={post.caption}
          postId={post.id}
          caption={post.caption}
          memoryDate={post.memoryDate}
          location={post.location}
          albumTitle={album?.title ?? null}
        />
      </div>

      {/* Caption, Tagged Members & Album Reference */}
      <div className="flex flex-1 flex-col justify-between gap-3 px-3.5 pt-3.5 pb-4 sm:px-4">
        <Link
          to={postPath}
          className="text-sm leading-relaxed text-[#F5F3EC]/92 transition-colors hover:text-[#F5F3EC]"
        >
          {post.caption}
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#292929]/60 pt-3 text-xs">
          {taggedMembers.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[#A3A3A3]">
              <span className="text-[#737373]">With</span>
              {taggedMembers.slice(0, 4).map((member, index) => (
                <span key={member.id} className="inline-flex items-center gap-1.5">
                  <Link
                    to={`/members/${member.slug}`}
                    className="font-medium text-[#F5F3EC]/85 transition-colors hover:text-[#E64C36]"
                  >
                    {member.nickname || member.fullName}
                  </Link>
                  {index < Math.min(taggedMembers.length, 4) - 1 ? (
                    <span aria-hidden="true" className="text-[#525252]">
                      ·
                    </span>
                  ) : null}
                </span>
              ))}
              {taggedMembers.length > 4 ? (
                <Link
                  to={postPath}
                  className="font-mono text-[11px] text-[#737373] hover:text-[#F5F3EC]"
                >
                  +{taggedMembers.length - 4}
                </Link>
              ) : null}
            </div>
          ) : (
            <span />
          )}

          {album ? (
            <Link
              to={`/albums/${album.slug}`}
              className="inline-flex items-center gap-1.5 text-[#A3A3A3] transition-colors hover:text-[#E64C36] whitespace-nowrap"
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{album.title}</span>
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
