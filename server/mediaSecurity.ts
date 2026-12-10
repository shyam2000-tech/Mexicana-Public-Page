import crypto from 'node:crypto';

export type CloudinaryFolderCategory =
  | 'post_image'
  | 'post_video'
  | 'website_logo'
  | 'website_hero'
  | 'member'
  | 'album'
  | 'branding';

export type MediaResourceType = 'image' | 'video';
export type MediaDeliveryType = 'upload' | 'authenticated';

export const APPROVED_CLOUDINARY_FOLDERS: Record<CloudinaryFolderCategory, string> = {
  post_image: 'mexicana/posts/images',
  post_video: 'mexicana/posts/videos',
  website_logo: 'mexicana/website/logo',
  website_hero: 'mexicana/website/hero',
  member: 'mexicana/members',
  album: 'mexicana/albums',
  branding: 'mexicana/branding',
};

export const ALLOWED_FORMATS_BY_TYPE: Record<MediaResourceType, readonly string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp'],
  video: ['mp4', 'mov', 'webm'],
};

export const ALLOWED_MIMES_BY_TYPE: Record<MediaResourceType, readonly string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/quicktime', 'video/webm'],
};

const PUBLIC_ID_PATTERN = /^mexicana\/[a-zA-Z0-9/_-]{3,240}$/;

export interface MediaLimitsConfig {
  maxImageBytes: number;
  maxVideoBytes: number;
  maxFilesPerPost: number;
}

export function getMediaLimitsFromEnv(
  env: Record<string, string | undefined> = process.env
): MediaLimitsConfig {
  const parseLimit = (raw: string | undefined, fallback: number, maxCap: number): number => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
    return Math.min(Math.round(parsed), maxCap);
  };

  return {
    maxImageBytes: parseLimit(env.MEDIA_MAX_IMAGE_BYTES, 10 * 1024 * 1024, 25 * 1024 * 1024),
    maxVideoBytes: parseLimit(env.MEDIA_MAX_VIDEO_BYTES, 50 * 1024 * 1024, 100 * 1024 * 1024),
    maxFilesPerPost: parseLimit(env.MEDIA_MAX_FILES_PER_POST, 10, 20),
  };
}

/**
 * Constant-time UID comparison to prevent timing leaks on admin authorization.
 */
export function isAuthorizedAdminUid(
  candidateUid: string | undefined | null,
  expectedAdminUid: string | undefined | null
): boolean {
  if (!candidateUid || !expectedAdminUid) return false;
  const a = Buffer.from(candidateUid.trim(), 'utf8');
  const b = Buffer.from(expectedAdminUid.trim(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies a Cloudinary publicId strictly belongs inside the mexicana/ namespace
 * with no traversal sequences.
 */
export function isMexicanaPublicId(publicId: unknown): publicId is string {
  if (typeof publicId !== 'string') return false;
  if (publicId.includes('..') || publicId.includes('//') || publicId.includes('\\')) {
    return false;
  }
  return PUBLIC_ID_PATTERN.test(publicId);
}

export interface SignUploadValidationResult {
  ok: boolean;
  error?: string;
  folder?: string;
  resourceType?: MediaResourceType;
  deliveryType?: MediaDeliveryType;
  allowedFormats?: string;
  publicId?: string;
}

/**
 * Strictly validates client upload-signature request against approved folders,
 * resource types, MIME types, formats, and configurable byte limits.
 */
export function validateSignUploadRequest(
  body: Record<string, unknown>,
  limits: MediaLimitsConfig = getMediaLimitsFromEnv()
): SignUploadValidationResult {
  const folderCategory = body.folderCategory as CloudinaryFolderCategory;
  const resourceType = body.resourceType as MediaResourceType;
  const rawDeliveryType = body.deliveryType ?? 'upload';
  const fileSizeBytes = Number(body.fileSizeBytes);
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const format = typeof body.format === 'string' ? body.format.trim().toLowerCase() : '';

  if (!(folderCategory in APPROVED_CLOUDINARY_FOLDERS)) {
    return { ok: false, error: 'Unsupported upload folder category.' };
  }

  if (resourceType !== 'image' && resourceType !== 'video') {
    return { ok: false, error: 'Unsupported media resource type.' };
  }

  // Prevent uploading videos into image-only folders (members, albums, branding, post_image)
  if (folderCategory === 'post_video' && resourceType !== 'video') {
    return { ok: false, error: 'Video folder accepts video resources only.' };
  }
  if (folderCategory !== 'post_video' && resourceType === 'video') {
    return { ok: false, error: 'Selected folder accepts image resources only.' };
  }

  if (rawDeliveryType !== 'upload' && rawDeliveryType !== 'authenticated') {
    return { ok: false, error: 'Invalid delivery type.' };
  }

  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { ok: false, error: 'File size must be greater than zero.' };
  }

  const maxBytes = resourceType === 'video' ? limits.maxVideoBytes : limits.maxImageBytes;
  if (fileSizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `${resourceType === 'video' ? 'Video' : 'Image'} exceeds the ${maxMb} MB server limit.`,
    };
  }

  const allowedFormats = ALLOWED_FORMATS_BY_TYPE[resourceType];
  const allowedMimes = ALLOWED_MIMES_BY_TYPE[resourceType];

  if (format && !allowedFormats.includes(format)) {
    return {
      ok: false,
      error: `Unsupported ${resourceType} format. Allowed: ${allowedFormats.join(', ')}.`,
    };
  }

  if (mimeType && !allowedMimes.includes(mimeType)) {
    return {
      ok: false,
      error: `Unsupported ${resourceType} MIME type.`,
    };
  }

  if (!format && !mimeType) {
    return { ok: false, error: 'Media format or MIME type is required.' };
  }

  const folder = APPROVED_CLOUDINARY_FOLDERS[folderCategory];
  const uniqueSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const publicId = `${folder}/mx_${Date.now()}_${uniqueSuffix}`;

  return {
    ok: true,
    folder,
    resourceType,
    deliveryType: rawDeliveryType,
    allowedFormats: allowedFormats.join(','),
    publicId,
  };
}

/**
 * Recursively scans a JSON payload to detect whether a given Cloudinary publicId
 * is referenced anywhere in the document.
 */
export function containsPublicIdReference(node: unknown, targetPublicId: string): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) {
    return node.some((item) => containsPublicIdReference(item, targetPublicId));
  }
  const obj = node as Record<string, unknown>;
  if (obj.publicId === targetPublicId || obj.stringValue === targetPublicId) {
    return true;
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object' && containsPublicIdReference(val, targetPublicId)) {
      return true;
    }
  }
  return false;
}

/**
 * Lightweight in-memory sliding-window rate limiter for privileged server routes.
 */
export function createRateLimiter(options: { maxRequests: number; windowMs: number }) {
  const hits = new Map<string, number[]>();

  return function checkLimit(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      hits.set(key, recent);
      return { allowed: false, retryAfterSec };
    }

    recent.push(now);
    hits.set(key, recent);

    // Opportunistic cleanup to keep memory bounded
    if (hits.size > 500) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          hits.delete(k);
        }
      }
    }

    return { allowed: true, retryAfterSec: 0 };
  };
}
