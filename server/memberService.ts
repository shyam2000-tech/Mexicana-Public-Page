import { getCloudinaryConfig } from './cloudinary.ts';
import { isMexicanaPublicId } from './mediaSecurity.ts';
import type { IMediaItem, IMember } from './models/index.ts';
import type { MediaItem, Member, SocialLink } from '../src/types/index.ts';

const PLACEHOLDER_TONES = [
  'from-[#262321] via-[#1A1817] to-[#121212]',
  'from-[#232528] via-[#191A1C] to-[#121212]',
  'from-[#282120] via-[#1B1717] to-[#121212]',
  'from-[#222624] via-[#181B19] to-[#121212]',
  'from-[#262420] via-[#1A1916] to-[#121212]',
  'from-[#242227] via-[#19181B] to-[#121212]',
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

function serializeOptionalImage(
  raw: unknown,
  cloudName: string
): { ok: true; value: IMediaItem | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Profile image must be a media object or null.' };
  }

  const m = raw as Record<string, unknown>;
  if (!isMexicanaPublicId(m.publicId)) {
    return { ok: false, error: 'Profile image has an invalid Cloudinary publicId.' };
  }

  const secureUrl = typeof m.secureUrl === 'string' ? m.secureUrl : m.url;
  if (!isValidCloudinaryUrl(secureUrl, cloudName)) {
    return { ok: false, error: 'Profile image must use a verified Cloudinary HTTPS URL.' };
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
          : 1200,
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

export interface NormalizedMemberPayload {
  slug?: string;
  name?: string;
  nickname?: string;
  description?: string;
  profileImage?: IMediaItem | null;
  birthday?: string | null;
  showBirthday?: boolean;
  socialLinks?: SocialLink[];
  displayOrder?: number;
  isActive?: boolean;
}

export function validateMemberPayload(
  body: Record<string, unknown>,
  options: { isPatch: boolean; cloudName?: string }
): { ok: true; data: NormalizedMemberPayload } | { ok: false; error: string } {
  const cloudName = options.cloudName ?? getCloudinaryConfig().cloudName;
  const data: NormalizedMemberPayload = {};

  if (!options.isPatch || 'name' in body) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return { ok: false, error: 'Full name is required.' };
    if (name.length > 120) return { ok: false, error: 'Full name cannot exceed 120 characters.' };
    data.name = name;
  }

  if (!options.isPatch || 'slug' in body) {
    const rawSlug =
      typeof body.slug === 'string' && body.slug.trim()
        ? body.slug.trim().toLowerCase()
        : (data.name || 'member')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || `member-${Date.now().toString(36)}`;
    data.slug = rawSlug.slice(0, 100);
  }

  if ('nickname' in body) {
    const nick = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    if (nick.length > 80) return { ok: false, error: 'Nickname cannot exceed 80 characters.' };
    data.nickname = nick;
  } else if (!options.isPatch) {
    data.nickname = '';
  }

  if ('description' in body) {
    const desc = typeof body.description === 'string' ? body.description.trim() : '';
    if (desc.length > 600) return { ok: false, error: 'Description cannot exceed 600 characters.' };
    data.description = desc;
  } else if (!options.isPatch) {
    data.description = '';
  }

  if (!options.isPatch || 'profileImage' in body) {
    const imgResult = serializeOptionalImage(body.profileImage, cloudName);
    if (!imgResult.ok) return imgResult;
    data.profileImage = imgResult.value;
  }

  if ('birthday' in body) {
    if (body.birthday === null || body.birthday === '') {
      data.birthday = null;
    } else if (
      typeof body.birthday === 'string' &&
      /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(body.birthday.trim())
    ) {
      data.birthday = body.birthday.trim();
    } else {
      return { ok: false, error: 'Birthday must use MM-DD format.' };
    }
  } else if (!options.isPatch) {
    data.birthday = null;
  }

  if ('showBirthday' in body) {
    data.showBirthday = Boolean(body.showBirthday);
  } else if (!options.isPatch) {
    data.showBirthday = false;
  }

  if ('socialLinks' in body) {
    if (!Array.isArray(body.socialLinks) || body.socialLinks.length > 6) {
      return { ok: false, error: 'A maximum of 6 social links is allowed.' };
    }
    const links: SocialLink[] = [];
    for (const item of body.socialLinks) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 40) : '';
      const url = typeof rec.url === 'string' ? rec.url.trim().slice(0, 500) : '';
      if (!label && !url) continue;
      if (!label || !/^https?:\/\/.+$/i.test(url)) {
        return {
          ok: false,
          error: 'Each social link requires a label and a valid http:// or https:// URL.',
        };
      }
      links.push({ label, url });
    }
    data.socialLinks = links;
  } else if (!options.isPatch) {
    data.socialLinks = [];
  }

  if ('displayOrder' in body) {
    const order = Number(body.displayOrder);
    data.displayOrder = Number.isFinite(order) ? Math.max(0, Math.round(order)) : 0;
  } else if (!options.isPatch) {
    data.displayOrder = 0;
  }

  if ('isActive' in body) {
    data.isActive = Boolean(body.isActive);
  } else if (!options.isPatch) {
    data.isActive = true;
  }

  return { ok: true, data };
}

export function mapMemberDocumentToMember(
  doc: Partial<IMember> & { _id: unknown },
  options?: { includePrivateBirthday?: boolean }
): Member {
  const order = typeof doc.displayOrder === 'number' ? doc.displayOrder : 0;
  const img = doc.profileImage;
  const avatar: MediaItem | null =
    img && img.url
      ? {
          id: img.assetId || img.publicId || 'avatar-0',
          publicId: img.publicId,
          assetId: img.assetId ?? null,
          secureUrl: img.url,
          resourceType: 'image',
          deliveryType: img.deliveryType ?? 'upload',
          format: img.format || 'jpg',
          width: img.width || 1200,
          height: img.height || 1200,
          duration: null,
          bytes: img.bytes ?? null,
          thumbnailUrl: null,
          altText: img.altText || doc.name || '',
          order: 0,
          displayOrder: 0,
          focalPoint: img.focalPoint ?? undefined,
        }
      : null;

  const showBirthday = Boolean(doc.showBirthday);
  const exposeBirthday = showBirthday || Boolean(options?.includePrivateBirthday);

  return {
    id: String(doc._id),
    slug: doc.slug || String(doc._id),
    fullName: doc.name || '',
    nickname: doc.nickname || '',
    shortBio: doc.description || '',
    birthday: exposeBirthday ? doc.birthday ?? null : null,
    showBirthday,
    socialLinks: Array.isArray(doc.socialLinks)
      ? doc.socialLinks.map((l) => ({ label: l.label, url: l.url }))
      : [],
    avatar,
    placeholderNumber: String((order || 0) + 1).padStart(2, '0'),
    placeholderTone: PLACEHOLDER_TONES[Math.abs(order) % PLACEHOLDER_TONES.length],
    isPlaceholderProfile: !avatar,
    displayOrder: order,
    isActive: doc.isActive !== false,
    status: doc.isActive === false ? 'draft' : 'published',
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
