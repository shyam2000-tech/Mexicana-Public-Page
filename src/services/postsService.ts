import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from '../lib/firestoreErrors';
import type {
  MediaFilter,
  MediaItem,
  PaginatedResult,
  Post,
  PublicationStatus,
} from '../types';
import {
  derivePostMediaMetadata,
  isoToTimestamp,
  mapPostDoc,
  SCHEMA_LIMITS,
  serializeMediaForFirestore,
} from './firestoreConverters';
import {
  deleteCloudinaryMedia,
  publishDraftCloudinaryAsset,
} from './mediaService';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

const POSTS_COLLECTION = 'posts';

export type PostCursor = QueryDocumentSnapshot | number;

function isMissingIndexError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('requires an index') || msg.includes('failed-precondition');
}

function sortPosts(posts: Post[], sortBy: 'publishedAt' | 'memoryDate'): Post[] {
  return [...posts].sort((a, b) => {
    const timeA = new Date(
      sortBy === 'memoryDate' ? a.memoryDate : a.publishedAt ?? a.createdAt
    ).getTime();
    const timeB = new Date(
      sortBy === 'memoryDate' ? b.memoryDate : b.publishedAt ?? b.createdAt
    ).getTime();
    return timeB - timeA;
  });
}

function filterPostsInMemory(
  posts: Post[],
  options: {
    mediaType?: MediaFilter;
    albumId?: string | null;
    memberId?: string | null;
    year?: number | null;
    featuredOnly?: boolean;
  }
): Post[] {
  let result = posts;
  if (options.mediaType === 'image') {
    result = result.filter((p) => p.hasImages || p.photoCount > 0);
  } else if (options.mediaType === 'video') {
    result = result.filter((p) => p.hasVideos || p.videoCount > 0);
  }
  if (options.albumId) {
    result = result.filter((p) => p.albumId === options.albumId);
  }
  if (options.memberId) {
    result = result.filter((p) => p.taggedMemberIds.includes(options.memberId!));
  }
  if (options.year != null) {
    result = result.filter((p) => p.memoryYear === options.year);
  }
  if (options.featuredOnly) {
    result = result.filter((p) => p.isFeatured);
  }
  return result;
}

/**
 * Fetches a paginated batch of published posts using Firestore cursor-based pagination (`startAfter`).
 * Recommended initial page size: 8–12 posts for Feed, 6 for Homepage.
 */
export async function fetchPublishedPostsPage(options?: {
  mediaType?: MediaFilter;
  albumId?: string | null;
  memberId?: string | null;
  year?: number | null;
  sortBy?: 'publishedAt' | 'memoryDate';
  pageSize?: number;
  cursor?: PostCursor | null;
}): Promise<PaginatedResult<Post, PostCursor>> {
  const mediaType = options?.mediaType ?? 'all';
  const sortBy = options?.sortBy ?? 'publishedAt';
  const pageSize = Math.min(50, Math.max(1, options?.pageSize ?? 8));

  if (!db) {
    throw new Error('firebase-not-configured');
  }

  const constraints: QueryConstraint[] = [where('status', '==', 'published')];

  if (mediaType === 'image') {
    constraints.push(where('hasImages', '==', true));
  } else if (mediaType === 'video') {
    constraints.push(where('hasVideos', '==', true));
  }

  if (options?.albumId) {
    constraints.push(where('albumId', '==', options.albumId));
  }

  if (options?.memberId) {
    constraints.push(where('taggedMemberIds', 'array-contains', options.memberId));
  }

  if (options?.year != null) {
    constraints.push(where('memoryYear', '==', options.year));
  }

  constraints.push(orderBy(sortBy, 'desc'));

  if (options?.cursor && typeof options.cursor !== 'number') {
    constraints.push(startAfter(options.cursor));
  }

  // Fetch pageSize + 1 to determine exact hasMore without an extra count read
  constraints.push(limit(pageSize + 1));

  try {
    const q = query(collection(db, POSTS_COLLECTION), ...constraints);
    const snapshot = await getDocs(q);
    const hasMore = snapshot.docs.length > pageSize;
    const pageDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const items = pageDocs.map((d) =>
      mapPostDoc(d.id, d.data() as Record<string, unknown>)
    );
    const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;

    return { items, nextCursor, hasMore };
  } catch (error) {
    // Graceful fallback while composite indexes from firestore.indexes.json are being deployed
    if (isMissingIndexError(error)) {
      console.warn(
        '[MEXICANA] Firestore composite index for posts query is not active yet. Deploy firestore.indexes.json for indexed pagination.'
      );
      try {
        const offset = typeof options?.cursor === 'number' ? options.cursor : 0;
        const fallbackQuery = query(
          collection(db, POSTS_COLLECTION),
          where('status', '==', 'published'),
          limit(100)
        );
        const fallbackSnap = await getDocs(fallbackQuery);
        const allMapped = fallbackSnap.docs.map((d) =>
          mapPostDoc(d.id, d.data() as Record<string, unknown>)
        );
        const filtered = sortPosts(
          filterPostsInMemory(allMapped, {
            mediaType,
            albumId: options?.albumId ?? null,
            memberId: options?.memberId ?? null,
            year: options?.year ?? null,
          }),
          sortBy
        );
        const items = filtered.slice(offset, offset + pageSize);
        const hasMore = offset + items.length < filtered.length;
        return {
          items,
          nextCursor: hasMore ? offset + items.length : null,
          hasMore,
          total: filtered.length,
        };
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.LIST, POSTS_COLLECTION);
      }
    }
    handleFirestoreError(error, OperationType.LIST, POSTS_COLLECTION);
  }
}

