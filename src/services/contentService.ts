import {
  mockAlbums,
  mockMembers,
  mockPosts,
  mockSiteSettings,
} from '../data/mockData';
import type {
  Album,
  GalleryMediaEntry,
  MediaFilter,
  Member,
  Post,
  SiteSettings,
  TimelineYearGroup,
} from '../types';

function byPublishedDesc(a: Post, b: Post): number {
  const timeA = new Date(a.publishedAt ?? a.createdAt).getTime();
  const timeB = new Date(b.publishedAt ?? b.createdAt).getTime();
  return timeB - timeA;
}

function byMemoryDateDesc(a: Post, b: Post): number {
  return new Date(b.memoryDate).getTime() - new Date(a.memoryDate).getTime();
}

export function getSiteSettings(): SiteSettings {
  return mockSiteSettings;
}

/**
 * Returns all published posts sorted newest published first (or by memoryDate).
 */
export function getPublishedPosts(options?: {
  mediaType?: MediaFilter;
  albumId?: string | null;
  memberId?: string | null;
  year?: number | null;
  sortBy?: 'publishedAt' | 'memoryDate';
  offset?: number;
  limit?: number;
}): { items: Post[]; total: number; hasMore: boolean } {
  const mediaType = options?.mediaType ?? 'all';
  const sortBy = options?.sortBy ?? 'publishedAt';

  let filtered = mockPosts.filter((post) => post.status === 'published');

  if (mediaType !== 'all') {
    filtered = filtered.filter((post) =>
      post.media.some((item) => item.resourceType === mediaType)
    );
  }

  if (options?.albumId) {
    filtered = filtered.filter((post) => post.albumId === options.albumId);
  }

  if (options?.memberId) {
    filtered = filtered.filter((post) =>
      post.taggedMemberIds.includes(options.memberId!)
    );
  }

  if (options?.year != null) {
    filtered = filtered.filter((post) => post.memoryYear === options.year);
  }

  filtered = [...filtered].sort(
    sortBy === 'memoryDate' ? byMemoryDateDesc : byPublishedDesc
  );

  const total = filtered.length;
  const offset = options?.offset ?? 0;
  const limit = options?.limit ?? total;
  const items = filtered.slice(offset, offset + limit);

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

export function getPostById(postId: string): Post | null {
  return (
    mockPosts.find(
      (post) => post.status === 'published' && post.id === postId
    ) ?? null
  );
}

export function getRelatedPosts(post: Post, limit = 3): Post[] {
  const published = mockPosts
    .filter((candidate) => candidate.status === 'published' && candidate.id !== post.id)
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
      return byMemoryDateDesc(a.candidate, b.candidate);
    });

  return published.slice(0, limit).map((entry) => entry.candidate);
}

