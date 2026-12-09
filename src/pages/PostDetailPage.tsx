import { useCallback, useEffect, useState } from 'react';
import { Calendar, FolderOpen, MapPin } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PostCard } from '../components/cards/PostCard';
import { MediaCarousel } from '../components/media/MediaCarousel';
import { ShareControl } from '../components/share/ShareControl';
import { BackNavigation } from '../components/ui/BackNavigation';
import { Button } from '../components/ui/Button';
import { DataErrorState } from '../components/ui/DataErrorState';
import { PageContainer } from '../components/ui/PageContainer';
import { SectionHeading } from '../components/ui/SectionHeading';
import { MediaSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchAlbumByIdOrSlug } from '../services/albumsService';
import { fetchMembersByIds } from '../services/membersService';
import { fetchPostById, fetchRelatedPosts } from '../services/postsService';
import type { Album, AppDataError, Member, Post } from '../types';
import { formatMemoryDate } from '../utils/media';
import { usePageSeo } from '../utils/seo';

export default function PostDetailPage() {
  const { postId = '' } = useParams();
  const { settings } = useSiteSettings();

  const [post, setPost] = useState<Post | null>(null);
  const [album, setAlbum] = useState<Album | null>(null);
  const [taggedMembers, setTaggedMembers] = useState<Member[]>([]);
  const [relatedPosts, setRelatedPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const loadPost = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPost(null);
    setAlbum(null);
    setTaggedMembers([]);
    setRelatedPosts([]);

    try {
      const found = await fetchPostById(postId);
      setPost(found);

      if (found) {
        const [resolvedAlbum, resolvedMembers, resolvedRelated] =
          await Promise.all([
            found.albumId ? fetchAlbumByIdOrSlug(found.albumId) : Promise.resolve(null),
            fetchMembersByIds(found.taggedMemberIds),
            fetchRelatedPosts(found, 3),
          ]);
        setAlbum(resolvedAlbum);
        setTaggedMembers(resolvedMembers);
        setRelatedPosts(resolvedRelated);
      }
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    void loadPost();
  }, [loadPost]);

  const firstPublicPreview =
    post?.media.find((m) => m.deliveryType !== 'authenticated' && m.resourceType === 'image')
      ?.secureUrl ??
    post?.media.find((m) => m.deliveryType !== 'authenticated' && m.thumbnailUrl)
      ?.thumbnailUrl ??
    null;

  usePageSeo({
    title: loading
      ? `Loading Memory — ${settings.brandName}`
      : post
      ? `${post.caption ? `${post.caption.slice(0, 52)} — ` : `Memory (${formatMemoryDate(post.memoryDate)}) — `}${settings.brandName}`
      : `Post Not Found — ${settings.brandName}`,
    description: post
      ? post.caption || `Shared memory from ${settings.brandName} (${formatMemoryDate(post.memoryDate)}).`
      : `Published memory on ${settings.brandName}.`,
    robots: !loading && !post ? 'noindex, follow' : 'index, follow',
    ogType: post ? 'article' : 'website',
    ogImage: firstPublicPreview,
  });

  if (loading) {
    return (
      <div className="pt-20 pb-16 md:pt-24 md:pb-24">
        <PageContainer>
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="h-6 w-28 animate-pulse rounded bg-[#181818]" />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
              <MediaSkeleton aspectClass="aspect-[4/3]" />
              <div className="h-72 animate-pulse rounded-md border border-[#292929]/70 bg-[#141414]" />
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (error) {
    return (
      <section className="flex min-h-[70dvh] items-center pt-20 pb-16 md:pt-28">
        <PageContainer>
          <div className="mx-auto max-w-lg">
            <DataErrorState error={error} onRetry={() => void loadPost()} />
          </div>
        </PageContainer>
      </section>
    );
  }

  if (!post) {
    return (
      <section className="flex min-h-[70dvh] items-center pt-20 pb-16 md:pt-28">
        <PageContainer>
          <div className="mx-auto max-w-lg rounded-md border border-[#292929] bg-[#181818] p-6 sm:p-8">
            <p className="font-mono text-xs text-[#E64C36]">404 · Not Found</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#F5F3EC]">
              Memory not found
            </h1>
            <p className="mt-2 text-sm text-[#A3A3A3]">
              This post may have been removed or the link is no longer available.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button to="/feed" variant="primary" size="sm">
                Back to Feed
              </Button>
              <Button to="/" variant="secondary" size="sm">
                Go Home
              </Button>
            </div>
          </div>
        </PageContainer>
      </section>
    );
  }

  const memoryDateLabel = formatMemoryDate(post.memoryDate);
  const publishedDateLabel = formatMemoryDate(post.publishedAt ?? post.createdAt);

  return (
    <article className="pt-20 pb-16 md:pt-24 md:pb-24">
      <PageContainer>
        <div className="mx-auto max-w-5xl">
          <div className="mb-5 flex items-center justify-between gap-4">
            <BackNavigation to="/feed" label="Back to Feed" />

            <ShareControl
              postId={post.id}
              caption={post.caption}
              brandName={settings.brandName}
              variant="button"
              ariaLabel="Share this post"
            />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            {/* Left: Interactive Carousel + Full-Screen Viewer */}
            <div>
              <MediaCarousel
                key={post.id}
                media={post.media}
                variant="detail"
                fallbackAlt={post.caption}
                postId={post.id}
                caption={post.caption}
                memoryDate={post.memoryDate}
                location={post.location}
                albumTitle={album?.title ?? null}
              />
            </div>

            {/* Right: Editorial Details Rail */}
            <aside className="space-y-6 rounded-md border border-[#292929]/80 bg-[#141414] p-5 lg:sticky lg:top-24">
              {/* Author */}
              <div className="flex items-center gap-2.5 border-b border-[#292929]/70 pb-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#292929] bg-[#101010] font-display text-xs font-extrabold text-[#F5F3EC]">
                  M<span className="text-[#E64C36]">.</span>
                </div>
                <div>
                  <p className="font-display text-sm font-bold tracking-wide text-[#F5F3EC]">
                    {settings.brandName}
                  </p>
                  <p className="font-mono text-[11px] text-[#A3A3A3] tabular-nums">
                    Published {publishedDateLabel}
                  </p>
                </div>
              </div>

              {/* Caption */}
              <div className="space-y-2">
                <h1 className="sr-only">Memory from {memoryDateLabel}</h1>
                <p className="text-[15px] leading-relaxed text-[#F5F3EC]">
                  {post.caption}
                </p>
              </div>

              {/* Structured Metadata */}
              <dl className="space-y-3 border-t border-[#292929]/70 pt-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-[#A3A3A3]">
                    <Calendar className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
                    <span>Memory Date</span>
                  </dt>
                  <dd className="font-mono text-[#F5F3EC] tabular-nums">
                    <time dateTime={post.memoryDate}>{memoryDateLabel}</time>
                  </dd>
                </div>

                {post.location ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-[#A3A3A3]">
                      <MapPin className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
                      <span>Location</span>
                    </dt>
                    <dd className="text-right text-[#F5F3EC]">{post.location}</dd>
                  </div>
                ) : null}

                {album ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-[#A3A3A3]">
                      <FolderOpen className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
                      <span>Album</span>
                    </dt>
                    <dd className="text-right">
                      <Link
                        to={`/albums/${album.slug}`}
                        className="font-medium text-[#E64C36] hover:underline"
                      >
                        {album.title}
                      </Link>
                    </dd>
                  </div>
                ) : null}
              </dl>

              {/* Tagged Members */}
              {taggedMembers.length > 0 ? (
                <div className="space-y-2.5 border-t border-[#292929]/70 pt-4">
                  <p className="text-xs font-medium text-[#A3A3A3]">
                    In this memory
                  </p>
                  <ul className="flex flex-wrap gap-x-3 gap-y-2 text-sm">
                    {taggedMembers.map((member) => (
                      <li key={member.id}>
                        <Link
                          to={`/members/${member.slug}`}
                          className="text-[#F5F3EC] transition-colors hover:text-[#E64C36]"
                        >
                          {member.fullName}
                          {member.nickname ? (
                            <span className="ml-1 text-xs text-[#737373]">
                              ({member.nickname})
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </aside>
          </div>

          {/* Related Memories */}
          {relatedPosts.length > 0 ? (
            <section
              aria-labelledby="related-memories-heading"
              className="mt-14 border-t border-[#292929]/70 pt-10 md:mt-16 md:pt-12"
            >
              <SectionHeading
                headingId="related-memories-heading"
                title="Related Memories"
                actionLabel="View All"
                actionTo="/feed"
                className="mb-6"
              />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {relatedPosts.map((related) => (
                  <PostCard key={related.id} post={related} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </PageContainer>
    </article>
  );
}
