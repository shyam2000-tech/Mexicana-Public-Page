import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from '../lib/firestoreErrors';
import type { Album, AlbumCategory, Post, PublicationStatus } from '../types';
import {
  isoToTimestamp,
  mapAlbumDoc,
  SCHEMA_LIMITS,
  serializeMediaForFirestore,
} from './firestoreConverters';
import { deleteCloudinaryMedia } from './mediaService';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

const ALBUMS_COLLECTION = 'albums';
const MAX_ALBUMS_LIMIT = 50;

function isMissingIndexError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('requires an index') || msg.includes('failed-precondition');
}

/**
 * Computes photoCount, videoCount, and mediaCount for albums dynamically
 * from associated published posts (no duplicated media arrays).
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

/**
 * Fetches published albums ordered by displayOrder.
 */
export async function fetchPublishedAlbums(): Promise<Album[]> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    'albums:published',
    async () => {
      try {
        const q = query(
          collection(firestore, ALBUMS_COLLECTION),
          where('status', '==', 'published'),
          orderBy('displayOrder', 'asc'),
          limit(MAX_ALBUMS_LIMIT)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) =>
          mapAlbumDoc(d.id, d.data() as Record<string, unknown>)
        );
      } catch (error) {
        if (isMissingIndexError(error)) {
          console.warn(
            '[MEXICANA] Firestore composite index for albums(status, displayOrder) is not active yet. Deploy firestore.indexes.json for optimal query performance.'
          );
          try {
            const fallbackQuery = query(
              collection(firestore, ALBUMS_COLLECTION),
              where('status', '==', 'published'),
              limit(MAX_ALBUMS_LIMIT)
            );
            const fallbackSnap = await getDocs(fallbackQuery);
            return fallbackSnap.docs
              .map((d) => mapAlbumDoc(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => a.displayOrder - b.displayOrder);
          } catch (fallbackError) {
            handleFirestoreError(fallbackError, OperationType.LIST, ALBUMS_COLLECTION);
          }
        }
        handleFirestoreError(error, OperationType.LIST, ALBUMS_COLLECTION);
      }
    },
    90_000
  );
}

/**
 * Fetches featured published albums for the homepage (default 4).
 */
export async function fetchFeaturedAlbums(limitCount = 4): Promise<Album[]> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    `albums:featured:${limitCount}`,
    async () => {
      try {
        const q = query(
          collection(firestore, ALBUMS_COLLECTION),
          where('status', '==', 'published'),
          where('isFeatured', '==', true),
          orderBy('displayOrder', 'asc'),
          limit(limitCount)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) =>
          mapAlbumDoc(d.id, d.data() as Record<string, unknown>)
        );
      } catch (error) {
        if (isMissingIndexError(error)) {
          const allPublished = await fetchPublishedAlbums();
          return allPublished.filter((a) => a.isFeatured).slice(0, limitCount);
        }
        handleFirestoreError(error, OperationType.LIST, ALBUMS_COLLECTION);
      }
    },
    90_000
  );
}

/**
 * Fetches a single published album by slug or Firestore document ID.
 */
export async function fetchAlbumByIdOrSlug(idOrSlug: string): Promise<Album | null> {
  const normalized = idOrSlug.trim();
  if (!normalized) return null;

  if (!db) {
    throw new Error('firebase-not-configured');
  }

  const published = await fetchPublishedAlbums();
  const matched = published.find(
    (album) => album.slug === normalized || album.id === normalized
  );
  if (matched) return matched;

  if (!SCHEMA_LIMITS.idPattern.test(normalized)) {
    return null;
  }

  try {
    const snap = await getDoc(doc(db, ALBUMS_COLLECTION, normalized));
    if (!snap.exists()) return null;
    const mapped = mapAlbumDoc(snap.id, snap.data() as Record<string, unknown>);
    return mapped.status === 'published' ? mapped : null;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `${ALBUMS_COLLECTION}/${normalized}`);
  }
}

// -----------------------------------------------------------------------------
// Administrator-only mutation helpers (prepared for Step 7; gated by auth + rules)
// -----------------------------------------------------------------------------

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

