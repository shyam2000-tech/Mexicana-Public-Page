import { Timestamp } from 'firebase/firestore';
import type {
  AboutContent,
  Album,
  AlbumCategory,
  MediaDeliveryType,
  MediaItem,
  MediaResourceType,
  Member,
  Post,
  PublicationStatus,
  SiteSettings,
  SocialLink,
} from '../types';

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugMaxLength: 100,
  slugPattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  postCaptionMaxLength: 2200,
  postLocationMaxLength: 120,
  postMaxMedia: 10,
  postMaxTaggedMembers: 20,
  memberNameMaxLength: 120,
  memberNicknameMaxLength: 80,
  memberDescriptionMaxLength: 600,
  memberMaxSocialLinks: 6,
  birthdayPattern: /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/,
  albumTitleMaxLength: 120,
  albumDescriptionMaxLength: 600,
  settingsMaxSocialLinks: 8,
} as const;

const PLACEHOLDER_TONES = [
  'from-[#262321] via-[#1A1817] to-[#121212]',
  'from-[#232528] via-[#191A1C] to-[#121212]',
  'from-[#282120] via-[#1B1717] to-[#121212]',
  'from-[#222624] via-[#181B19] to-[#121212]',
  'from-[#262420] via-[#1A1916] to-[#121212]',
  'from-[#242227] via-[#19181B] to-[#121212]',
];

const VALID_ALBUM_CATEGORIES: AlbumCategory[] = [
  'Trips',
  'Birthdays',
  'Weekend Outings',
  'Football',
  'Special Occasions',
  'Random Memories',
];

/**
 * Neutral default settings used only when settings/website has not yet been created
 * in a fresh Firestore database. Contains zero fictional stories or placeholder photos.
 */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'MEXICANA',
  tagline: 'More Than Friends.',
  logo: null,
  heroTitle: 'MEXICANA',
  heroSupportingText: 'Our friendships, trips, celebrations, and unforgettable memories.',
  heroPhoto: null,
  statementQuote: 'More than friends. Stories worth keeping.',
  statementPhoto: null,
  gangSubtitle: 'The people behind MEXICANA.',
  footerNote: 'The official digital archive of MEXICANA.',
  aboutContent: {
    intro:
      'MEXICANA is our official friendship archive — a place for our photographs, videos, trips, and everyday moments.',
    storyTitle: 'Our Story',
    storyParagraphs: [
      'Every photograph, trip, and late-night celebration shared by MEXICANA lives here as a lasting memory.',
    ],
    closingStatement: 'More Than Friends.',
    groupPhoto: null,
    isPlaceholderCopy: false,
  },
  socialLinks: [],
  updatedAt: null,
};

/**
 * Safely converts Firestore Timestamp, Date, numeric epoch, or ISO string to an ISO string.
 */
export function timestampToIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    try {
      const date = (value as { toDate: () => Date }).toDate();
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    } catch {
      return null;
    }
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    const seconds = (value as { seconds: number }).seconds;
    const nanoseconds =
      'nanoseconds' in value && typeof (value as { nanoseconds: unknown }).nanoseconds === 'number'
        ? (value as { nanoseconds: number }).nanoseconds
        : 0;
    const date = new Date(seconds * 1000 + Math.floor(nanoseconds / 1_000_000));
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

/**
 * Safely converts an ISO string or Date into a Firestore Timestamp.
 */
export function isoToTimestamp(value: string | Date | null | undefined): Timestamp | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Timestamp.fromDate(date);
}

function isSafeHttpOrLocalUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  // Allow root-relative local assets in dev/mock mode only
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  return false;
}

export function mapSocialLinks(raw: unknown, maxCount = 8): SocialLink[] {
  if (!Array.isArray(raw)) return [];
  const result: SocialLink[] = [];
  for (const item of raw) {
    if (result.length >= maxCount) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (label && /^https?:\/\//i.test(url)) {
      result.push({ label: label.slice(0, 40), url: url.slice(0, 500) });
    }
  }
  return result;
}

