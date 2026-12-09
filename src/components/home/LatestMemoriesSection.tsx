import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { classifyDataError } from '../../lib/firestoreErrors';
import { fetchLatestPosts } from '../../services/postsService';
import type { AppDataError, Post } from '../../types';
import { PostCard } from '../cards/PostCard';
import { DataErrorState } from '../ui/DataErrorState';
import { EmptyState } from '../ui/EmptyState';
import { PageContainer } from '../ui/PageContainer';
import { SectionHeading } from '../ui/SectionHeading';
import { PostCardSkeleton } from '../ui/Skeletons';

export function LatestMemoriesSection() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const latest = await fetchLatestPosts(6);
      setPosts(latest);
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      aria-labelledby="latest-memories-heading"
      className="py-12 md:py-20"
    >
      <PageContainer>
        <SectionHeading
          headingId="latest-memories-heading"
          title="Latest Memories"
          actionLabel="View All"
          actionTo="/feed"
          className="mb-6 md:mb-8"
        />

        {loading ? (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
            {Array.from({ length: 6 }).map((_, idx) => (
              <PostCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <DataErrorState error={error} onRetry={() => void load()} compact />
        ) : posts.length === 0 ? (
          <EmptyState
            title="No memories published yet"
            description="Photos, videos, and stories from MEXICANA will appear here as soon as they are published."
            actionLabel="Explore Feed"
            actionTo="/feed"
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7"
          >
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </motion.div>
        )}
      </PageContainer>
    </section>
  );
}
