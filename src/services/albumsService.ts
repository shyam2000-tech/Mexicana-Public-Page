import type { Album, AlbumCategory, Post, PublicationStatus } from '../types';

const DB_UNAVAILABLE_ERROR =
  'Database connectivity is temporarily unavailable during the MongoDB migration.';

/**
 * Computes photoCount, videoCount, and mediaCount for albums dynamically
 * from associated published posts.
 */
export function enrichAlbumsWithPosts(albums: Album[], publishedPosts: Post[]): Album[] {
  const countsByAlbum = new Map<string, { photos: number; videos: number }>();

  for (const post of publishedPosts) {
    if (!post.albumId) continue;
    const entry = countsByAlbum.get(post.albumId) ?? { photos: 0, videos: 0 };
    for (const item of post.media) {
      if (item.resourceType === 'video') entry.videos += 1;
      else entry.photos += 1;
    }
    countsByAlbum.set(post.albumId, entry);
  }

  return albums.map((album) => {
    const counts = countsByAlbum.get(album.id) ?? { photos: 0, videos: 0 };
    return {
      ...album,
      photoCount: counts.photos,
      videoCount: counts.videos,
      mediaCount: counts.photos + counts.videos,
    };
  });
}

export async function fetchPublishedAlbums(): Promise<Album[]> {
  return [];
}

export async function fetchFeaturedAlbums(_limitCount = 4): Promise<Album[]> {
  return [];
}

export async function fetchAlbumByIdOrSlug(_idOrSlug: string): Promise<Album | null> {
  return null;
}

export interface AlbumWriteInput {
  id: string;
  slug: string;
  title: string;
  category: AlbumCategory;
  description: string | null;
  coverImage: Album['coverMedia'];
  coverIsShared: boolean;
  startDate: string | null;
  endDate: string | null;
  displayOrder: number;
  isFeatured: boolean;
  status: PublicationStatus;
}

export async function createAlbumAdmin(_input: AlbumWriteInput): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function updateAlbumAdmin(
  _albumId: string,
  _updates: Partial<Omit<AlbumWriteInput, 'id'>>
): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function deleteAlbumAdmin(_albumId: string): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function fetchAllAlbumsAdmin(): Promise<Album[]> {
  return [];
}

export async function assignPostToAlbumAdmin(
  _postId: string,
  _albumId: string | null
): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function deleteAlbumSafelyAdmin(
  _album: Album,
  _associatedPostIds?: string[]
): Promise<{ detachedPostCount: number; cleanupWarning?: string }> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}