/**
 * Maps a raw Firestore media object to MediaItem while filtering out
 * private `authenticated` draft media when mapping for public responses.
 */
export function mapMediaObject(
  raw: unknown,
  fallbackIndex = 0,
  options?: { allowAuthenticated?: boolean }
): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;

  const deliveryType: MediaDeliveryType =
    m.deliveryType === 'authenticated' ? 'authenticated' : 'upload';

  if (deliveryType === 'authenticated' && !options?.allowAuthenticated) {
    return null;
  }

  const secureUrl = isSafeHttpOrLocalUrl(m.secureUrl) ? m.secureUrl.trim() : '';
  if (!secureUrl) return null;

  const resourceType: MediaResourceType =
    m.resourceType === 'video' ? 'video' : 'image';

  const orderValue =
    typeof m.displayOrder === 'number'
      ? m.displayOrder
      : typeof m.order === 'number'
      ? m.order
      : fallbackIndex;

  const thumbnailUrl = isSafeHttpOrLocalUrl(m.thumbnailUrl)
    ? m.thumbnailUrl.trim()
    : null;

  return {
    id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `media-${fallbackIndex}`,
    publicId: typeof m.publicId === 'string' ? m.publicId.trim() : '',
    assetId: typeof m.assetId === 'string' ? m.assetId.trim() : null,
    secureUrl,
    resourceType,
    deliveryType,
    format: typeof m.format === 'string' && m.format.trim() ? m.format.trim() : resourceType === 'video' ? 'mp4' : 'jpg',
    width: typeof m.width === 'number' && Number.isFinite(m.width) ? m.width : 1200,
    height: typeof m.height === 'number' && Number.isFinite(m.height) ? m.height : 900,
    duration:
      typeof m.duration === 'number' && Number.isFinite(m.duration)
        ? m.duration
        : null,
    bytes: typeof m.bytes === 'number' && Number.isFinite(m.bytes) ? m.bytes : null,
    thumbnailUrl,
    altText: typeof m.altText === 'string' ? m.altText.trim() : '',
    order: orderValue,
    displayOrder: orderValue,
    uploadedAt: timestampToIso(m.uploadedAt) ?? undefined,
    focalPoint: typeof m.focalPoint === 'string' ? m.focalPoint.trim() : undefined,
  };
}

export interface FirestoreMediaPayload {
  id: string;
  publicId: string;
  assetId: string | null;
  secureUrl: string;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  format: string;
  width: number;
  height: number;
  duration: number | null;
  bytes: number | null;
  thumbnailUrl: string | null;
  displayOrder: number;
  altText: string;
  focalPoint: string | null;
}

export function normalizeHttpUrl(url: unknown, maxLength = 500): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  const normalized = trimmed.replace(/^https?:\/\//i, (match) => match.toLowerCase());
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return normalized.slice(0, maxLength);
  } catch {
    return null;
  }
}

export function normalizeHttpsUrl(url: unknown, maxLength = 1000): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  if (!/^https:\/\//i.test(trimmed)) return null;
  const normalized = trimmed.replace(/^https:\/\//i, 'https://');
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return null;
    return normalized.slice(0, maxLength);
  } catch {
    return null;
  }
}

/**
 * Serializes social links into exact 2-key `{ label, url }` objects matching
 * firestore.rules `isValidSocialLinks` (lowercase http/https protocol, trimmed bounds).
 */
export function serializeSocialLinksForFirestore(
  links: readonly SocialLink[] | null | undefined,
  maxCount: number
): SocialLink[] {
  if (!Array.isArray(links)) return [];
  const cap = Math.max(0, Math.min(8, maxCount));
  const result: SocialLink[] = [];
  for (const item of links) {
    if (result.length >= cap) break;
    if (!item || typeof item !== 'object') continue;
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 40) : '';
    const url = normalizeHttpUrl(item.url, 500);
    if (label && url) {
      result.push({ label, url });
    }
  }
  return result;
}

/**
 * Serializes a client MediaItem into the exact 15-key shape accepted by
 * firestore.rules `isValidMediaObject` (stripping client-only fields like `order` and `uploadedAt`).
 */
