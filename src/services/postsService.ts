import type {
  MediaFilter,
  MediaItem,
  MediaResourceType,
  PaginatedResult,
  Post,
  PublicationStatus,
} from '../types';
import {
  deleteCloudinaryMedia,
  publishDraftCloudinaryAsset,
} from './mediaService';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

export type PostCursor = number;

// -----------------------------------------------------------------------------
// Public Feed & Post Queries (No authentication required; published posts only)
// -----------------------------------------------------------------------------

export async function fetchPublishedPostsPage(options?: {
  mediaType?: MediaFilter;
  albumId?: string | null;
  memberId?: string | null;
  year?: number | null;
  sortBy?: 'publishedAt' | 'memoryDate';
  pageSize?: number;
  cursor?: PostCursor | null;
}): Promise<PaginatedResult<Post, PostCursor>> {
  const params = new URLSearchParams();
  params.set('limit', String(Math.min(50, Math.max(1, options?.pageSize ?? 10))));
  params.set('cursor', String(Math.max(0, options?.cursor ?? 0)));
  if (options?.mediaType && options.mediaType !== 'all') {
    params.set('mediaType', options.mediaType);
  }
  if (options?.albumId) {
    params.set('albumId', options.albumId);
  }
  if (options?.memberId) {
    params.set('memberId', options.memberId);
  }
  if (options?.year != null) {
    params.set('year', String(options.year));
  }
  if (options?.sortBy) {
    params.set('sortBy', options.sortBy);
  }

  const response = await fetch(`/api/posts?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => ({}))) as {
    items?: Post[];
    nextCursor?: PostCursor | null;
    hasMore?: boolean;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'unavailable');
  }

  return {
    items: data.items ?? [],
    nextCursor: data.nextCursor ?? null,
    hasMore: Boolean(data.hasMore),
  };
}

export async function fetchLatestPosts(limitCount = 6): Promise<Post[]> {
  return getOrFetch(
    `posts:latest:${limitCount}`,
    async () => {
      const page = await fetchPublishedPostsPage({
        sortBy: 'publishedAt',
        pageSize: limitCount,
      });
      return page.items;
    },
    30_000
  );
}

export async function fetchFeaturedPosts(limitCount = 6): Promise<Post[]> {
  return getOrFetch(
    `posts:featured:${limitCount}`,
    async () => {
      const response = await fetch(
        `/api/posts?featured=true&limit=${encodeURIComponent(String(limitCount))}`,
        { method: 'GET', cache: 'no-store' }
      );
      const data = (await response.json().catch(() => ({}))) as {
        items?: Post[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'unavailable');
      }
      return data.items ?? [];
    },
    30_000
  );
}

export async function fetchPostById(postId: string): Promise<Post | null> {
  const normalized = postId.trim();
  if (!normalized) return null;

  return getOrFetch(
    `posts:id:${normalized}`,
    async () => {
      const response = await fetch(`/api/posts/${encodeURIComponent(normalized)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.status === 404 || response.status === 400) {
        return null;
      }
      const data = (await response.json().catch(() => ({}))) as {
        post?: Post;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'unavailable');
      }
      return data.post ?? null;
    },
    30_000
  );
}

export async function fetchPostsByMember(
  memberId: string,
  maxPosts = 50
): Promise<Post[]> {
  const page = await fetchPublishedPostsPage({
    memberId,
    sortBy: 'memoryDate',
    pageSize: maxPosts,
  });
  return page.items;
}

export async function fetchPostsByAlbum(
  albumId: string,
  maxPosts = 50
): Promise<Post[]> {
  const page = await fetchPublishedPostsPage({
    albumId,
    sortBy: 'memoryDate',
    pageSize: maxPosts,
  });
  return page.items;
}

export async function fetchMemoriesPosts(options?: {
  year?: number | null;
  mediaType?: MediaFilter;
  maxPosts?: number;
  limitCount?: number;
}): Promise<Post[]> {
  const page = await fetchPublishedPostsPage({
    year: options?.year,
    mediaType: options?.mediaType,
    sortBy: 'memoryDate',
    pageSize: options?.limitCount ?? options?.maxPosts ?? 50,
  });
  return page.items;
}

export async function fetchRelatedPosts(
  post: Post,
  limitCount = 3
): Promise<Post[]> {
  try {
    const candidates = await fetchLatestPosts(Math.max(limitCount + 4, 8));
    return candidates.filter((p) => p.id !== post.id).slice(0, limitCount);
  } catch {
    return [];
  }
}

// -----------------------------------------------------------------------------
// Administrator Post Management (MongoDB + Cloudinary via Next.js Route Handlers)
// -----------------------------------------------------------------------------

export interface PostWriteInput {
  id: string;
  caption: string;
  media: MediaItem[];
  taggedMemberIds: string[];
  albumId: string | null;
  location: string | null;
  memoryDate: string;
  isFeatured: boolean;
  status: PublicationStatus;
  publishedAt?: string | null;
}

async function parseApiJson<T>(response: Response, fallbackError: string): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
}

