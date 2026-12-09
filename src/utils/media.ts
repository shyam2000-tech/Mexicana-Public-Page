import type { MediaItem, Post } from '../types';

export interface MediaTransformOptions {
  width?: number;
  height?: number;
  crop?: 'limit' | 'fill' | 'thumb';
  quality?: 'auto' | 'auto:good' | 'auto:eco';
  format?: 'auto' | 'jpg' | 'webp';
}

const CLOUDINARY_UPLOAD_RE = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\/)(.*)$/;
const EXISTING_TRANSFORM_RE = /^(?:[a-z]{1,3}_[^/,]+(?:,[a-z]{1,3}_[^/,]+)*)\//;

/**
 * Resolves an optimized media URL.
 * When a URL originates from res.cloudinary.com, responsive f_auto/q_auto/w_<width>
 * transformations are inserted safely without double-transforming or altering local assets.
 */
export function resolveMediaUrl(
  url: string,
  options?: MediaTransformOptions
): string {
  if (!url) return '';

  const match = CLOUDINARY_UPLOAD_RE.exec(url);
  if (!match) {
    return url;
  }

  const [, prefix, resourceSegment, remainder] = match;
  // Avoid duplicating transforms if the URL already carries Cloudinary transform directives
  const cleanRemainder = EXISTING_TRANSFORM_RE.test(remainder)
    ? remainder.replace(EXISTING_TRANSFORM_RE, '')
    : remainder;

  const quality = options?.quality ?? 'auto';
  const format = options?.format ?? 'auto';
  const crop = options?.crop ?? 'limit';
  const transforms: string[] = [`f_${format}`, `q_${quality}`];

  if (options?.width && options.width > 0) {
    if (crop === 'fill' || crop === 'thumb') {
      const hPart = options.height ? `,h_${Math.round(options.height)}` : '';
      transforms.push(`c_${crop},g_auto,w_${Math.round(options.width)}${hPart}`);
    } else {
      transforms.push(`c_limit,w_${Math.round(options.width)}`);
    }
  }

  // If requesting an image poster from a Cloudinary video URL, extract an auto frame as jpg
  if (resourceSegment === 'video' && format === 'jpg') {
    const posterTransforms = ['so_auto', ...transforms];
    const jpgRemainder = cleanRemainder.replace(/\.[a-z0-9]+$/i, '.jpg');
    return `${prefix}${posterTransforms.join(',')}/${jpgRemainder}`;
  }

  return `${prefix}${transforms.join(',')}/${cleanRemainder}`;
}

/**
 * Generates a constrained Cloudinary responsive srcSet (only for Cloudinary image URLs)
 * using deliberate fixed breakpoints to prevent excessive transformation credit usage.
 */
export function buildResponsiveSrcSet(
  url: string,
  widths: number[] = [400, 800, 1200]
): string | undefined {
  if (!url || !CLOUDINARY_UPLOAD_RE.test(url)) return undefined;
  if (url.includes('/video/upload/')) return undefined;

  const uniqueWidths = Array.from(
    new Set(widths.filter((w) => Number.isFinite(w) && w >= 200 && w <= 1920))
  ).sort((a, b) => a - b);

  if (uniqueWidths.length === 0) return undefined;

  return uniqueWidths
    .map((w) => `${resolveMediaUrl(url, { width: w })} ${w}w`)
    .join(', ');
}

/**
 * Returns the preview thumbnail URL for a MediaItem:
 * - For videos: uses explicit thumbnailUrl if set, or automatically derives a lightweight
 *   Cloudinary video poster frame (`so_auto,f_jpg,q_auto,c_limit,w_<width>`) without loading the video file.
 * - For images: uses optimized responsive image URL.
 */
export function getMediaPreviewUrl(item: MediaItem, width = 900): string {
  if (item.resourceType === 'video') {
    if (item.thumbnailUrl) {
      return resolveMediaUrl(item.thumbnailUrl, { width });
    }
    if (CLOUDINARY_UPLOAD_RE.test(item.secureUrl)) {
      return resolveMediaUrl(item.secureUrl, { width, format: 'jpg' });
    }
    return '';
  }
  return resolveMediaUrl(item.secureUrl, { width });
}

/**
 * Formats an ISO date string into a clean editorial memory date (e.g. "Oct 2025" or "14 Oct 2025").
 */
export function formatMemoryDate(
  isoDate: string | null | undefined,
  variant: 'full' | 'monthYear' = 'full'
): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  if (variant === 'monthYear') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/**
 * Formats video duration in seconds to M:SS (e.g. 74 -> "1:14").
 */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Derives clean visual indicator metadata for a post card.
 */
export function getPostMediaSummary(post: Post): {
  totalMedia: number;
  hasMultiple: boolean;
  hasVideo: boolean;
  primaryMedia: MediaItem | null;
} {
  const sorted = [...post.media].sort(
    (a, b) => (a.order ?? a.displayOrder ?? 0) - (b.order ?? b.displayOrder ?? 0)
  );
  const totalMedia = sorted.length;
  const hasVideo =
    sorted.some((m) => m.resourceType === 'video') ||
    post.videoCount > 0 ||
    Boolean(post.hasVideos);

  return {
    totalMedia,
    hasMultiple: totalMedia > 1,
    hasVideo,
    primaryMedia: sorted[0] ?? null,
  };
}

/**
 * Extracts crisp initials from a member's full name for editorial fallback portraits.
 */
export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Formats an album's start/end date range cleanly (e.g. "Nov 2024 – Feb 2026").
 */
export function formatDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string {
  const start = formatMemoryDate(startDate, 'monthYear');
  const end = formatMemoryDate(endDate, 'monthYear');

  if (start && end && start !== end) {
    return `${start} – ${end}`;
  }
  return start || end || '';
}

/**
 * Formats an optional MM-DD birthday into readable month/day text (e.g. "14 Mar").
 */
export function formatBirthday(mmdd: string | null | undefined): string {
  if (!mmdd) return '';
  const match = /^(\d{2})-(\d{2})$/.exec(mmdd.trim());
  if (!match) return '';
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(2024, month - 1, day));
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}
