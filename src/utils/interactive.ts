/**
 * Clamps media zoom factor cleanly within [min, max].
 */
export function clampZoom(scale: number, min = 1, max = 3): number {
  if (!Number.isFinite(scale)) return min;
  return Math.min(max, Math.max(min, scale));
}

/**
 * Clamps drag-to-pan coordinates so zoomed images stay within sensible viewport bounds.
 */
export function clampPan(
  offset: { x: number; y: number },
  scale: number,
  bounds: { width: number; height: number }
): { x: number; y: number } {
  if (scale <= 1) return { x: 0, y: 0 };
  const maxX = Math.max(0, ((scale - 1) * bounds.width) / 2);
  const maxY = Math.max(0, ((scale - 1) * bounds.height) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

/**
 * Steps cleanly through a media collection without wrapping unexpectedly.
 */
export function getStepIndex(
  current: number,
  total: number,
  delta: number
): number {
  if (total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, current + delta));
}

/**
 * Returns indices around the active slide that should be eagerly/nearby loaded
 * (current slide plus immediate neighbors only).
 */
export function getPreloadIndices(
  activeIndex: number,
  total: number,
  radius = 1
): number[] {
  if (total <= 0) return [];
  const start = Math.max(0, activeIndex - radius);
  const end = Math.min(total - 1, activeIndex + radius);
  const result: number[] = [];
  for (let i = start; i <= end; i += 1) {
    result.push(i);
  }
  return result;
}

/**
 * Merges incoming paginated items while strictly preventing duplicate entries.
 */
export function mergeUniqueById<T extends { id: string }>(
  existing: T[],
  incoming: T[]
): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Merges incoming gallery items by unique key while strictly preventing duplicates.
 */
export function mergeUniqueByKey<T extends { key: string }>(
  existing: T[],
  incoming: T[]
): T[] {
  const seen = new Set(existing.map((item) => item.key));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.key)) {
      seen.add(item.key);
      merged.push(item);
    }
  }
  return merged;
}

const CLOUDINARY_VIDEO_UPLOAD_RE =
  /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.*)$/;
const EXISTING_VIDEO_TRANSFORM_RE =
  /^(?:[a-z]{1,3}_[^/,]+(?:,[a-z]{1,3}_[^/,]+)*)\//;

/**
 * Resolves a video URL, automatically inserting Cloudinary f_auto,q_auto and
 * optional responsive maxWidth (`c_limit,w_<maxWidth>`) without duplicating transforms.
 */
export function resolveVideoUrl(
  url: string,
  options?: { maxWidth?: number; quality?: 'auto' | 'auto:good' | 'auto:eco' }
): string {
  if (!url) return '';
  const match = CLOUDINARY_VIDEO_UPLOAD_RE.exec(url);
  if (!match) return url;

  const [, prefix, remainder] = match;
  const cleanRemainder = EXISTING_VIDEO_TRANSFORM_RE.test(remainder)
    ? remainder.replace(EXISTING_VIDEO_TRANSFORM_RE, '')
    : remainder;

  const quality = options?.quality ?? 'auto';
  const transforms = ['f_auto', `q_${quality}`];
  if (options?.maxWidth && options.maxWidth > 0) {
    transforms.push(`c_limit,w_${Math.round(options.maxWidth)}`);
  }

  return `${prefix}${transforms.join(',')}/${cleanRemainder}`;
}