export function serializeMediaForFirestore(
  item: MediaItem | null | undefined,
  displayOrderOverride?: number
): FirestoreMediaPayload | null {
  if (!item) return null;
  const displayOrderRaw =
    typeof displayOrderOverride === 'number' && Number.isFinite(displayOrderOverride)
      ? displayOrderOverride
      : typeof item.displayOrder === 'number' && Number.isFinite(item.displayOrder)
      ? item.displayOrder
      : typeof item.order === 'number' && Number.isFinite(item.order)
      ? item.order
      : 0;

  const resourceType: MediaResourceType =
    item.resourceType === 'video' ? 'video' : 'image';
  const trimmedId = typeof item.id === 'string' ? item.id.trim() : '';
  const trimmedPublicId = typeof item.publicId === 'string' ? item.publicId.trim() : '';
  const trimmedAssetId = typeof item.assetId === 'string' ? item.assetId.trim() : '';
  const trimmedFormat = typeof item.format === 'string' ? item.format.trim().toLowerCase() : '';
  const trimmedFocalPoint = typeof item.focalPoint === 'string' ? item.focalPoint.trim() : '';

  const normalizedSecureUrl =
    normalizeHttpsUrl(item.secureUrl, 1000) ??
    String(item.secureUrl || '').trim().slice(0, 1000);

  const normalizedThumbnailUrl = normalizeHttpsUrl(item.thumbnailUrl, 1000);

  const clampInt = (val: unknown, min: number, max: number, fallback = 0): number => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    const rounded = Math.round(num);
    const clamped = Math.max(min, Math.min(max, rounded));
    return clamped === 0 ? 0 : clamped;
  };

  return {
    id: (trimmedId || trimmedPublicId || 'media').slice(0, 128),
    publicId: trimmedPublicId.slice(0, 300),
    assetId: trimmedAssetId ? trimmedAssetId.slice(0, 128) : null,
    secureUrl: normalizedSecureUrl,
    resourceType,
    deliveryType: item.deliveryType === 'authenticated' ? 'authenticated' : 'upload',
    format: (trimmedFormat || (resourceType === 'video' ? 'mp4' : 'jpg')).slice(0, 20),
    width: clampInt(item.width, 0, 20000, 0),
    height: clampInt(item.height, 0, 20000, 0),
    duration:
      typeof item.duration === 'number' && Number.isFinite(item.duration)
        ? Math.max(0, Math.min(7200, item.duration))
        : null,
    bytes:
      typeof item.bytes === 'number' && Number.isFinite(item.bytes)
        ? clampInt(item.bytes, 0, 104857600, 0)
        : null,
    thumbnailUrl: normalizedThumbnailUrl,
    displayOrder: clampInt(displayOrderRaw, 0, 100, 0),
    altText: String(item.altText || '').trim().slice(0, 300),
    focalPoint: trimmedFocalPoint ? trimmedFocalPoint.slice(0, 60) : null,
  };
}

/**
 * Derives consistent counts and filter flags from a post's media array.
 */
export function derivePostMediaMetadata(media: MediaItem[]): {
  photoCount: number;
  videoCount: number;
  hasImages: boolean;
  hasVideos: boolean;
  mediaTypes: MediaResourceType[];
} {
  let photoCount = 0;
  let videoCount = 0;
  for (const item of media) {
    if (item.resourceType === 'video') videoCount += 1;
    else photoCount += 1;
  }
  const mediaTypes: MediaResourceType[] = [];
  if (photoCount > 0) mediaTypes.push('image');
  if (videoCount > 0) mediaTypes.push('video');
  return {
    photoCount,
    videoCount,
    hasImages: photoCount > 0,
    hasVideos: videoCount > 0,
    mediaTypes,
  };
}