/**
 * Fetches latest published posts for the Homepage (default 6).
 */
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
    60_000
  );
}

/**
 * Fetches published featured posts ordered by publishedAt desc.
 */
export async function fetchFeaturedPosts(limitCount = 6): Promise<Post[]> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    `posts:featured:${limitCount}`,
    async () => {
      try {
        const q = query(
          collection(firestore, POSTS_COLLECTION),
          where('status', '==', 'published'),
          where('isFeatured', '==', true),
          orderBy('publishedAt', 'desc'),
          limit(limitCount)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) =>
          mapPostDoc(d.id, d.data() as Record<string, unknown>)
        );
      } catch (error) {
        if (isMissingIndexError(error)) {
          const latest = await fetchPublishedPostsPage({ pageSize: 50 });
          return latest.items.filter((p) => p.isFeatured).slice(0, limitCount);
        }
        handleFirestoreError(error, OperationType.LIST, POSTS_COLLECTION);
      }
    },
    60_000
  );
}

/**
 * Fetches a single published post by document ID.
 * Returns null if the post does not exist or is still in draft status.
 */
export async function fetchPostById(postId: string): Promise<Post | null> {
  const normalized = postId.trim();
  if (!normalized || !SCHEMA_LIMITS.idPattern.test(normalized)) {
    return null;
  }

  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    `posts:id:${normalized}`,
    async () => {
      try {
        const snap = await getDoc(doc(firestore, POSTS_COLLECTION, normalized));
        if (!snap.exists()) return null;
        const post = mapPostDoc(snap.id, snap.data() as Record<string, unknown>);
        return post.status === 'published' ? post : null;
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          return null;
        }
        handleFirestoreError(error, OperationType.GET, `${POSTS_COLLECTION}/${normalized}`);
      }
    },
    60_000
  );
}

/**
 * Fetches published posts associated with a member (taggedMemberIds array-contains).
 */
export async function fetchPostsByMember(memberId: string, maxPosts = 50): Promise<Post[]> {
  return getOrFetch(
    `posts:member:${memberId}:${maxPosts}`,
    async () => {
      const page = await fetchPublishedPostsPage({
        memberId,
        sortBy: 'memoryDate',
        pageSize: maxPosts,
      });
      return page.items;
    },
    60_000
  );
}

/**
 * Fetches published posts associated with an album.
 */
export async function fetchPostsByAlbum(albumId: string, maxPosts = 50): Promise<Post[]> {
  return getOrFetch(
    `posts:album:${albumId}:${maxPosts}`,
    async () => {
      const page = await fetchPublishedPostsPage({
        albumId,
        sortBy: 'memoryDate',
        pageSize: maxPosts,
      });
      return page.items;
    },
    60_000
  );
}

/**
 * Fetches published posts ordered chronologically by memoryDate desc for Memories timeline
 * or archive stats computation (bounded to 100 docs).
 */
