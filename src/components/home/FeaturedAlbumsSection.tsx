import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { classifyDataError } from '../../lib/firestoreErrors';
import {
  enrichAlbumsWithPosts,
  fetchFeaturedAlbums,
} from '../../services/albumsService';
import { fetchMemoriesPosts } from '../../services/postsService';
import type { Album, AppDataError } from '../../types';
import { AlbumCard } from '../cards/AlbumCard';
import { DataErrorState } from '../ui/DataErrorState';
import { EmptyState } from '../ui/EmptyState';
import { PageContainer } from '../ui/PageContainer';
import { SectionHeading } from '../ui/SectionHeading';
import { AlbumCardSkeleton } from '../ui/Skeletons';

export function FeaturedAlbumsSection() {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [featuredAlbums, posts] = await Promise.all([
        fetchFeaturedAlbums(4),
        fetchMemoriesPosts({ limitCount: 100 }),
      ]);
      setAlbums(enrichAlbumsWithPosts(featuredAlbums, posts));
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
      aria-labelledby="our-adventures-heading"
      className="border-t border-[#292929]/70 py-12 md:py-20"
    >
      <PageContainer>
        <SectionHeading
          headingId="our-adventures-heading"
          title="Our Adventures"
          actionLabel="View All Albums"
          actionTo="/albums"
          className="mb-6 md:mb-8"
        />

        {loading ? (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <AlbumCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <DataErrorState error={error} onRetry={() => void load()} compact />
        ) : albums.length === 0 ? (
          <EmptyState
            title="No featured albums yet"
            description="Trips, celebrations, and themed collections will appear here once published."
            actionLabel="Explore Albums"
            actionTo="/albums"
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4"
          >
            {albums.map((album) => (
              <AlbumCard key={album.id} album={album} />
            ))}
          </motion.div>
        )}
      </PageContainer>
    </section>
  );
}
