import { getCloudinaryConfig } from './cloudinary.ts';
import { isMexicanaPublicId } from './mediaSecurity.ts';
import type { IAlbum, IMediaItem } from './models/index.ts';
import type { Album, AlbumCategory, MediaItem, PublicationStatus } from '../src/types/index.ts';

const VALID_CATEGORIES: readonly AlbumCategory[] = [
  'Trips',
  'Birthdays',
  'Weekend Outings',
  'Football',
  'Special Occasions',
  'Random Memories',
];

function isValidCloudinaryUrl(url: unknown, cloudName: string): url is string {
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

function serializeOptionalCover(
  raw: unknown,
  cloudName: string
): { ok: true; value: IMediaItem | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Album cover must be a media object or null.' };
  }

  const m = raw as Record<string, unknown>;
  if (!isMexicanaPublicId(m.publicId)) {
    return { ok: false, error: 'Album cover has an invalid Cloudinary publicId.' };
  }

  const secureUrl = typeof m.secureUrl === 'string' ? m.secureUrl : m.url;
  if (!isValidCloudinaryUrl(secureUrl, cloudName)) {
    return { ok: false, error: 'Album cover must use a verified Cloudinary HTTPS URL.' };
  }

  return {
    ok: true,
    value: {
      type: 'image',
      url: secureUrl.trim(),
      publicId: m.publicId,
      assetId: typeof m.assetId === 'string' ? m.assetId.trim().slice(0, 128) : null,
      resourceType: 'image',
      deliveryType: m.deliveryType === 'authenticated' ? 'authenticated' : 'upload',
      format:
        typeof m.format === 'string' && m.format.trim()
          ? m.format.trim().toLowerCase().slice(0, 20)
          : 'jpg',
      width:
        typeof m.width === 'number' && Number.isFinite(m.width) && m.width >= 1
          ? Math.min(20000, Math.round(m.width))
          : 1200,
      height:
        typeof m.height === 'number' && Number.isFinite(m.height) && m.height >= 1
          ? Math.min(20000, Math.round(m.height))
          : 900,
      bytes:
        typeof m.bytes === 'number' && Number.isFinite(m.bytes) && m.bytes >= 0
          ? Math.min(104857600, Math.round(m.bytes))
          : null,
      duration: null,
      thumbnailUrl: null,
      altText: typeof m.altText === 'string' ? m.altText.trim().slice(0, 300) : '',
      order: 0,
      focalPoint:
        typeof m.focalPoint === 'string' && m.focalPoint.trim()
          ? m.focalPoint.trim().slice(0, 60)
          : null,
    },
  };
}

export interface NormalizedAlbumPayload {
  slug?: string;
  title?: string;
  category?: AlbumCategory;
  description?: string | null;
  coverImage?: IMediaItem | null;
  coverIsShared?: boolean;
  startDate?: Date | null;
  endDate?: Date | null;
  displayOrder?: number;
  isFeatured?: boolean;
  status?: PublicationStatus;
}