export async function fetchMemoriesPosts(options?: {
  year?: number | null;
  limitCount?: number;
}): Promise<Post[]> {
  const yearKey = options?.year ?? 'all';
  const limitCount = options?.limitCount ?? 100;

  return getOrFetch(
    `posts:memories:${yearKey}:${limitCount}`,
    async () => {
      const page = await fetchPublishedPostsPage({
        year: options?.year ?? null,
        sortBy: 'memoryDate',
        pageSize: limitCount,
      });
      return page.items;
    },
    60_000
  );
}

/**
 * Finds up to `limitCount` related published posts sharing an album or tagged members.
 */
export async function fetchRelatedPosts(post: Post, limitCount = 3): Promise<Post[]> {
  const candidateMap = new Map<string, Post>();

  if (post.albumId) {
    const albumPosts = await fetchPostsByAlbum(post.albumId, 12);
    for (const p of albumPosts) {
      if (p.id !== post.id) candidateMap.set(p.id, p);
    }
  }

  if (candidateMap.size < limitCount) {
    const recent = await fetchLatestPosts(12);
    for (const p of recent) {
      if (p.id !== post.id && !candidateMap.has(p.id)) {
        candidateMap.set(p.id, p);
      }
    }
  }

  const scored = Array.from(candidateMap.values())
    .map((candidate) => {
      let score = 0;
      if (post.albumId && candidate.albumId === post.albumId) score += 3;
      const sharedMembers = candidate.taggedMemberIds.filter((id) =>
        post.taggedMemberIds.includes(id)
      ).length;
      score += sharedMembers;
      return { candidate, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.candidate.memoryDate).getTime() - new Date(a.candidate.memoryDate).getTime();
    });

  return scored.slice(0, limitCount).map((entry) => entry.candidate);
}

// -----------------------------------------------------------------------------
// Administrator-only mutation helpers (prepared for Step 7; gated by auth + rules)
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

