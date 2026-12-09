import type {
  Album,
  GalleryMediaEntry,
  MediaFilter,
  Post,
  TimelineYearGroup,
} from '../types';

/**
 * Pure derivation: flattens published posts into GalleryMediaEntry items
 * linked back to their parent post and optional album. Zero duplicate gallery dataset.
 */
export function deriveGalleryFromPosts(
  posts: Post[],
  albums: Album[],
  options?: { mediaType?: MediaFilter }
): GalleryMediaEntry[] {
  const mediaType = options?.mediaType ?? 'all';
  const albumsMap = new Map(albums.map((album) => [album.id, album]));
  const flattened: GalleryMediaEntry[] = [];

  for (const post of posts) {
    const album = post.albumId ? albumsMap.get(post.albumId) ?? null : null;
    const sortedMedia = [...post.media].sort(
      (a, b) => (a.order ?? a.displayOrder ?? 0) - (b.order ?? b.displayOrder ?? 0)
    );

    for (const media of sortedMedia) {
      if (media.deliveryType === 'authenticated') continue;
      if (mediaType !== 'all' && media.resourceType !== mediaType) continue;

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

  return flattened;
}

/**
 * Pure derivation: groups published posts chronologically by memoryDate (Year -> Month -> Posts).
 */
export function deriveTimelineFromPosts(
  posts: Post[],
  selectedYear?: number | null
): {
  availableYears: number[];
  groups: TimelineYearGroup[];
  totalMemories: number;
} {
  const sorted = [...posts].sort(
    (a, b) => new Date(b.memoryDate).getTime() - new Date(a.memoryDate).getTime()
  );

  const yearSet = new Set(sorted.map((post) => post.memoryYear));
  const availableYears = Array.from(yearSet).sort((a, b) => b - a);

  const filtered =
    selectedYear != null
      ? sorted.filter((post) => post.memoryYear === selectedYear)
      : sorted;

  const yearMap = new Map<
    number,
    Map<string, { monthLabel: string; posts: Post[] }>
  >();

  for (const post of filtered) {
    const date = new Date(post.memoryDate);
    if (Number.isNaN(date.getTime())) continue;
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
 * Pure derivation: splits member-associated posts into photos, videos, and related albums.
 */
export function deriveMemberMemoriesFromPosts(
  memberPosts: Post[],
  publishedAlbums: Album[]
): {
  posts: Post[];
  photos: GalleryMediaEntry[];
  videos: GalleryMediaEntry[];
  albums: Album[];
} {
  const allMedia = deriveGalleryFromPosts(memberPosts, publishedAlbums);
  const photos = allMedia.filter((entry) => entry.media.resourceType === 'image');
  const videos = allMedia.filter((entry) => entry.media.resourceType === 'video');

  const albumIds = new Set(
    memberPosts.map((post) => post.albumId).filter((id): id is string => Boolean(id))
  );
  const albums = publishedAlbums.filter((album) => albumIds.has(album.id));

  return {
    posts: memberPosts,
    photos,
    videos,
    albums,
  };
}

/**
 * Pure derivation: computes archive statistics from live Firestore collections.
 */
export function deriveArchiveStats(params: {
  memberCount: number;
  posts: Post[];
  albumCount: number;
}): {
  members: number;
  memories: number;
  albums: number;
  photos: number;
  videos: number;
} {
  let photos = 0;
  let videos = 0;
  for (const post of params.posts) {
    for (const item of post.media) {
      if (item.resourceType === 'video') videos += 1;
      else photos += 1;
    }
  }

  return {
    members: params.memberCount,
    memories: params.posts.length,
    albums: params.albumCount,
    photos,
    videos,
  };
}
