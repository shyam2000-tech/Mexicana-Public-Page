import { getCloudinaryConfig } from './cloudinary.ts';
import { isMexicanaPublicId } from './mediaSecurity.ts';
import type { IMediaItem, IPost } from './models/index.ts';
import type { MediaItem, MediaResourceType, Post, PublicationStatus } from '../src/types/index.ts';

function isValidCloudinaryMediaUrl(url: unknown, cloudName: string): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://') || trimmed.length > 1000) return false;
  if (trimmed.toLowerCase().startsWith('data:')) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== 'res.cloudinary.com') return false;
    if (cloudName) {
      return parsed.pathname.startsWith(`/${cloudName}/`);
    }
    return true;
  } catch {
    return false;
  }
}

export function serializeMediaItemsForPost(
  rawMedia: unknown,
  cloudName = getCloudinaryConfig().cloudName
): { ok: true; media: IMediaItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawMedia) || rawMedia.length < 1) {
    return { ok: false, error: 'At least one image or video is required.' };
  }
  if (rawMedia.length > 10) {
    return { ok: false, error: 'A single post cannot include more than 10 media items.' };
  }

  const normalized: IMediaItem[] = [];
  for (let i = 0; i < rawMedia.length; i += 1) {
    const item = rawMedia[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `Media item ${i + 1} is invalid.` };
    }
    const m = item as Record<string, unknown>;
    const publicId = m.publicId;
    if (!isMexicanaPublicId(publicId)) {
      return { ok: false, error: `Media item ${i + 1} has an invalid Cloudinary publicId.` };
    }

    const resourceType = m.resourceType;
    if (resourceType !== 'image' && resourceType !== 'video') {
      return { ok: false, error: `Media item ${i + 1} has an invalid resourceType.` };
    }

    const deliveryType = m.deliveryType === 'authenticated' ? 'authenticated' : 'upload';
    const secureUrl = typeof m.secureUrl === 'string' ? m.secureUrl : m.url;
    if (!isValidCloudinaryMediaUrl(secureUrl, cloudName)) {
      return {
        ok: false,
        error: `Media item ${i + 1} must use a verified Cloudinary HTTPS URL.`,
      };
    }

    const format =
      typeof m.format === 'string' && m.format.trim()
        ? m.format.trim().toLowerCase().slice(0, 20)
        : resourceType === 'video'
        ? 'mp4'
        : 'jpg';

    const width =
      typeof m.width === 'number' && Number.isFinite(m.width) && m.width >= 1
        ? Math.min(20000, Math.round(m.width))
        : 1200;
    const height =
      typeof m.height === 'number' && Number.isFinite(m.height) && m.height >= 1
        ? Math.min(20000, Math.round(m.height))
        : 900;

    const bytes =
      typeof m.bytes === 'number' && Number.isFinite(m.bytes) && m.bytes >= 0
        ? Math.min(104857600, Math.round(m.bytes))
        : null;

    const duration =
      typeof m.duration === 'number' && Number.isFinite(m.duration) && m.duration >= 0
        ? Math.min(7200, m.duration)
        : null;

    const rawThumb = m.thumbnailUrl;
    const thumbnailUrl =
      rawThumb == null
        ? null
        : isValidCloudinaryMediaUrl(rawThumb, cloudName)
        ? rawThumb.trim()
        : null;

    const altText = typeof m.altText === 'string' ? m.altText.trim().slice(0, 300) : '';
    const focalPoint =
      typeof m.focalPoint === 'string' && m.focalPoint.trim()
        ? m.focalPoint.trim().slice(0, 60)
        : null;

    normalized.push({
      type: resourceType,
      url: secureUrl.trim(),
      publicId,
      assetId: typeof m.assetId === 'string' ? m.assetId.trim().slice(0, 128) : null,
      resourceType,
      deliveryType,
      format,
      width,
      height,
      bytes,
      duration,
      thumbnailUrl,
      altText,
      order: i,
      focalPoint,
    });
  }

  return { ok: true, media: normalized };
}

export interface NormalizedPostPayload {
  title?: string;
  caption?: string;
  media?: IMediaItem[];
  taggedMemberIds?: string[];
  albumId?: string | null;
  location?: string | null;
  memoryDate?: Date;
  memoryYear?: number;
  isFeatured?: boolean;
  isPublished?: boolean;
  status?: PublicationStatus;
  publishedAt?: Date | null;
}