export async function createPostAdmin(input: PostWriteInput): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const boundedMedia = input.media
    .slice(0, SCHEMA_LIMITS.postMaxMedia)
    .map((m, idx) => serializeMediaForFirestore(m, idx))
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const derived = derivePostMediaMetadata(input.media.slice(0, SCHEMA_LIMITS.postMaxMedia));
  const memoryTs = isoToTimestamp(input.memoryDate);
  if (!memoryTs) {
    throw new Error('A valid memoryDate is required.');
  }
  const memoryYear = memoryTs.toDate().getUTCFullYear();
  const publishedAt =
    input.status === 'published'
      ? input.publishedAt
        ? isoToTimestamp(input.publishedAt)
        : serverTimestamp()
      : null;

  const trimmedCaption = input.caption.trim().slice(0, SCHEMA_LIMITS.postCaptionMaxLength);
  // Firestore rules require non-empty string caption; store single space when blank
  // (trimmed back to '' on read in mapPostDoc).
  const persistedCaption = trimmedCaption.length > 0 ? trimmedCaption : ' ';

  const path = `${POSTS_COLLECTION}/${input.id}`;
  try {
    await setDoc(doc(db, POSTS_COLLECTION, input.id), {
      caption: persistedCaption,
      media: boundedMedia,
      hasImages: derived.hasImages,
      hasVideos: derived.hasVideos,
      mediaTypes: derived.mediaTypes,
      photoCount: derived.photoCount,
      videoCount: derived.videoCount,
      taggedMemberIds: input.taggedMemberIds.slice(0, SCHEMA_LIMITS.postMaxTaggedMembers),
      albumId: input.albumId ?? null,
      location: input.location
        ? input.location.trim().slice(0, SCHEMA_LIMITS.postLocationMaxLength)
        : null,
      memoryDate: memoryTs,
      memoryYear,
      publishedAt,
      isFeatured: Boolean(input.isFeatured),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    invalidateCacheByPrefix('posts:');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePostAdmin(
  postId: string,
  updates: Partial<Omit<PostWriteInput, 'id'>>
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${POSTS_COLLECTION}/${postId}`;
  const docUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (typeof updates.caption === 'string') {
    const trimmedCaption = updates.caption.trim().slice(0, SCHEMA_LIMITS.postCaptionMaxLength);
    docUpdates.caption = trimmedCaption.length > 0 ? trimmedCaption : ' ';
  }
  if (updates.media) {
    const sliced = updates.media.slice(0, SCHEMA_LIMITS.postMaxMedia);
    const derived = derivePostMediaMetadata(sliced);
    docUpdates.media = sliced
      .map((m, idx) => serializeMediaForFirestore(m, idx))
      .filter((m): m is NonNullable<typeof m> => m !== null);
    docUpdates.hasImages = derived.hasImages;
    docUpdates.hasVideos = derived.hasVideos;
    docUpdates.mediaTypes = derived.mediaTypes;
    docUpdates.photoCount = derived.photoCount;
    docUpdates.videoCount = derived.videoCount;
  }
  if (updates.taggedMemberIds) {
    docUpdates.taggedMemberIds = updates.taggedMemberIds.slice(0, SCHEMA_LIMITS.postMaxTaggedMembers);
  }
  if ('albumId' in updates) docUpdates.albumId = updates.albumId ?? null;
  if ('location' in updates) {
    docUpdates.location = updates.location
      ? updates.location.trim().slice(0, SCHEMA_LIMITS.postLocationMaxLength)
      : null;
  }
  if (updates.memoryDate) {
    const ts = isoToTimestamp(updates.memoryDate);
    if (ts) {
      docUpdates.memoryDate = ts;
      docUpdates.memoryYear = ts.toDate().getUTCFullYear();
    }
  }
  if (typeof updates.isFeatured === 'boolean') docUpdates.isFeatured = updates.isFeatured;
  if (updates.status) {
    docUpdates.status = updates.status;
    if (updates.status === 'published') {
      if (updates.publishedAt) {
        docUpdates.publishedAt = isoToTimestamp(updates.publishedAt) ?? serverTimestamp();
      } else {
        docUpdates.publishedAt = serverTimestamp();
      }
    } else if (updates.status === 'draft') {
      docUpdates.publishedAt = null;
    }
  }

  try {
    await updateDoc(doc(db, POSTS_COLLECTION, postId), docUpdates);
    invalidateCacheByPrefix('posts:');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePostAdmin(postId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${POSTS_COLLECTION}/${postId}`;
  try {
    await deleteDoc(doc(db, POSTS_COLLECTION, postId));
    invalidateCacheByPrefix('posts:');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Step 7 Administrator Read, Count, Transition & Safe Cleanup Helpers
// -----------------------------------------------------------------------------

export interface AdminDashboardSummary {
  totalPosts: number;
  publishedPosts: number;
  draftPosts: number;
  totalMembers: number;
  totalAlbums: number;
  recentPosts: Post[];
}

/**
 * Fetches real Firestore-derived summary counts using efficient aggregation
 * queries (`getCountFromServer`) alongside the 5 most recently updated posts.
 */
export async function fetchDashboardSummaryAdmin(): Promise<AdminDashboardSummary> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }

  const postsRef = collection(db, POSTS_COLLECTION);
  const membersRef = collection(db, 'members');
  const albumsRef = collection(db, 'albums');

  const [
    totalPostsSnap,
    publishedPostsSnap,
    draftPostsSnap,
    totalMembersSnap,
    totalAlbumsSnap,
    recentPostsSnap,
  ] = await Promise.all([
    getCountFromServer(postsRef),
    getCountFromServer(query(postsRef, where('status', '==', 'published'))),
    getCountFromServer(query(postsRef, where('status', '==', 'draft'))),
    getCountFromServer(membersRef),
    getCountFromServer(albumsRef),
    getDocs(query(postsRef, orderBy('updatedAt', 'desc'), limit(5))),
  ]);

  return {
    totalPosts: totalPostsSnap.data().count,
    publishedPosts: publishedPostsSnap.data().count,
    draftPosts: draftPostsSnap.data().count,
    totalMembers: totalMembersSnap.data().count,
    totalAlbums: totalAlbumsSnap.data().count,
    recentPosts: recentPostsSnap.docs.map((d) =>
      mapPostDoc(d.id, d.data() as Record<string, unknown>, { allowAuthenticated: true })
    ),
  };
}

/**
 * Fetches all administrator posts (both draft and published) ordered by updatedAt desc.
 */
export async function fetchAllPostsAdmin(maxCount = 200): Promise<Post[]> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  try {
    const q = query(
      collection(db, POSTS_COLLECTION),
      orderBy('updatedAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapPostDoc(d.id, d.data() as Record<string, unknown>, { allowAuthenticated: true })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, POSTS_COLLECTION);
  }
}

/**
 * Fetches a single post by ID for administrator editing or draft preview.
 */
export async function fetchPostByIdAdmin(postId: string): Promise<Post | null> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const normalized = postId.trim();
  if (!normalized || !SCHEMA_LIMITS.idPattern.test(normalized)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, POSTS_COLLECTION, normalized));
    if (!snap.exists()) return null;
    return mapPostDoc(snap.id, snap.data() as Record<string, unknown>, {
      allowAuthenticated: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${POSTS_COLLECTION}/${normalized}`);
  }
}

/**
 * Transitions any authenticated draft media items to public `upload` delivery
 * before publishing a post so published posts always satisfy firestore.rules.
 */
export async function ensureMediaPublishedForPost(
  media: MediaItem[]
): Promise<MediaItem[]> {
  const result: MediaItem[] = [];
  for (const item of media) {
    if (item.deliveryType === 'authenticated' && item.publicId) {
      const transitioned = await publishDraftCloudinaryAsset({
        publicId: item.publicId,
        resourceType: item.resourceType,
      });
      result.push({
        ...item,
        deliveryType: 'upload',
        secureUrl: transitioned.secureUrl || item.secureUrl,
      });
    } else {
      result.push(item);
    }
  }
  return result;
}

export async function publishPostQuickAdmin(post: Post): Promise<void> {
  const publicMedia = await ensureMediaPublishedForPost(post.media);
  await updatePostAdmin(post.id, {
    media: publicMedia,
    status: 'published',
    publishedAt: post.publishedAt ?? undefined,
  });
}

export async function unpublishPostAdmin(postId: string): Promise<void> {
  await updatePostAdmin(postId, {
    status: 'draft',
    publishedAt: null,
  });
}

export interface CleanupFailure {
  publicId: string;
  resourceType: 'image' | 'video';
  deliveryType: 'upload' | 'authenticated';
  reason: string;
}

/**
 * Safe permanent post deletion workflow:
 * 1. Delete Firestore document first (immediately removes from public & admin views).
 * 2. Attempt server-verified Cloudinary deletion for each unique mexicana/ asset.
 *    Server checks Firestore references and refuses deletion (409) if shared elsewhere.
 * 3. Collect genuinely failed cleanups so the UI never falsely claims complete cleanup
 *    and can offer an explicit Retry Cleanup action.
 */
export async function deletePostWithCleanupAdmin(
  post: Post
): Promise<{ deletedPost: boolean; failedCleanups: CleanupFailure[]; skippedSharedCount: number }> {
  await deletePostAdmin(post.id);

  const uniqueAssets = new Map<string, MediaItem>();
  for (const item of post.media) {
    if (item.publicId && item.publicId.startsWith('mexicana/')) {
      uniqueAssets.set(item.publicId, item);
    }
  }

  const failedCleanups: CleanupFailure[] = [];
  let skippedSharedCount = 0;

  for (const asset of uniqueAssets.values()) {
    try {
      await deleteCloudinaryMedia({
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloudinary cleanup failed.';
      if (msg.toLowerCase().includes('still referenced')) {
        skippedSharedCount += 1;
      } else {
        failedCleanups.push({
          publicId: asset.publicId,
          resourceType: asset.resourceType,
          deliveryType: asset.deliveryType,
          reason: msg,
        });
      }
    }
  }

  return { deletedPost: true, failedCleanups, skippedSharedCount };
}

/**
 * Retries any failed Cloudinary asset cleanup operations.
 */
export async function retryCloudinaryCleanupsAdmin(
  failures: CleanupFailure[]
): Promise<{ remainingFailures: CleanupFailure[]; resolvedCount: number }> {
  const remainingFailures: CleanupFailure[] = [];
  let resolvedCount = 0;

  for (const item of failures) {
    try {
      await deleteCloudinaryMedia({
        publicId: item.publicId,
        resourceType: item.resourceType,
        deliveryType: item.deliveryType,
      });
      resolvedCount += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cleanup retry failed.';
      if (msg.toLowerCase().includes('still referenced')) {
        resolvedCount += 1;
      } else {
        remainingFailures.push({ ...item, reason: msg });
      }
    }
  }

  return { remainingFailures, resolvedCount };
}