export function mapPostDoc(
  id: string,
  raw: Record<string, unknown>,
  options?: { allowAuthenticated?: boolean }
): Post {
  const rawMedia = Array.isArray(raw.media) ? raw.media : [];
  const media = rawMedia
    .map((item, idx) => mapMediaObject(item, idx, options))
    .filter((item): item is MediaItem => item !== null)
    .sort((a, b) => a.order - b.order);

  const derived = derivePostMediaMetadata(media);
  const createdAt = timestampToIso(raw.createdAt) ?? new Date(0).toISOString();
  const updatedAt = timestampToIso(raw.updatedAt) ?? createdAt;
  const memoryDate = timestampToIso(raw.memoryDate) ?? createdAt;
  const publishedAt = timestampToIso(raw.publishedAt);
  const parsedMemoryYear =
    typeof raw.memoryYear === 'number' && Number.isInteger(raw.memoryYear)
      ? raw.memoryYear
      : new Date(memoryDate).getUTCFullYear();

  const status: PublicationStatus =
    raw.status === 'published' ? 'published' : 'draft';

  const taggedMemberIds = Array.isArray(raw.taggedMemberIds)
    ? raw.taggedMemberIds.filter((val): val is string => typeof val === 'string' && val.trim().length > 0)
    : [];

  return {
    id,
    caption: typeof raw.caption === 'string' ? raw.caption.trim() : '',
    media,
    hasImages: derived.hasImages,
    hasVideos: derived.hasVideos,
    mediaTypes: derived.mediaTypes,
    photoCount: derived.photoCount,
    videoCount: derived.videoCount,
    taggedMemberIds,
    albumId: typeof raw.albumId === 'string' && raw.albumId.trim() ? raw.albumId.trim() : null,
    location: typeof raw.location === 'string' && raw.location.trim() ? raw.location.trim() : null,
    memoryDate,
    memoryYear: Number.isFinite(parsedMemoryYear) ? parsedMemoryYear : new Date().getUTCFullYear(),
    isFeatured: Boolean(raw.isFeatured),
    status,
    publishedAt,
    createdAt,
    updatedAt,
  };
}

export function mapMemberDoc(id: string, raw: Record<string, unknown>): Member {
  const displayOrder =
    typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
      ? raw.displayOrder
      : 0;
  const isActive = raw.isActive !== undefined ? Boolean(raw.isActive) : raw.status === 'published';
  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : typeof raw.fullName === 'string'
      ? raw.fullName.trim()
      : 'Member';
  const slug =
    typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : id;
  const avatar = mapMediaObject(raw.profileImage ?? raw.avatar, 0);
  const createdAt = timestampToIso(raw.createdAt) ?? new Date(0).toISOString();
  const updatedAt = timestampToIso(raw.updatedAt) ?? createdAt;

  return {
    id,
    slug,
    fullName: name,
    nickname: typeof raw.nickname === 'string' ? raw.nickname.trim() : '',
    shortBio:
      typeof raw.description === 'string'
        ? raw.description.trim()
        : typeof raw.shortBio === 'string'
        ? raw.shortBio.trim()
        : '',
    birthday:
      typeof raw.birthday === 'string' && SCHEMA_LIMITS.birthdayPattern.test(raw.birthday.trim())
        ? raw.birthday.trim()
        : null,
    showBirthday: Boolean(raw.showBirthday),
    socialLinks: mapSocialLinks(raw.socialLinks, SCHEMA_LIMITS.memberMaxSocialLinks),
    avatar,
    placeholderNumber: String(Math.max(1, displayOrder || 1)).padStart(2, '0'),
    placeholderTone: PLACEHOLDER_TONES[Math.abs(displayOrder) % PLACEHOLDER_TONES.length],
    isPlaceholderProfile: false,
    displayOrder,
    isActive,
    status: isActive ? 'published' : 'draft',
    createdAt,
    updatedAt,
  };
}

