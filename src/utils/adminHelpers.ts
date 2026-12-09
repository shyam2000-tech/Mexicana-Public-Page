import type { AlbumCategory, MediaItem, Post, PublicationStatus, SocialLink } from '../types';

export const ALBUM_CATEGORIES: readonly AlbumCategory[] = [
  'Trips',
  'Birthdays',
  'Weekend Outings',
  'Football',
  'Special Occasions',
  'Random Memories',
];

/**
 * Generates a URL-safe lowercase slug compatible with firestore.rules `isValidSlug`.
 */
export function generateSlug(input: string, fallbackPrefix = 'item'): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  if (cleaned && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleaned)) {
    return cleaned;
  }

  const suffix = Math.random().toString(36).slice(2, 8);
  return `${fallbackPrefix}-${suffix}`;
}

/**
 * Generates a compact Firestore-safe document ID matching `^[a-zA-Z0-9_-]+$`.
 */
export function generateDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  const ts = Date.now().toString(36);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}_${ts}_${rand}`;
}

/**
 * Formats byte counts cleanly for upload preview cards.
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

/**
 * Reorders an array immutably by moving an item from `fromIndex` to `toIndex`.
 */
export function reorderList<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Converts an ISO timestamp string to an HTML `<input type="date">` value (`YYYY-MM-DD`).
 */
export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/**
 * Converts an HTML `<input type="date">` value (`YYYY-MM-DD`) to a noon-UTC ISO string
 * so timezone offsets never shift the calendar date.
 */
export function dateInputToIso(dateInput: string | null | undefined): string | null {
  if (!dateInput) return null;
  const trimmed = dateInput.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const date = new Date(`${trimmed}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Validates that a URL uses HTTP or HTTPS only (blocks javascript:, data:, etc.).
 */
export function isValidHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSocialLinksInput(
  links: SocialLink[],
  maxCount: number
): { valid: boolean; links: SocialLink[]; error?: string } {
  const cleaned: SocialLink[] = [];
  for (const entry of links) {
    const label = entry.label.trim();
    const url = entry.url.trim();
    if (!label && !url) continue;
    if (!label) {
      return { valid: false, links: [], error: 'Each social link needs a label (e.g. Instagram).' };
    }
    if (!isValidHttpUrl(url)) {
      return {
        valid: false,
        links: [],
        error: `Social link "${label}" must start with https:// or http://.`,
      };
    }
    if (cleaned.length >= maxCount) {
      return {
        valid: false,
        links: [],
        error: `A maximum of ${maxCount} social links is allowed.`,
      };
    }
    const normalizedUrl = url
      .replace(/^https?:\/\//i, (match) => match.toLowerCase())
      .slice(0, 500);
    cleaned.push({ label: label.slice(0, 40), url: normalizedUrl });
  }
  return { valid: true, links: cleaned };
}

export interface AdminPostFilterOptions {
  search: string;
  status: 'all' | PublicationStatus;
  mediaType: 'all' | 'image' | 'video';
  albumId: string;
  sortBy: 'updatedAt' | 'memoryDate' | 'publishedAt';
  sortDir: 'desc' | 'asc';
}

/**
 * Filters and sorts administrator posts cleanly in memory for the small MEXICANA dataset.
 */
export function filterAndSortAdminPosts(
  posts: readonly Post[],
  options: AdminPostFilterOptions
): Post[] {
  const queryText = options.search.trim().toLowerCase();

  const filtered = posts.filter((post) => {
    if (options.status !== 'all' && post.status !== options.status) return false;
    if (options.mediaType === 'image' && !(post.hasImages || post.photoCount > 0)) {
      return false;
    }
    if (options.mediaType === 'video' && !(post.hasVideos || post.videoCount > 0)) {
      return false;
    }
    if (options.albumId && options.albumId !== 'all') {
      if (options.albumId === 'unassigned') {
        if (post.albumId !== null) return false;
      } else if (post.albumId !== options.albumId) {
        return false;
      }
    }
    if (queryText) {
      const haystack = `${post.caption} ${post.location ?? ''}`.toLowerCase();
      if (!haystack.includes(queryText)) return false;
    }
    return true;
  });

  const dir = options.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const getVal = (p: Post): number => {
      if (options.sortBy === 'memoryDate') {
        return new Date(p.memoryDate).getTime() || 0;
      }
      if (options.sortBy === 'publishedAt') {
        return new Date(p.publishedAt ?? p.updatedAt).getTime() || 0;
      }
      return new Date(p.updatedAt || p.createdAt).getTime() || 0;
    };
    return (getVal(a) - getVal(b)) * dir;
  });
}