export async function createPostAdmin(input: PostWriteInput): Promise<void> {
  const response = await fetch('/api/admin/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({
      caption: input.caption,
      media: input.media,
      taggedMemberIds: input.taggedMemberIds,
      albumId: input.albumId,
      location: input.location,
      memoryDate: input.memoryDate,
      isFeatured: input.isFeatured,
      status: input.status,
      publishedAt: input.publishedAt,
    }),
  });
  await parseApiJson<{ post: Post }>(response, 'Failed to create post.');
  invalidateCacheByPrefix('posts:');
}

export async function updatePostAdmin(
  postId: string,
  updates: Partial<Omit<PostWriteInput, 'id'>>
): Promise<void> {
  const response = await fetch(`/api/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(updates),
  });
  await parseApiJson<{ post: Post }>(response, 'Failed to update post.');
  invalidateCacheByPrefix('posts:');
}

export async function deletePostAdmin(postId: string): Promise<void> {
  const response = await fetch(`/api/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  await parseApiJson<{ deleted: boolean }>(response, 'Failed to delete post.');
  invalidateCacheByPrefix('posts:');
}

export interface AdminDashboardSummary {
  totalPosts: number;
  publishedPosts: number;
  draftPosts: number;
  totalMembers: number;
  totalAlbums: number;
  recentPosts: Post[];
}

export async function fetchAllPostsAdmin(maxCount = 200): Promise<Post[]> {
  const response = await fetch(
    `/api/admin/posts?limit=${encodeURIComponent(String(maxCount))}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    }
  );
  const data = await parseApiJson<{ posts: Post[] }>(
    response,
    'Unable to load posts.'
  );
  return data.posts ?? [];
}

export async function fetchDashboardSummaryAdmin(): Promise<AdminDashboardSummary> {
  const [posts, membersRes, albumsRes] = await Promise.all([
    fetchAllPostsAdmin(200),
    fetch('/api/admin/members', { method: 'GET', credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { members: [] }))
      .catch(() => ({ members: [] })) as Promise<{ members?: unknown[] }>,
    fetch('/api/admin/albums', { method: 'GET', credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { albums: [] }))
      .catch(() => ({ albums: [] })) as Promise<{ albums?: unknown[] }>,
  ]);
  const publishedPosts = posts.filter((p) => p.status === 'published').length;
  const draftPosts = posts.length - publishedPosts;

  return {
    totalPosts: posts.length,
    publishedPosts,
    draftPosts,
    totalMembers: Array.isArray(membersRes.members) ? membersRes.members.length : 0,
    totalAlbums: Array.isArray(albumsRes.albums) ? albumsRes.albums.length : 0,
    recentPosts: posts.slice(0, 5),
  };
}

export async function fetchPostByIdAdmin(postId: string): Promise<Post | null> {
  const response = await fetch(`/api/admin/posts/${encodeURIComponent(postId)}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (response.status === 404 || response.status === 400) {
    return null;
  }
  const data = await parseApiJson<{ post: Post }>(
    response,
    'Unable to load post details.'
  );
  return data.post ?? null;
}

export async function ensureMediaPublishedForPost(
  media: MediaItem[]
): Promise<MediaItem[]> {
  const updated: MediaItem[] = [];
  for (const item of media) {
    if (item.deliveryType === 'authenticated' && item.publicId) {
      const published = await publishDraftCloudinaryAsset({
        publicId: item.publicId,
        resourceType: item.resourceType,
      });
      updated.push({
        ...item,
        deliveryType: 'upload',
        secureUrl: published.secureUrl || item.secureUrl,
      });
    } else {
      updated.push(item);
    }
  }
  return updated;
}

export async function publishPostQuickAdmin(post: Post): Promise<void> {
  const publishedMedia = await ensureMediaPublishedForPost(post.media);
  await updatePostAdmin(post.id, {
    status: 'published',
    media: publishedMedia,
    publishedAt: post.publishedAt ?? new Date().toISOString(),
  });
}

export async function unpublishPostAdmin(postId: string): Promise<void> {
  await updatePostAdmin(postId, {
    status: 'draft',
  });
}

export interface CleanupFailure {
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType: 'upload' | 'authenticated';
  reason: string;
}

export async function deletePostWithCleanupAdmin(
  post: Post
): Promise<{ failedCleanups: CleanupFailure[] }> {
  const response = await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseApiJson<{
    deleted: boolean;
    failedCleanups?: CleanupFailure[];
  }>(response, 'Failed to delete post.');
  invalidateCacheByPrefix('posts:');
  return { failedCleanups: data.failedCleanups ?? [] };
}

export async function retryCloudinaryCleanupsAdmin(
  failures: CleanupFailure[]
): Promise<{ remainingFailures: CleanupFailure[]; resolvedCount: number }> {
  const remainingFailures: CleanupFailure[] = [];
  let resolvedCount = 0;

  for (const failure of failures) {
    try {
      await deleteCloudinaryMedia({
        publicId: failure.publicId,
        resourceType: failure.resourceType,
        deliveryType: failure.deliveryType,
      });
      resolvedCount += 1;
    } catch (err) {
      remainingFailures.push({
        ...failure,
        reason: err instanceof Error ? err.message : failure.reason,
      });
    }
  }

  return { remainingFailures, resolvedCount };
}