export async function createAlbumAdmin(input: AlbumWriteInput): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${ALBUMS_COLLECTION}/${input.id}`;
  try {
    await setDoc(doc(db, ALBUMS_COLLECTION, input.id), {
      slug: input.slug.trim().slice(0, SCHEMA_LIMITS.slugMaxLength),
      title: input.title.trim().slice(0, SCHEMA_LIMITS.albumTitleMaxLength),
      category: input.category,
      description: input.description
        ? input.description.trim().slice(0, SCHEMA_LIMITS.albumDescriptionMaxLength)
        : null,
      coverImage: serializeMediaForFirestore(input.coverImage, 0),
      coverIsShared: Boolean(input.coverIsShared),
      startDate: isoToTimestamp(input.startDate),
      endDate: isoToTimestamp(input.endDate),
      displayOrder: Math.max(0, Math.round(input.displayOrder)),
      isFeatured: Boolean(input.isFeatured),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    invalidateCacheByPrefix('albums:');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAlbumAdmin(
  albumId: string,
  updates: Partial<Omit<AlbumWriteInput, 'id'>>
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${ALBUMS_COLLECTION}/${albumId}`;
  const docUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof updates.slug === 'string') {
    docUpdates.slug = updates.slug.trim().slice(0, SCHEMA_LIMITS.slugMaxLength);
  }
  if (typeof updates.title === 'string') {
    docUpdates.title = updates.title.trim().slice(0, SCHEMA_LIMITS.albumTitleMaxLength);
  }
  if (updates.category) {
    docUpdates.category = updates.category;
  }
  if ('description' in updates) {
    docUpdates.description = updates.description
      ? updates.description.trim().slice(0, SCHEMA_LIMITS.albumDescriptionMaxLength)
      : null;
  }
  if ('coverImage' in updates) {
    docUpdates.coverImage = serializeMediaForFirestore(updates.coverImage, 0);
  }
  if (typeof updates.coverIsShared === 'boolean') {
    docUpdates.coverIsShared = updates.coverIsShared;
  }
  if ('startDate' in updates) {
    docUpdates.startDate = isoToTimestamp(updates.startDate ?? null);
  }
  if ('endDate' in updates) {
    docUpdates.endDate = isoToTimestamp(updates.endDate ?? null);
  }
  if (typeof updates.displayOrder === 'number') {
    docUpdates.displayOrder = Math.max(0, Math.round(updates.displayOrder));
  }
  if (typeof updates.isFeatured === 'boolean') {
    docUpdates.isFeatured = updates.isFeatured;
  }
  if (updates.status) {
    docUpdates.status = updates.status;
  }
  try {
    await updateDoc(doc(db, ALBUMS_COLLECTION, albumId), docUpdates);
    invalidateCacheByPrefix('albums:');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes only the album document; never automatically deletes associated posts.
 */
export async function deleteAlbumAdmin(albumId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${ALBUMS_COLLECTION}/${albumId}`;
  try {
    await deleteDoc(doc(db, ALBUMS_COLLECTION, albumId));
    invalidateCacheByPrefix('albums:');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Fetches all albums (both draft and published) ordered by displayOrder for admin management.
 */
export async function fetchAllAlbumsAdmin(): Promise<Album[]> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  try {
    const q = query(
      collection(db, ALBUMS_COLLECTION),
      orderBy('displayOrder', 'asc'),
      limit(MAX_ALBUMS_LIMIT)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapAlbumDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ALBUMS_COLLECTION);
  }
}

/**
 * Associates or removes a post from an album without touching the post's media.
 */
export async function assignPostToAlbumAdmin(
  postId: string,
  albumId: string | null
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  try {
    await updateDoc(doc(db, 'posts', postId), {
      albumId,
      updatedAt: serverTimestamp(),
    });
    invalidateCacheByPrefix('posts:');
    invalidateCacheByPrefix('albums:');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

/**
 * Safe album deletion workflow:
 * 1. Detach any posts referencing the album (`albumId: null`) without deleting posts or media.
 * 2. Delete the album document from Firestore.
 * 3. Delete the cover asset from Cloudinary ONLY if `!coverIsShared` and unreferenced elsewhere.
 */
export async function deleteAlbumSafelyAdmin(
  album: Album,
  associatedPostIds: string[]
): Promise<{ deletedAlbum: boolean; detachedPostCount: number; cleanupWarning?: string }> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }

  if (associatedPostIds.length > 0) {
    const batch = writeBatch(db);
    for (const postId of associatedPostIds) {
      batch.update(doc(db, 'posts', postId), {
        albumId: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  await deleteAlbumAdmin(album.id);
  invalidateCacheByPrefix('posts:');

  if (
    !album.coverIsShared &&
    album.coverMedia?.publicId &&
    album.coverMedia.publicId.startsWith('mexicana/')
  ) {
    try {
      await deleteCloudinaryMedia({
        publicId: album.coverMedia.publicId,
        resourceType: album.coverMedia.resourceType,
        deliveryType: album.coverMedia.deliveryType,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Album cover cleanup failed.';
      if (!msg.toLowerCase().includes('still referenced')) {
        return {
          deletedAlbum: true,
          detachedPostCount: associatedPostIds.length,
          cleanupWarning: msg,
        };
      }
    }
  }

  return { deletedAlbum: true, detachedPostCount: associatedPostIds.length };
}