export interface PostValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePostBeforeSubmit(params: {
  mediaCount: number;
  memoryDate: string;
  caption: string;
  location: string;
  targetStatus: PublicationStatus;
}): PostValidationResult {
  if (params.mediaCount < 1) {
    return {
      valid: false,
      error:
        params.targetStatus === 'published'
          ? 'Add at least one photograph or video before publishing.'
          : 'Add at least one photograph or video before saving this draft.',
    };
  }
  if (params.mediaCount > 10) {
    return {
      valid: false,
      error: 'A single post can include at most 10 media items.',
    };
  }
  if (!dateInputToIso(params.memoryDate)) {
    return {
      valid: false,
      error: 'Select a valid memory date.',
    };
  }
  if (params.caption.trim().length > 2200) {
    return {
      valid: false,
      error: 'Caption cannot exceed 2,200 characters.',
    };
  }
  if (params.location.trim().length > 120) {
    return {
      valid: false,
      error: 'Location cannot exceed 120 characters.',
    };
  }
  return { valid: true };
}

export function validateMemberFormInput(params: {
  name: string;
  nickname: string;
  description: string;
  birthday: string;
  socialLinks: SocialLink[];
}): { valid: boolean; error?: string; normalizedBirthday: string | null; socialLinks: SocialLink[] } {
  if (!params.name.trim()) {
    return {
      valid: false,
      error: 'Full name is required.',
      normalizedBirthday: null,
      socialLinks: [],
    };
  }
  if (params.name.trim().length > 120) {
    return {
      valid: false,
      error: 'Full name cannot exceed 120 characters.',
      normalizedBirthday: null,
      socialLinks: [],
    };
  }
  if (params.nickname.trim().length > 80) {
    return {
      valid: false,
      error: 'Nickname cannot exceed 80 characters.',
      normalizedBirthday: null,
      socialLinks: [],
    };
  }
  if (params.description.trim().length > 600) {
    return {
      valid: false,
      error: 'Short description cannot exceed 600 characters.',
      normalizedBirthday: null,
      socialLinks: [],
    };
  }

  let normalizedBirthday: string | null = null;
  const trimmedBirthday = params.birthday.trim();
  if (trimmedBirthday) {
    if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(trimmedBirthday)) {
      return {
        valid: false,
        error: 'Birthday must use MM-DD format (for example, 03-14).',
        normalizedBirthday: null,
        socialLinks: [],
      };
    }
    normalizedBirthday = trimmedBirthday;
  }

  const linksResult = sanitizeSocialLinksInput(params.socialLinks, 6);
  if (!linksResult.valid) {
    return {
      valid: false,
      error: linksResult.error,
      normalizedBirthday,
      socialLinks: [],
    };
  }

  return {
    valid: true,
    normalizedBirthday,
    socialLinks: linksResult.links,
  };
}

export function validateAlbumFormInput(params: {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  category: AlbumCategory;
  status: PublicationStatus;
  coverMedia: MediaItem | null;
}): { valid: boolean; error?: string } {
  if (!params.title.trim()) {
    return { valid: false, error: 'Album title is required.' };
  }
  if (params.title.trim().length > 120) {
    return { valid: false, error: 'Album title cannot exceed 120 characters.' };
  }
  if (params.description.trim().length > 600) {
    return { valid: false, error: 'Description cannot exceed 600 characters.' };
  }
  if (!ALBUM_CATEGORIES.includes(params.category)) {
    return { valid: false, error: 'Select a valid album category.' };
  }
  if (params.startDate && !dateInputToIso(params.startDate)) {
    return { valid: false, error: 'Start date is invalid.' };
  }
  if (params.endDate && !dateInputToIso(params.endDate)) {
    return { valid: false, error: 'End date is invalid.' };
  }
  if (params.startDate && params.endDate && params.endDate < params.startDate) {
    return { valid: false, error: 'End date cannot be earlier than the start date.' };
  }
  if (
    params.status === 'published' &&
    params.coverMedia?.deliveryType === 'authenticated'
  ) {
    return {
      valid: false,
      error: 'A published album cannot use a private draft media cover.',
    };
  }
  return { valid: true };
}

/**
 * Runs async tasks with a strict concurrency cap so mobile devices are not overwhelmed
 * by simultaneous large uploads.
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const currentIndex = cursor++;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => next()));
  return results;
}