export function validateAlbumPayload(
  body: Record<string, unknown>,
  options: { isPatch: boolean; cloudName?: string }
): { ok: true; data: NormalizedAlbumPayload } | { ok: false; error: string } {
  const cloudName = options.cloudName ?? getCloudinaryConfig().cloudName;
  const data: NormalizedAlbumPayload = {};

  if (!options.isPatch || 'title' in body) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return { ok: false, error: 'Album title is required.' };
    if (title.length > 120) {
      return { ok: false, error: 'Album title cannot exceed 120 characters.' };
    }
    data.title = title;
  }

  if (!options.isPatch || 'slug' in body) {
    const rawSlug =
      typeof body.slug === 'string' && body.slug.trim()
        ? body.slug.trim().toLowerCase()
        : (data.title || 'album')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || `album-${Date.now().toString(36)}`;
    data.slug = rawSlug.slice(0, 100);
  }

  if (!options.isPatch || 'category' in body) {
    const cat = body.category as AlbumCategory;
    if (!VALID_CATEGORIES.includes(cat)) {
      return { ok: false, error: 'Select a valid album category.' };
    }
    data.category = cat;
  }

  if ('description' in body) {
    if (body.description === null || body.description === '') {
      data.description = null;
    } else if (typeof body.description === 'string') {
      const desc = body.description.trim();
      if (desc.length > 600) {
        return { ok: false, error: 'Description cannot exceed 600 characters.' };
      }
      data.description = desc || null;
    }
  } else if (!options.isPatch) {
    data.description = null;
  }

  if (!options.isPatch || 'coverImage' in body) {
    const coverResult = serializeOptionalCover(body.coverImage, cloudName);
    if (!coverResult.ok) return coverResult;
    data.coverImage = coverResult.value;
  }

  if ('coverIsShared' in body) {
    data.coverIsShared = Boolean(body.coverIsShared);
  } else if (!options.isPatch) {
    data.coverIsShared = false;
  }

  if ('startDate' in body) {
    if (!body.startDate) {
      data.startDate = null;
    } else {
      const d = new Date(String(body.startDate));
      if (Number.isNaN(d.getTime())) return { ok: false, error: 'Start date is invalid.' };
      data.startDate = d;
    }
  } else if (!options.isPatch) {
    data.startDate = null;
  }

  if ('endDate' in body) {
    if (!body.endDate) {
      data.endDate = null;
    } else {
      const d = new Date(String(body.endDate));
      if (Number.isNaN(d.getTime())) return { ok: false, error: 'End date is invalid.' };
      data.endDate = d;
    }
  } else if (!options.isPatch) {
    data.endDate = null;
  }

  if ('displayOrder' in body) {
    const order = Number(body.displayOrder);
    data.displayOrder = Number.isFinite(order) ? Math.max(0, Math.round(order)) : 0;
  } else if (!options.isPatch) {
    data.displayOrder = 0;
  }

  if ('isFeatured' in body) {
    data.isFeatured = Boolean(body.isFeatured);
  } else if (!options.isPatch) {
    data.isFeatured = false;
  }

  if (!options.isPatch || 'status' in body) {
    data.status = body.status === 'published' ? 'published' : 'draft';
  }

  return { ok: true, data };
}

export function mapAlbumDocumentToAlbum(doc: Partial<IAlbum> & { _id: unknown }): Album {
  const img = doc.coverImage;
  const coverMedia: MediaItem | null =
    img && img.url
      ? {
          id: img.assetId || img.publicId || 'cover-0',
          publicId: img.publicId,
          assetId: img.assetId ?? null,
          secureUrl: img.url,
          resourceType: 'image',
          deliveryType: img.deliveryType ?? 'upload',
          format: img.format || 'jpg',
          width: img.width || 1200,
          height: img.height || 900,
          duration: null,
          bytes: img.bytes ?? null,
          thumbnailUrl: null,
          altText: img.altText || doc.title || '',
          order: 0,
          displayOrder: 0,
          focalPoint: img.focalPoint ?? undefined,
        }
      : null;

  return {
    id: String(doc._id),
    slug: doc.slug || String(doc._id),
    title: doc.title || '',
    category: doc.category || 'Random Memories',
    description: doc.description ?? null,
    coverMedia,
    coverIsShared: Boolean(doc.coverIsShared),
    mediaCount: 0,
    photoCount: 0,
    videoCount: 0,
    startDate:
      doc.startDate instanceof Date
        ? doc.startDate.toISOString()
        : typeof doc.startDate === 'string'
        ? doc.startDate
        : null,
    endDate:
      doc.endDate instanceof Date
        ? doc.endDate.toISOString()
        : typeof doc.endDate === 'string'
        ? doc.endDate
        : null,
    isFeatured: Boolean(doc.isFeatured),
    displayOrder: typeof doc.displayOrder === 'number' ? doc.displayOrder : 0,
    status: doc.status === 'published' ? 'published' : 'draft',
    createdAt:
      doc.createdAt instanceof Date
        ? doc.createdAt.toISOString()
        : new Date(doc.createdAt ?? Date.now()).toISOString(),
    updatedAt:
      doc.updatedAt instanceof Date
        ? doc.updatedAt.toISOString()
        : new Date(doc.updatedAt ?? Date.now()).toISOString(),
  };
}
