import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { TimelineItem } from '../components/memories/TimelineItem';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { PageContainer } from '../components/ui/PageContainer';
import { PageHeader } from '../components/ui/PageHeader';
import { PostCardSkeleton } from '../components/ui/Skeletons';
import { YearSelector } from '../components/ui/YearSelector';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchPublishedAlbums } from '../services/albumsService';
import { deriveTimelineFromPosts } from '../services/derivations';
import { fetchMemoriesPosts } from '../services/postsService';
import type { Album, AppDataError, Post } from '../types';
import { usePageSeo } from '../utils/seo';

export default function MemoriesPage() {
  const { settings } = useSiteSettings();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [publishedPosts, publishedAlbums] = await Promise.all([
        fetchMemoriesPosts({ limitCount: 100 }),
        fetchPublishedAlbums(),
      ]);
      setPosts(publishedPosts);
      setAlbums(publishedAlbums);
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePageSeo({
    title: `Our Memories — ${settings.brandName}`,
    description: `Walk through the chronological timeline of ${settings.brandName} memories year by year.`,
  });

  const albumsById = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );

  const { availableYears, groups, totalMemories } = useMemo(
    () => deriveTimelineFromPosts(posts, selectedYear),
    [posts, selectedYear]
  );

  return (
    <div className="pb-14 md:pb-20">
      <PageHeader
        title="Our Memories"
        subtitle="Every moment has a story."
        meta={
          loading
            ? undefined
            : `${totalMemories} ${totalMemories === 1 ? 'moment' : 'moments'}`
        }
      >
        {availableYears.length > 0 ? (
          <YearSelector
            years={availableYears}
            selectedYear={selectedYear}
            onChange={setSelectedYear}
          />
        ) : null}
      </PageHeader>

      <div className="pt-8 md:pt-10">
        <PageContainer>
          <div className="mx-auto max-w-4xl">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={selectedYear ?? 'all'}
                initial={{ opacity: 0.4, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.4, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {loading ? (
                  <div className="space-y-6">
                    <PostCardSkeleton />
                    <PostCardSkeleton />
                  </div>
                ) : error ? (
                  <DataErrorState error={error} onRetry={() => void load()} />
                ) : groups.length === 0 ? (
                  <EmptyState
                    title={
                      selectedYear != null
                        ? 'No memories for this year'
                        : 'No memories on the timeline yet'
                    }
                    description={
                      selectedYear != null
                        ? 'Select another year or view all years to explore the full timeline.'
                        : 'Published MEXICANA memories will be organized here automatically by memory date.'
                    }
                    actionLabel={
                      selectedYear != null ? 'Show All Years' : undefined
                    }
                    onAction={
                      selectedYear != null
                        ? () => setSelectedYear(null)
                        : undefined
                    }
                  />
                ) : (
                  <div className="space-y-12">
                    {groups.map((yearGroup) => (
                      <section
                        key={yearGroup.year}
                        aria-labelledby={`year-${yearGroup.year}`}
                        className="space-y-8"
                      >
                        <div className="flex items-baseline gap-4 border-b border-[#292929]/80 pb-3">
                          <h2
                            id={`year-${yearGroup.year}`}
                            className="font-display text-2xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-3xl font-mono tabular-nums"
                          >
                            {yearGroup.year}
                          </h2>
                          <span className="font-mono text-xs text-[#737373] tabular-nums">
                            {yearGroup.months.reduce(
                              (acc, month) => acc + month.posts.length,
                              0
                            )}{' '}
                            entries
                          </span>
                        </div>

                        <div className="space-y-8">
                          {yearGroup.months.map((monthGroup) => (
                            <div key={monthGroup.monthKey} className="space-y-4">
                              <h3 className="font-display text-sm font-semibold tracking-wide text-[#A3A3A3] md:pl-[182px]">
                                {monthGroup.monthLabel}
                              </h3>

                              <div className="relative space-y-6 before:absolute before:top-2 before:bottom-2 before:left-[3.5px] before:w-px before:bg-[#292929] md:space-y-0 md:before:hidden">
                                {monthGroup.posts.map((post) => (
                                  <TimelineItem
                                    key={post.id}
                                    post={post}
                                    album={
                                      post.albumId
                                        ? albumsById.get(post.albumId) ?? null
                                        : null
                                    }
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </PageContainer>
      </div>
    </div>
  );
}
