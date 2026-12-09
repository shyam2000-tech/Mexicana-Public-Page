import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MediaGrid } from '../components/media/MediaGrid';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterBar, type FilterOption } from '../components/ui/FilterBar';
import { LoadMore } from '../components/ui/LoadMore';
import { PageContainer } from '../components/ui/PageContainer';
import { PageHeader } from '../components/ui/PageHeader';
import { GallerySkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchPublishedAlbums } from '../services/albumsService';
import { deriveGalleryFromPosts } from '../services/derivations';
import {
  fetchPublishedPostsPage,
  type PostCursor,
} from '../services/postsService';
import type {
  Album,
  AppDataError,
  GalleryMediaEntry,
  MediaFilter,
} from '../types';
import { mergeUniqueByKey } from '../utils/interactive';
import { usePageSeo } from '../utils/seo';

const GALLERY_FILTERS: FilterOption[] = [
  { value: 'all', label: 'All' },
  { value: 'image', label: 'Photos' },
  { value: 'video', label: 'Videos' },
];

const POST_BATCH_SIZE = 8;

export default function GalleryPage() {
  const { settings } = useSiteSettings();
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [visibleItems, setVisibleItems] = useState<GalleryMediaEntry[]>([]);
  const [cursor, setCursor] = useState<PostCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<AppDataError | null>(null);

  const requestSeqRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const albumsRef = useRef<Album[]>([]);

  usePageSeo({
    title: `Gallery — ${settings.brandName}`,
    description: `Explore the full photography and video archive of ${settings.brandName}.`,
  });

  const loadFirstBatch = useCallback(
    async (filter: MediaFilter, albumId: string) => {
      const seq = ++requestSeqRef.current;
      loadingMoreRef.current = false;
      setLoading(true);
      setLoadingMore(false);
      setError(null);
      setCursor(null);

      try {
        const [publishedAlbums, firstPage] = await Promise.all([
          albumsRef.current.length > 0
            ? Promise.resolve(albumsRef.current)
            : fetchPublishedAlbums(),
          fetchPublishedPostsPage({
            mediaType: filter,
            albumId: albumId || null,
            sortBy: 'publishedAt',
            pageSize: POST_BATCH_SIZE,
          }),
        ]);
        if (seq !== requestSeqRef.current) return;

        albumsRef.current = publishedAlbums;
        setAlbums(publishedAlbums);

        const derived = deriveGalleryFromPosts(firstPage.items, publishedAlbums, {
          mediaType: filter,
        });
        setVisibleItems(derived);
        setCursor(firstPage.nextCursor);
        setHasMore(firstPage.hasMore);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(classifyDataError(err));
        setVisibleItems([]);
        setHasMore(false);
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void loadFirstBatch(mediaFilter, selectedAlbumId);
  }, [mediaFilter, selectedAlbumId, loadFirstBatch]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore || cursor == null) return;
    const seq = requestSeqRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const nextPage = await fetchPublishedPostsPage({
        mediaType: mediaFilter,
        albumId: selectedAlbumId || null,
        sortBy: 'publishedAt',
        pageSize: POST_BATCH_SIZE,
        cursor,
      });
      if (seq !== requestSeqRef.current) return;

      const derived = deriveGalleryFromPosts(nextPage.items, albumsRef.current, {
        mediaType: mediaFilter,
      });
      setVisibleItems((prev) => mergeUniqueByKey(prev, derived));
      setCursor(nextPage.nextCursor);
      setHasMore(nextPage.hasMore);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(classifyDataError(err));
    } finally {
      if (seq === requestSeqRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [cursor, hasMore, mediaFilter, selectedAlbumId]);

  const hasActiveFilter = mediaFilter !== 'all' || selectedAlbumId !== '';

  const applyFilters = (nextMedia: MediaFilter, nextAlbum: string) => {
    setMediaFilter(nextMedia);
    setSelectedAlbumId(nextAlbum);
  };

  const metaLabel = loading
    ? undefined
    : hasMore
    ? `${visibleItems.length}+ items`
    : `${visibleItems.length} ${visibleItems.length === 1 ? 'item' : 'items'}`;

  return (
    <div className="pb-14 md:pb-20">
      <PageHeader title="Gallery" meta={metaLabel}>
        <FilterBar
          options={GALLERY_FILTERS}
          value={mediaFilter}
          onChange={(next) => applyFilters(next, selectedAlbumId)}
          albums={albums}
          selectedAlbumId={selectedAlbumId}
          onAlbumChange={(albumId) => applyFilters(mediaFilter, albumId)}
          showReset={hasActiveFilter}
          onReset={() => applyFilters('all', '')}
          ariaLabel="Filter gallery media"
        />
      </PageHeader>

      <div className="pt-6 md:pt-8">
        <PageContainer>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${mediaFilter}-${selectedAlbumId}`}
              initial={{ opacity: 0.4, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.4, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {loading ? (
                <GallerySkeleton count={10} />
              ) : error && visibleItems.length === 0 ? (
                <DataErrorState
                  error={error}
                  onRetry={() => void loadFirstBatch(mediaFilter, selectedAlbumId)}
                />
              ) : visibleItems.length === 0 ? (
                <EmptyState
                  title={hasActiveFilter ? 'No media found' : 'Gallery is empty'}
                  description={
                    hasActiveFilter
                      ? 'Try switching between Photos, Videos, or another album.'
                      : 'Photos and videos from published MEXICANA posts will appear here automatically.'
                  }
                  actionLabel={hasActiveFilter ? 'Reset Filters' : undefined}
                  onAction={hasActiveFilter ? () => applyFilters('all', '') : undefined}
                />
              ) : (
                <>
                  <MediaGrid
                    items={visibleItems}
                    viewerCollection={visibleItems}
                    showAlbumLabel
                    denseDesktop
                  />

                  {loadingMore ? <GallerySkeleton count={5} /> : null}

                  {error ? (
                    <div className="mt-6">
                      <DataErrorState
                        error={error}
                        onRetry={() => void handleLoadMore()}
                        compact
                      />
                    </div>
                  ) : null}

                  <LoadMore
                    hasMore={hasMore}
                    isLoading={loadingMore}
                    loadedCount={visibleItems.length}
                    totalCount={hasMore ? undefined : visibleItems.length}
                    onLoadMore={() => void handleLoadMore()}
                    buttonLabel="Load More Media"
                    endMessage="All matching media loaded"
                  />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </PageContainer>
      </div>
    </div>
  );
}
