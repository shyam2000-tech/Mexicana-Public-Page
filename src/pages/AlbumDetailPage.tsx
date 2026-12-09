import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PostCard } from '../components/cards/PostCard';
import { MediaGrid } from '../components/media/MediaGrid';
import { BackNavigation } from '../components/ui/BackNavigation';
import { Button } from '../components/ui/Button';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterBar, type FilterOption } from '../components/ui/FilterBar';
import { MediaContainer } from '../components/ui/MediaContainer';
import { PageContainer } from '../components/ui/PageContainer';
import { SectionHeading } from '../components/ui/SectionHeading';
import { GallerySkeleton, MediaSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import {
  enrichAlbumsWithPosts,
  fetchAlbumByIdOrSlug,
} from '../services/albumsService';
import { deriveGalleryFromPosts } from '../services/derivations';
import { fetchPostsByAlbum } from '../services/postsService';
import type { Album, AppDataError, MediaFilter, Post } from '../types';
import { formatDateRange } from '../utils/media';
import { usePageSeo } from '../utils/seo';

const ALBUM_FILTERS: FilterOption[] = [
  { value: 'all', label: 'All' },
  { value: 'image', label: 'Photos' },
  { value: 'video', label: 'Videos' },
];

export default function AlbumDetailPage() {
  const { albumId = '' } = useParams();
  const { settings } = useSiteSettings();
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');

  const [album, setAlbum] = useState<Album | null>(null);
  const [relatedPosts, setRelatedPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAlbum(null);
    setRelatedPosts([]);
    setMediaFilter('all');

    try {
      const found = await fetchAlbumByIdOrSlug(albumId);
      if (!found) {
        setAlbum(null);
        return;
      }
      const posts = await fetchPostsByAlbum(found.id, 50);
      const [enriched] = enrichAlbumsWithPosts([found], posts);
      setAlbum(enriched);
      setRelatedPosts(posts);
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, [albumId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mediaItems = useMemo(
    () =>
      album
        ? deriveGalleryFromPosts(relatedPosts, [album], {
            mediaType: mediaFilter,
          })
        : [],
    [album, relatedPosts, mediaFilter]
  );

  usePageSeo({
    title: loading
      ? `Loading Album — ${settings.brandName}`
      : album
      ? `${album.title} — ${settings.brandName}`
      : `Album Not Found — ${settings.brandName}`,
    description: album
      ? album.description || `Photos and videos from the ${album.title} album on ${settings.brandName}.`
      : `Album collection on ${settings.brandName}.`,
    robots: !loading && !album ? 'noindex, follow' : 'index, follow',
    ogImage: album?.coverMedia?.deliveryType !== 'authenticated' ? album?.coverMedia?.secureUrl ?? null : null,
  });

  if (loading) {
    return (
      <div className="pt-20 pb-16 md:pt-24 md:pb-24">
        <PageContainer>
          <div className="mb-5 h-5 w-32 animate-pulse rounded bg-[#181818]" />
          <MediaSkeleton aspectClass="aspect-[16/10] sm:aspect-[21/9] max-h-[340px]" />
          <div className="mt-8">
            <GallerySkeleton count={6} />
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
            <DataErrorState error={error} onRetry={() => void load()} />
          </div>
        </PageContainer>
      </section>
    );
  }

  if (!album) {
    return (
      <section className="flex min-h-[70dvh] items-center pt-20 pb-16 md:pt-28">
        <PageContainer>
          <div className="mx-auto max-w-lg rounded-md border border-[#292929] bg-[#181818] p-6 sm:p-8">
            <p className="font-mono text-xs text-[#E64C36]">404 · Not Found</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#F5F3EC]">
              Album not found
            </h1>
            <p className="mt-2 text-sm text-[#A3A3A3]">
              This album collection could not be found in the archive.
            </p>
            <div className="mt-6">
              <Button to="/albums" variant="primary" size="sm">
                Back to Albums
              </Button>
            </div>
          </div>
        </PageContainer>
      </section>
    );
  }

  const dateRange = formatDateRange(album.startDate, album.endDate);
  const coverSrc = album.coverMedia?.secureUrl ?? '';
  const isRoadTrip = coverSrc.includes('mexicana_road_trip');

  return (
    <div className="pt-20 pb-16 md:pt-24 md:pb-24">
      <PageContainer>
        <div className="mb-5">
          <BackNavigation to="/albums" label="Back to Albums" />
        </div>

        {/* Compact Editorial Album Header */}
        <header className="relative overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818]">
          {coverSrc ? (
            <MediaContainer
              src={coverSrc}
              alt={album.coverMedia?.altText ?? album.title}
              aspectClass="aspect-[16/10] sm:aspect-[21/9] max-h-[340px] w-full"
              width={1600}
              priority
              focalPoint={album.coverMedia?.focalPoint ?? 'center center'}
              trimEdge={isRoadTrip}
            />
          ) : (
            <div
              className="aspect-[16/10] sm:aspect-[21/9] max-h-[340px] w-full bg-[radial-gradient(circle_at_top_right,_rgba(230,76,54,0.12),_#161616_65%)]"
              aria-hidden="true"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#101010]/95 via-[#101010]/55 to-[#101010]/20"
            aria-hidden="true"
          />

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-4xl">
              {album.title}
            </h1>
            {album.description ? (
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#F5F3EC]/85 sm:text-sm">
                {album.description}
              </p>
            ) : null}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
              {dateRange ? (
                <>
                  <span>{dateRange}</span>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                </>
              ) : null}
              <span>
                {album.photoCount ?? 0}{' '}
                {(album.photoCount ?? 0) === 1 ? 'photo' : 'photos'}
              </span>
              <span aria-hidden="true" className="text-[#525252]">
                ·
              </span>
              <span>
                {album.videoCount ?? 0}{' '}
                {(album.videoCount ?? 0) === 1 ? 'video' : 'videos'}
              </span>
            </div>
          </div>
        </header>

        {/* Filter Bar + Album Masonry Media */}
        <section aria-label="Album media" className="pt-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#F5F3EC] sm:text-xl">
              Collection
            </h2>
            <FilterBar
              options={ALBUM_FILTERS}
              value={mediaFilter}
              onChange={setMediaFilter}
              ariaLabel="Filter album media"
            />
          </div>

          {mediaItems.length === 0 ? (
            <EmptyState
              title="No media in this view"
              description="There are no photos or videos matching this filter in the album."
              actionLabel={mediaFilter !== 'all' ? 'Show All Media' : undefined}
              onAction={
                mediaFilter !== 'all' ? () => setMediaFilter('all') : undefined
              }
            />
          ) : (
            <MediaGrid
              items={mediaItems}
              showAlbumLabel={false}
              denseDesktop={false}
            />
          )}
        </section>

        {/* Related Posts */}
        {relatedPosts.length > 0 ? (
          <section
            aria-labelledby="album-posts-heading"
            className="mt-14 border-t border-[#292929]/70 pt-10"
          >
            <SectionHeading
              headingId="album-posts-heading"
              title="Posts in This Album"
              actionLabel="View Feed"
              actionTo="/feed"
              className="mb-6"
            />
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          </section>
        ) : null}
      </PageContainer>
    </div>
  );
}
