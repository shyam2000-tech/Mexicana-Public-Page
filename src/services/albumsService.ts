import type { Album, AlbumCategory, Post, PublicationStatus } from '../types';
import { updatePostAdmin } from './postsService';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

async function parseApiJson<T>(response: Response, fallbackError: string): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
}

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
  return getOrFetch(
    'albums:published',
    async () => {
      const response = await fetch('/api/albums', {
        method: 'GET',
        cache: 'no-store',
      });
      const data = await parseApiJson<{ albums: Album[] }>(
        response,
        'Unable to load albums.'
      );
      return data.albums ?? [];
    },
    60_000
  );
}

export async function fetchFeaturedAlbums(limitCount = 4): Promise<Album[]> {
  return getOrFetch(
    `albums:featured:${limitCount}`,
    async () => {
      const response = await fetch(
        `/api/albums?featured=true&limit=${encodeURIComponent(String(limitCount))}`,
        { method: 'GET', cache: 'no-store' }
      );
      const data = await parseApiJson<{ albums: Album[] }>(
        response,
        'Unable to load featured albums.'
      );
      return data.albums ?? [];
    },
    60_000
  );
}

export async function fetchAlbumByIdOrSlug(idOrSlug: string): Promise<Album | null> {
  const normalized = idOrSlug.trim();
  if (!normalized) return null;

  return getOrFetch(
    `albums:id:${normalized}`,
    async () => {
      const response = await fetch(`/api/albums/${encodeURIComponent(normalized)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.status === 404 || response.status === 400) {
        return null;
      }
      const data = await parseApiJson<{ album: Album }>(
        response,
        'Unable to load album.'
      );
      return data.album ?? null;
    },
    60_000
  );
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

export async function fetchAllAlbumsAdmin(): Promise<Album[]> {
  const response = await fetch('/api/admin/albums', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseApiJson<{ albums: Album[] }>(
    response,
    'Unable to load albums.'
  );
  return data.albums ?? [];
}

export async function createAlbumAdmin(input: AlbumWriteInput): Promise<void> {
  const response = await fetch('/api/admin/albums', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  await parseApiJson<{ album: Album }>(response, 'Failed to create album.');
  invalidateCacheByPrefix('albums:');
}

export async function updateAlbumAdmin(
  albumId: string,
  updates: Partial<Omit<AlbumWriteInput, 'id'>>
): Promise<void> {
  const response = await fetch(`/api/admin/albums/${encodeURIComponent(albumId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(updates),
  });
  await parseApiJson<{ album: Album }>(response, 'Failed to update album.');
  invalidateCacheByPrefix('albums:');
}

export async function deleteAlbumAdmin(albumId: string): Promise<void> {
  const response = await fetch(`/api/admin/albums/${encodeURIComponent(albumId)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  await parseApiJson<{ deleted: boolean }>(response, 'Failed to delete album.');
  invalidateCacheByPrefix('albums:');
  invalidateCacheByPrefix('posts:');
}

export async function assignPostToAlbumAdmin(
  postId: string,
  albumId: string | null
): Promise<void> {
  await updatePostAdmin(postId, { albumId });
  invalidateCacheByPrefix('albums:');
}

export async function deleteAlbumSafelyAdmin(
  album: Album,
  _associatedPostIds?: string[]
): Promise<{ detachedPostCount: number; cleanupWarning?: string }> {
  const response = await fetch(`/api/admin/albums/${encodeURIComponent(album.id)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseApiJson<{
    deleted: boolean;
    detachedPostCount?: number;
    cleanupWarning?: string;
  }>(response, 'Failed to delete album.');
  invalidateCacheByPrefix('albums:');
  invalidateCacheByPrefix('posts:');
  return {
    detachedPostCount: data.detachedPostCount ?? 0,
    cleanupWarning: data.cleanupWarning,
  };
}