export function mapAlbumDoc(id: string, raw: Record<string, unknown>): Album {
  const rawCategory = typeof raw.category === 'string' ? raw.category : '';
  const category: AlbumCategory = VALID_ALBUM_CATEGORIES.includes(rawCategory as AlbumCategory)
    ? (rawCategory as AlbumCategory)
    : 'Random Memories';
  const createdAt = timestampToIso(raw.createdAt) ?? new Date(0).toISOString();
  const updatedAt = timestampToIso(raw.updatedAt) ?? createdAt;

  return {
    id,
    slug: typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : id,
    title: typeof raw.title === 'string' ? raw.title.trim() : 'Untitled Album',
    category,
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : null,
    coverMedia: mapMediaObject(raw.coverImage ?? raw.coverMedia, 0),
    coverIsShared: Boolean(raw.coverIsShared),
    mediaCount: 0,
    photoCount: 0,
    videoCount: 0,
    startDate: timestampToIso(raw.startDate),
    endDate: timestampToIso(raw.endDate),
    isFeatured: Boolean(raw.isFeatured),
    displayOrder:
      typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
        ? raw.displayOrder
        : 0,
    status: raw.status === 'published' ? 'published' : 'draft',
    createdAt,
    updatedAt,
  };
}

export function mapSettingsDoc(raw: Record<string, unknown> | null | undefined): SiteSettings {
  if (!raw) return DEFAULT_SITE_SETTINGS;

  const brandName =
    typeof raw.gangName === 'string' && raw.gangName.trim()
      ? raw.gangName.trim()
      : DEFAULT_SITE_SETTINGS.brandName;
  const tagline =
    typeof raw.tagline === 'string' && raw.tagline.trim()
      ? raw.tagline.trim()
      : DEFAULT_SITE_SETTINGS.tagline;

  const rawAbout =
    raw.aboutContent && typeof raw.aboutContent === 'object'
      ? (raw.aboutContent as Record<string, unknown>)
      : {};

  const storyParagraphs = Array.isArray(rawAbout.storyParagraphs)
    ? rawAbout.storyParagraphs
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .slice(0, 10)
    : DEFAULT_SITE_SETTINGS.aboutContent.storyParagraphs;

  const aboutContent: AboutContent = {
    intro:
      typeof rawAbout.intro === 'string' && rawAbout.intro.trim()
        ? rawAbout.intro.trim()
        : DEFAULT_SITE_SETTINGS.aboutContent.intro,
    storyTitle:
      typeof rawAbout.storyTitle === 'string' && rawAbout.storyTitle.trim()
        ? rawAbout.storyTitle.trim()
        : DEFAULT_SITE_SETTINGS.aboutContent.storyTitle,
    storyParagraphs,
    closingStatement:
      typeof rawAbout.closingStatement === 'string' && rawAbout.closingStatement.trim()
        ? rawAbout.closingStatement.trim()
        : DEFAULT_SITE_SETTINGS.aboutContent.closingStatement,
    groupPhoto: mapMediaObject(rawAbout.groupPhoto, 0),
    isPlaceholderCopy: false,
  };

  return {
    brandName,
    tagline,
    logo: mapMediaObject(raw.logo, 0),
    heroTitle:
      typeof raw.heroTitle === 'string' && raw.heroTitle.trim()
        ? raw.heroTitle.trim()
        : brandName,
    heroSupportingText:
      typeof raw.heroSubtitle === 'string' && raw.heroSubtitle.trim()
        ? raw.heroSubtitle.trim()
        : DEFAULT_SITE_SETTINGS.heroSupportingText,
    heroPhoto: mapMediaObject(raw.heroMedia, 0),
    statementQuote:
      typeof raw.friendshipStatement === 'string' && raw.friendshipStatement.trim()
        ? raw.friendshipStatement.trim()
        : DEFAULT_SITE_SETTINGS.statementQuote,
    statementPhoto: mapMediaObject(raw.statementPhoto, 0),
    gangSubtitle:
      typeof raw.gangSubtitle === 'string' && raw.gangSubtitle.trim()
        ? raw.gangSubtitle.trim()
        : DEFAULT_SITE_SETTINGS.gangSubtitle,
    footerNote:
      typeof raw.footerNote === 'string' && raw.footerNote.trim()
        ? raw.footerNote.trim()
        : DEFAULT_SITE_SETTINGS.footerNote,
    aboutContent,
    socialLinks: mapSocialLinks(raw.socialLinks, SCHEMA_LIMITS.settingsMaxSocialLinks),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}
