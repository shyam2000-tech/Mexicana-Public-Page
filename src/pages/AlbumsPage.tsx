import { useCallback, useEffect, useState } from 'react';
import { AlbumCard } from '../components/cards/AlbumCard';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { PageContainer } from '../components/ui/PageContainer';
import { PageHeader } from '../components/ui/PageHeader';
import { AlbumCardSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import {
  enrichAlbumsWithPosts,
  fetchPublishedAlbums,
} from '../services/albumsService';
import { fetchMemoriesPosts } from '../services/postsService';
import type { Album, AppDataError } from '../types';
import { usePageSeo } from '../utils/seo';

export default function AlbumsPage() {
  const { settings } = useSiteSettings();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [publishedAlbums, publishedPosts] = await Promise.all([
        fetchPublishedAlbums(),
        fetchMemoriesPosts({ limitCount: 100 }),
      ]);
      setAlbums(enrichAlbumsWithPosts(publishedAlbums, publishedPosts));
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
    title: `Our Adventures — ${settings.brandName}`,
    description: `Browse curated trip, birthday, football, and weekend albums from ${settings.brandName}.`,
  });

  return (
    <div className="pb-14 md:pb-20">
      <PageHeader
        title="Our Adventures"
        subtitle="Trips, turf nights, celebrations, and chapters grouped together."
        meta={
          loading
            ? undefined
            : `${albums.length} ${albums.length === 1 ? 'album' : 'albums'}`
        }
      />

      <div className="pt-6 md:pt-8">
        <PageContainer>
          {loading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <AlbumCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <DataErrorState error={error} onRetry={() => void load()} />
          ) : albums.length === 0 ? (
            <EmptyState
              title="No albums published yet"
              description="Curated trips, celebrations, and group chapters will appear here once published."
              actionLabel="Browse Feed"
              actionTo="/feed"
            />
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
              {albums.map((album) => (
                <AlbumCard key={album.id} album={album} showDescription />
              ))}
            </div>
          )}
        </PageContainer>
      </div>
    </div>
  );
}