export function getPublishedMembers(): Member[] {
  return [...mockMembers]
    .filter((member) => member.status === 'published')
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function getMemberByIdOrSlug(idOrSlug: string): Member | null {
  return (
    mockMembers.find(
      (member) =>
        member.status === 'published' &&
        (member.slug === idOrSlug || member.id === idOrSlug)
    ) ?? null
  );
}

export function getMembersByIds(memberIds: string[]): Member[] {
  const idSet = new Set(memberIds);
  return getPublishedMembers().filter((member) => idSet.has(member.id));
}

/**
 * Returns published albums with real mediaCount / photoCount / videoCount
 * dynamically derived from published posts (single source of truth).
 */
export function getPublishedAlbums(): Album[] {
  const publishedPosts = mockPosts.filter((post) => post.status === 'published');

  return [...mockAlbums]
    .filter((album) => album.status === 'published')
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((album) => {
      const associatedPosts = publishedPosts.filter(
        (post) => post.albumId === album.id
      );
      let photoCount = 0;
      let videoCount = 0;
      for (const post of associatedPosts) {
        for (const item of post.media) {
          if (item.resourceType === 'video') videoCount += 1;
          else photoCount += 1;
        }
      }

      return {
        ...album,
        mediaCount: photoCount + videoCount,
        photoCount,
        videoCount,
      };
    });
}

export function getAlbumByIdOrSlug(idOrSlug: string): Album | null {
  return (
    getPublishedAlbums().find(
      (album) => album.slug === idOrSlug || album.id === idOrSlug
    ) ?? null
  );
}

/**
 * Derives Gallery media items directly from published posts (zero duplicate gallery dataset).
 */
export function getGalleryItems(options?: {
  mediaType?: MediaFilter;
  albumId?: string | null;
  memberId?: string | null;
  offset?: number;
  limit?: number;
}): { items: GalleryMediaEntry[]; total: number; hasMore: boolean } {
  const mediaType = options?.mediaType ?? 'all';
  const albumsMap = new Map(getPublishedAlbums().map((album) => [album.id, album]));

  const { items: posts } = getPublishedPosts({
    albumId: options?.albumId ?? null,
    memberId: options?.memberId ?? null,
    sortBy: 'publishedAt',
  });

  const flattened: GalleryMediaEntry[] = [];

  for (const post of posts) {
    const album = post.albumId ? albumsMap.get(post.albumId) ?? null : null;
    const sortedMedia = [...post.media].sort((a, b) => a.order - b.order);

    for (const media of sortedMedia) {
      if (mediaType !== 'all' && media.resourceType !== mediaType) {
        continue;
      }
      flattened.push({
        key: `${post.id}-${media.id}`,
        media,
        postId: post.id,
        postCaption: post.caption,
        memoryDate: post.memoryDate,
        location: post.location,
        albumId: album?.id ?? null,
        albumSlug: album?.slug ?? null,
        albumTitle: album?.title ?? null,
      });
    }
  }

  const total = flattened.length;
  const offset = options?.offset ?? 0;
  const limit = options?.limit ?? total;
  const items = flattened.slice(offset, offset + limit);

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}

/**
 * Derives all memories for a single member from existing post relationships.
 */
export function getMemberMemories(memberId: string): {
  posts: Post[];
  photos: GalleryMediaEntry[];
  videos: GalleryMediaEntry[];
  albums: Album[];
} {
  const { items: posts } = getPublishedPosts({
    memberId,
    sortBy: 'memoryDate',
  });
  const { items: allMedia } = getGalleryItems({ memberId });

  const photos = allMedia.filter((entry) => entry.media.resourceType === 'image');
  const videos = allMedia.filter((entry) => entry.media.resourceType === 'video');

  const albumIds = new Set(
    posts.map((post) => post.albumId).filter((id): id is string => Boolean(id))
  );
  const albums = getPublishedAlbums().filter((album) => albumIds.has(album.id));

  return { posts, photos, videos, albums };
}

/**
 * Groups published posts chronologically by memoryDate (Year -> Month -> Posts).
 */
export function getMemoriesTimeline(selectedYear?: number | null): {
  availableYears: number[];
  groups: TimelineYearGroup[];
  totalMemories: number;
} {
  const { items: allPublished } = getPublishedPosts({ sortBy: 'memoryDate' });
  const yearSet = new Set(allPublished.map((post) => post.memoryYear));
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const filtered =
    selectedYear != null
      ? allPublished.filter((post) => post.memoryYear === selectedYear)
      : allPublished;

  const yearMap = new Map<number, Map<string, { monthLabel: string; posts: Post[] }>>();

  for (const post of filtered) {
    const date = new Date(post.memoryDate);
    const year = post.memoryYear;
    const monthIndex = date.getUTCMonth();
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const monthLabel = new Intl.DateTimeFormat('en-US', {
      month: 'long',
      timeZone: 'UTC',
    }).format(date);

    if (!yearMap.has(year)) {
      yearMap.set(year, new Map());
    }
    const months = yearMap.get(year)!;
    if (!months.has(monthKey)) {
      months.set(monthKey, { monthLabel, posts: [] });
    }
    months.get(monthKey)!.posts.push(post);
  }

  const groups: TimelineYearGroup[] = Array.from(yearMap.entries())
    .sort(([a], [b]) => b - a)
    .map(([year, monthsMap]) => ({
      year,
      months: Array.from(monthsMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([monthKey, value]) => ({
          monthKey,
          monthLabel: value.monthLabel,
          posts: value.posts,
        })),
    }));

  return {
    availableYears,
    groups,
    totalMemories: filtered.length,
  };
}

/**
 * Computes archive statistics directly from published mock data (used on About Us).
 */
export function getArchiveStats(): {
  members: number;
  memories: number;
  albums: number;
  photos: number;
  videos: number;
} {
  const members = getPublishedMembers().length;
  const { items: posts } = getPublishedPosts();
  const albums = getPublishedAlbums().length;

  let photos = 0;
  let videos = 0;
  for (const post of posts) {
    for (const item of post.media) {
      if (item.resourceType === 'video') videos += 1;
      else photos += 1;
    }
  }

  return {
    members,
    memories: posts.length,
    albums,
    photos,
    videos,
  };
}