export function validatePostPayload(
  body: Record<string, unknown>,
  options: { isPatch: boolean; cloudName?: string }
): { ok: true; data: NormalizedPostPayload } | { ok: false; error: string } {
  const data: NormalizedPostPayload = {};

  if ('title' in body) {
    if (typeof body.title !== 'string') {
      return { ok: false, error: 'Title must be a string.' };
    }
    data.title = body.title.trim().slice(0, 200);
  } else if (!options.isPatch) {
    data.title = '';
  }

  if ('caption' in body) {
    if (typeof body.caption !== 'string') {
      return { ok: false, error: 'Caption must be a string.' };
    }
    if (body.caption.trim().length > 2200) {
      return { ok: false, error: 'Caption cannot exceed 2,200 characters.' };
    }
    data.caption = body.caption.trim();
  } else if (!options.isPatch) {
    data.caption = '';
  }

  if (!options.isPatch || 'media' in body) {
    const mediaResult = serializeMediaItemsForPost(body.media, options.cloudName);
    if (!mediaResult.ok) return mediaResult;
    data.media = mediaResult.media;
  }

  if ('taggedMemberIds' in body) {
    if (!Array.isArray(body.taggedMemberIds) || body.taggedMemberIds.length > 20) {
      return { ok: false, error: 'taggedMemberIds must be an array of at most 20 IDs.' };
    }
    data.taggedMemberIds = body.taggedMemberIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim().slice(0, 128));
  } else if (!options.isPatch) {
    data.taggedMemberIds = [];
  }

  if ('albumId' in body) {
    data.albumId =
      typeof body.albumId === 'string' && body.albumId.trim()
        ? body.albumId.trim().slice(0, 128)
        : null;
  } else if (!options.isPatch) {
    data.albumId = null;
  }

  if ('location' in body) {
    if (body.location !== null && typeof body.location !== 'string') {
      return { ok: false, error: 'Location must be a string or null.' };
    }
    const loc = typeof body.location === 'string' ? body.location.trim() : '';
    if (loc.length > 120) {
      return { ok: false, error: 'Location cannot exceed 120 characters.' };
    }
    data.location = loc || null;
  } else if (!options.isPatch) {
    data.location = null;
  }

  if (!options.isPatch || 'memoryDate' in body) {
    const rawDate = body.memoryDate;
    const parsedDate =
      typeof rawDate === 'string' || rawDate instanceof Date
        ? new Date(rawDate)
        : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      return { ok: false, error: 'Select a valid memory date.' };
    }
    data.memoryDate = parsedDate;
    data.memoryYear = parsedDate.getUTCFullYear();
  }

  if ('isFeatured' in body) {
    data.isFeatured = Boolean(body.isFeatured);
  } else if (!options.isPatch) {
    data.isFeatured = false;
  }

  if (!options.isPatch || 'status' in body || 'isPublished' in body) {
    const targetStatus: PublicationStatus =
      body.status === 'published' || body.isPublished === true ? 'published' : 'draft';
    data.status = targetStatus;
    data.isPublished = targetStatus === 'published';

    if (targetStatus === 'published') {
      if (typeof body.publishedAt === 'string') {
        const pubDate = new Date(body.publishedAt);
        data.publishedAt = Number.isNaN(pubDate.getTime()) ? new Date() : pubDate;
      } else if (!options.isPatch) {
        data.publishedAt = new Date();
      }
    } else if (body.publishedAt === null) {
      data.publishedAt = null;
    }
  }

  return { ok: true, data };
}

export function mapPostDocumentToPost(doc: Partial<IPost> & { _id: unknown }): Post {
  const rawMedia = Array.isArray(doc.media) ? doc.media : [];
  const media: MediaItem[] = rawMedia
    .map((m, idx) => ({
      id: m.assetId || m.publicId || `media-${idx}`,
      publicId: m.publicId,
      assetId: m.assetId ?? null,
      secureUrl: m.url,
      resourceType: m.resourceType,
      deliveryType: m.deliveryType ?? 'upload',
      format: m.format,
      width: m.width,
      height: m.height,
      duration: m.duration ?? null,
      bytes: m.bytes ?? null,
      thumbnailUrl: m.thumbnailUrl ?? null,
      altText: m.altText ?? '',
      order: typeof m.order === 'number' ? m.order : idx,
      displayOrder: typeof m.order === 'number' ? m.order : idx,
      focalPoint: m.focalPoint ?? undefined,
    }))
    .sort((a, b) => a.order - b.order);

  const photoCount = media.filter((m) => m.resourceType === 'image').length;
  const videoCount = media.filter((m) => m.resourceType === 'video').length;
  const mediaTypes: MediaResourceType[] = [];
  if (photoCount > 0) mediaTypes.push('image');
  if (videoCount > 0) mediaTypes.push('video');

  const memoryDate =
    doc.memoryDate instanceof Date
      ? doc.memoryDate.toISOString()
      : new Date(doc.memoryDate ?? Date.now()).toISOString();
  const createdAt =
    doc.createdAt instanceof Date
      ? doc.createdAt.toISOString()
      : new Date(doc.createdAt ?? Date.now()).toISOString();
  const updatedAt =
    doc.updatedAt instanceof Date
      ? doc.updatedAt.toISOString()
      : new Date(doc.updatedAt ?? Date.now()).toISOString();
  const publishedAt =
    doc.publishedAt instanceof Date
      ? doc.publishedAt.toISOString()
      : typeof doc.publishedAt === 'string'
      ? doc.publishedAt
      : null;

  return {
    id: String(doc._id),
    caption: doc.caption ?? '',
    media,
    hasImages: photoCount > 0,
    hasVideos: videoCount > 0,
    mediaTypes,
    photoCount,
    videoCount,
    taggedMemberIds: Array.isArray(doc.taggedMemberIds) ? doc.taggedMemberIds : [],
    albumId: doc.albumId ?? null,
    location: doc.location ?? null,
    memoryDate,
    memoryYear:
      typeof doc.memoryYear === 'number'
        ? doc.memoryYear
        : new Date(memoryDate).getUTCFullYear(),
    isFeatured: Boolean(doc.isFeatured),
    status: doc.isPublished || doc.status === 'published' ? 'published' : 'draft',
    publishedAt,
    createdAt,
    updatedAt,
  };
}
