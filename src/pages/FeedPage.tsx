import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FeedPostCard } from '../components/feed/FeedPostCard';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { FilterBar, type FilterOption } from '../components/ui/FilterBar';
import { LoadMore } from '../components/ui/LoadMore';
import { PageContainer } from '../components/ui/PageContainer';
import { PageHeader } from '../components/ui/PageHeader';
import { PostCardSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchPublishedAlbums } from '../services/albumsService';
import { fetchActiveMembers } from '../services/membersService';
import {
  fetchPublishedPostsPage,
  type PostCursor,
} from '../services/postsService';
import type { Album, AppDataError, MediaFilter, Member, Post } from '../types';
import { mergeUniqueById } from '../utils/interactive';
import { usePageSeo } from '../utils/seo';

const FEED_FILTERS: FilterOption[] = [
  { value: 'all', label: 'All Posts' },
  { value: 'image', label: 'Photos' },
  { value: 'video', label: 'Videos' },
];

const PAGE_SIZE = 8;

export default function FeedPage() {
  const { settings } = useSiteSettings();
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [posts, setPosts] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<PostCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<AppDataError | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);

  const requestSeqRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const membersById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const albumsById = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );

  usePageSeo({
    title: `Feed — ${settings.brandName}`,
    description: `Browse the latest published photos, videos, and stories from ${settings.brandName}.`,
  });

  // Load lightweight lookup lists once (cached & deduplicated)
  useEffect(() => {
    let active = true;
    Promise.all([fetchActiveMembers(), fetchPublishedAlbums()])
      .then(([memberList, albumList]) => {
        if (!active) return;
        setMembers(memberList);
        setAlbums(albumList);
      })
      .catch(() => {
        // Non-blocking: feed posts still render cleanly without badge lookups
      });
    return () => {
      active = false;
    };
  }, []);

  const loadFirstPage = useCallback(async (filter: MediaFilter) => {
    const seq = ++requestSeqRef.current;
    loadingMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setCursor(null);

    try {
      const page = await fetchPublishedPostsPage({
        mediaType: filter,
        sortBy: 'publishedAt',
        pageSize: PAGE_SIZE,
      });
      if (seq !== requestSeqRef.current) return;
      setPosts(page.items);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(classifyDataError(err));
      setPosts([]);
      setHasMore(false);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadFirstPage(mediaFilter);
  }, [mediaFilter, loadFirstPage]);

  const handleFilterChange = (next: MediaFilter) => {
    if (next === mediaFilter) return;
    setMediaFilter(next);
  };

  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore || cursor == null) return;
    const seq = requestSeqRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const nextPage = await fetchPublishedPostsPage({
        mediaType: mediaFilter,
        sortBy: 'publishedAt',
        pageSize: PAGE_SIZE,
        cursor,
      });
      if (seq !== requestSeqRef.current) return;
      setPosts((prev) => mergeUniqueById(prev, nextPage.items));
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
  }, [cursor, hasMore, mediaFilter]);

  const metaLabel = loading
    ? undefined
    : hasMore
    ? `${posts.length}+ posts`
    : `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`;

  return (
    <div className="pb-14 md:pb-20">
      <PageHeader
        title="Feed"
        subtitle="Latest stories, trips, and everyday moments from MEXICANA."
        meta={metaLabel}
      >
        <FilterBar
          options={FEED_FILTERS}
          value={mediaFilter}
          onChange={handleFilterChange}
          showReset={mediaFilter !== 'all'}
          onReset={() => handleFilterChange('all')}
          ariaLabel="Filter feed posts"
        />
      </PageHeader>

      <div className="pt-6 md:pt-8">
        <PageContainer className="px-2.5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mediaFilter}
                initial={{ opacity: 0.4, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.4, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {loading ? (
                  <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-6">
                    <PostCardSkeleton />
                    <PostCardSkeleton />
                    <PostCardSkeleton />
                    <PostCardSkeleton />
                  </div>
                ) : error && posts.length === 0 ? (
                  <DataErrorState
                    error={error}
                    onRetry={() => void loadFirstPage(mediaFilter)}
                  />
                ) : posts.length === 0 ? (
                  <EmptyState
                    title={
                      mediaFilter === 'all'
                        ? 'No memories published yet'
                        : 'No matching posts'
                    }
                    description={
                      mediaFilter === 'all'
                        ? 'Published photographs, videos, and stories from MEXICANA will appear here.'
                        : 'There are no published memories matching this filter yet.'
                    }
                    actionLabel={
                      mediaFilter !== 'all' ? 'Show All Posts' : undefined
                    }
                    onAction={
                      mediaFilter !== 'all'
                        ? () => handleFilterChange('all')
                        : undefined
                    }
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-6">
                      {posts.map((post) => (
                        <FeedPostCard
                          key={post.id}
                          post={post}
                          membersById={membersById}
                          albumsById={albumsById}
                        />
                      ))}

                      {loadingMore ? (
                        <>
                          <PostCardSkeleton />
                          <PostCardSkeleton />
                        </>
                      ) : null}
                    </div>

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
                      loadedCount={posts.length}
                      totalCount={hasMore ? undefined : posts.length}
                      onLoadMore={() => void handleLoadMore()}
                      buttonLabel="Load More Posts"
                      endMessage="You have seen all memories"
                    />
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </PageContainer>
      </div>
    </div>
  );
}
