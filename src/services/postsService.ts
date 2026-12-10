import type {
  MediaFilter,
  MediaItem,
  MediaResourceType,
  PaginatedResult,
  Post,
  PublicationStatus,
} from '../types';

export type PostCursor = number;

const DB_UNAVAILABLE_ERROR =
  'Database connectivity is temporarily unavailable during the MongoDB migration.';

export async function fetchPublishedPostsPage(_options?: {
  mediaType?: MediaFilter;
  albumId?: string | null;
  memberId?: string | null;
  year?: number | null;
  sortBy?: 'publishedAt' | 'memoryDate';
  pageSize?: number;
  cursor?: PostCursor | null;
}): Promise<PaginatedResult<Post, PostCursor>> {
  return { items: [], nextCursor: null, hasMore: false, total: 0 };
}

export async function fetchLatestPosts(_limitCount = 6): Promise<Post[]> {
  return [];
}

export async function fetchFeaturedPosts(_limitCount = 6): Promise<Post[]> {
  return [];
}

export async function fetchPostById(_postId: string): Promise<Post | null> {
  return null;
}

export async function fetchPostsByMember(
  _memberId: string,
  _maxPosts = 50
): Promise<Post[]> {
  return [];
}

export async function fetchPostsByAlbum(
  _albumId: string,
  _maxPosts = 50
): Promise<Post[]> {
  return [];
}

export async function fetchMemoriesPosts(_options?: {
  year?: number | null;
  mediaType?: MediaFilter;
  maxPosts?: number;
  limitCount?: number;
}): Promise<Post[]> {
  return [];
}

export async function fetchRelatedPosts(
  _post: Post,
  _limitCount = 3
): Promise<Post[]> {
  return [];
}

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

export async function createPostAdmin(_input: PostWriteInput): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function updatePostAdmin(
  _postId: string,
  _updates: Partial<Omit<PostWriteInput, 'id'>>
): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function deletePostAdmin(_postId: string): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export interface AdminDashboardSummary {
  totalPosts: number;
  publishedPosts: number;
  draftPosts: number;
  totalMembers: number;
  totalAlbums: number;
  recentPosts: Post[];
}

export async function fetchDashboardSummaryAdmin(): Promise<AdminDashboardSummary> {
  return {
    totalPosts: 0,
    publishedPosts: 0,
    draftPosts: 0,
    totalMembers: 0,
    totalAlbums: 0,
    recentPosts: [],
  };
}

export async function fetchAllPostsAdmin(_maxCount = 200): Promise<Post[]> {
  return [];
}

export async function fetchPostByIdAdmin(_postId: string): Promise<Post | null> {
  return null;
}

export async function ensureMediaPublishedForPost(
  media: MediaItem[]
): Promise<MediaItem[]> {
  return media;
}

export async function publishPostQuickAdmin(_post: Post): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function unpublishPostAdmin(_postId: string): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export interface CleanupFailure {
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType: 'upload' | 'authenticated';
  reason: string;
}

export async function deletePostWithCleanupAdmin(
  _post: Post
): Promise<{ failedCleanups: CleanupFailure[] }> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function retryCloudinaryCleanupsAdmin(
  failures: CleanupFailure[]
): Promise<{ remainingFailures: CleanupFailure[]; resolvedCount: number }> {
  return { remainingFailures: failures, resolvedCount: 0 };
}
