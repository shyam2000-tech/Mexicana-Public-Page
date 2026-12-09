import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type FieldValue,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { SiteSettings, SocialLink } from '../types';
import {
  DEFAULT_SITE_SETTINGS,
  mapSettingsDoc,
  SCHEMA_LIMITS,
  serializeMediaForFirestore,
  serializeSocialLinksForFirestore,
  type FirestoreMediaPayload,
} from './firestoreConverters';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

const SETTINGS_DOC_PATH = 'settings/website';

export interface WebsiteSettingsWritePayload<TTimestamp = FieldValue> {
  gangName: string;
  tagline: string;
  logo: FirestoreMediaPayload | null;
  heroMedia: FirestoreMediaPayload | null;
  heroTitle: string;
  heroSubtitle: string;
  aboutContent: {
    intro: string;
    storyTitle: string;
    storyParagraphs: string[];
    closingStatement: string;
    groupPhoto: FirestoreMediaPayload | null;
  };
  friendshipStatement: string;
  statementPhoto: FirestoreMediaPayload | null;
  gangSubtitle: string;
  footerNote: string;
  socialLinks: SocialLink[];
  updatedAt: TTimestamp;
}

const REQUIRED_MEDIA_KEYS = [
  'id',
  'publicId',
  'secureUrl',
  'resourceType',
  'format',
  'width',
  'height',
  'displayOrder',
] as const;

const ALLOWED_MEDIA_KEYS = new Set<string>([
  'id',
  'publicId',
  'assetId',
  'secureUrl',
  'resourceType',
  'deliveryType',
  'format',
  'width',
  'height',
  'duration',
  'bytes',
  'thumbnailUrl',
  'displayOrder',
  'altText',
  'focalPoint',
]);

const REQUIRED_ABOUT_KEYS = [
  'intro',
  'storyTitle',
  'storyParagraphs',
  'closingStatement',
  'groupPhoto',
] as const;

const REQUIRED_SETTINGS_KEYS = [
  'gangName',
  'tagline',
  'logo',
  'heroMedia',
  'heroTitle',
  'heroSubtitle',
  'aboutContent',
  'friendshipStatement',
  'statementPhoto',
  'gangSubtitle',
  'footerNote',
  'socialLinks',
  'updatedAt',
] as const;

/**
 * Pure mirror of firestore.rules `isValidMediaObject(m)` for client preflight
 * validation and automated unit testing.
 */
export function validateMediaObjectForRules(
  value: unknown,
  fieldPath: string
): string[] {
  if (value === null) return [];
  const errors: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return [`${fieldPath} must be a media object or null.`];
  }
  const m = value as Record<string, unknown>;
  const keys = Object.keys(m);

  for (const req of REQUIRED_MEDIA_KEYS) {
    if (!(req in m)) errors.push(`${fieldPath}.${req} is required.`);
  }
  for (const key of keys) {
    if (!ALLOWED_MEDIA_KEYS.has(key)) {
      errors.push(`${fieldPath}.${key} is not an allowed media key.`);
    }
  }

  if (typeof m.id !== 'string' || m.id.length < 1 || m.id.length > 128) {
    errors.push(`${fieldPath}.id must be a string between 1 and 128 characters.`);
  }
  if (typeof m.publicId !== 'string' || m.publicId.length < 1 || m.publicId.length > 300) {
    errors.push(`${fieldPath}.publicId must be a string between 1 and 300 characters.`);
  }
  if (
    'assetId' in m &&
    m.assetId !== null &&
    (typeof m.assetId !== 'string' || m.assetId.length > 128)
  ) {
    errors.push(`${fieldPath}.assetId must be null or a string <= 128 characters.`);
  }
  if (
    typeof m.secureUrl !== 'string' ||
    m.secureUrl.length < 1 ||
    m.secureUrl.length > 1000 ||
    !/^https:\/\/.*$/.test(m.secureUrl)
  ) {
    errors.push(`${fieldPath}.secureUrl must be a valid https:// URL (<= 1000 chars).`);
  }
  if (m.resourceType !== 'image' && m.resourceType !== 'video') {
    errors.push(`${fieldPath}.resourceType must be "image" or "video".`);
  }
  if (
    'deliveryType' in m &&
    m.deliveryType !== 'upload' &&
    m.deliveryType !== 'authenticated'
  ) {
    errors.push(`${fieldPath}.deliveryType must be "upload" or "authenticated".`);
  }
  if (typeof m.format !== 'string' || m.format.length < 1 || m.format.length > 20) {
    errors.push(`${fieldPath}.format must be a string between 1 and 20 characters.`);
  }
  if (
    typeof m.width !== 'number' ||
    !Number.isSafeInteger(m.width) ||
    m.width < 0 ||
    m.width > 20000
  ) {
    errors.push(`${fieldPath}.width must be an integer between 0 and 20000.`);
  }
  if (
    typeof m.height !== 'number' ||
    !Number.isSafeInteger(m.height) ||
    m.height < 0 ||
    m.height > 20000
  ) {
    errors.push(`${fieldPath}.height must be an integer between 0 and 20000.`);
  }
  if (
    'duration' in m &&
    m.duration !== null &&
    (typeof m.duration !== 'number' ||
      !Number.isFinite(m.duration) ||
      m.duration < 0 ||
      m.duration > 7200)
  ) {
    errors.push(`${fieldPath}.duration must be null or a number between 0 and 7200.`);
  }
  if (
    'bytes' in m &&
    m.bytes !== null &&
    (typeof m.bytes !== 'number' ||
      !Number.isSafeInteger(m.bytes) ||
      m.bytes < 0 ||
      m.bytes > 104857600)
  ) {
    errors.push(`${fieldPath}.bytes must be null or an integer between 0 and 104857600.`);
  }
  if (
    'thumbnailUrl' in m &&
    m.thumbnailUrl !== null &&
    (typeof m.thumbnailUrl !== 'string' ||
      m.thumbnailUrl.length < 1 ||
      m.thumbnailUrl.length > 1000 ||
      !/^https:\/\/.*$/.test(m.thumbnailUrl))
  ) {
    errors.push(`${fieldPath}.thumbnailUrl must be null or a valid https:// URL.`);
  }
  if (
    typeof m.displayOrder !== 'number' ||
    !Number.isSafeInteger(m.displayOrder) ||
    m.displayOrder < 0 ||
    m.displayOrder > 100
  ) {
    errors.push(`${fieldPath}.displayOrder must be an integer between 0 and 100.`);
  }
  if (
    'altText' in m &&
    m.altText !== null &&
    (typeof m.altText !== 'string' || m.altText.length > 300)
  ) {
    errors.push(`${fieldPath}.altText must be null or a string <= 300 characters.`);
  }
  if (
    'focalPoint' in m &&
    m.focalPoint !== null &&
    (typeof m.focalPoint !== 'string' || m.focalPoint.length > 60)
  ) {
    errors.push(`${fieldPath}.focalPoint must be null or a string <= 60 characters.`);
  }

  return errors;
}

/**
 * Pure mirror of firestore.rules `isValidWebsiteSettings(data)`.
 * Returns an empty array when the payload satisfies every schema predicate.
 */
export function validateWebsiteSettingsPayloadForRules(
  data: WebsiteSettingsWritePayload<unknown>
): string[] {
  const errors: string[] = [];
  const rec = data as unknown as Record<string, unknown>;
  const keys = Object.keys(rec);

  for (const req of REQUIRED_SETTINGS_KEYS) {
    if (!(req in rec)) errors.push(`settings.${req} is required.`);
  }
  for (const key of keys) {
    if (!(REQUIRED_SETTINGS_KEYS as readonly string[]).includes(key)) {
      errors.push(`settings.${key} is not an allowed top-level key.`);
    }
  }

  if (typeof data.gangName !== 'string' || data.gangName.length < 1 || data.gangName.length > 80) {
    errors.push('gangName must be 1..80 characters.');
  }
  if (typeof data.tagline !== 'string' || data.tagline.length < 1 || data.tagline.length > 160) {
    errors.push('tagline must be 1..160 characters.');
  }

  errors.push(...validateMediaObjectForRules(data.logo, 'logo'));
  errors.push(...validateMediaObjectForRules(data.heroMedia, 'heroMedia'));
  errors.push(...validateMediaObjectForRules(data.statementPhoto, 'statementPhoto'));

  if (typeof data.heroTitle !== 'string' || data.heroTitle.length > 120) {
    errors.push('heroTitle must be a string <= 120 characters.');
  }
  if (typeof data.heroSubtitle !== 'string' || data.heroSubtitle.length > 240) {
    errors.push('heroSubtitle must be a string <= 240 characters.');
  }
  if (typeof data.friendshipStatement !== 'string' || data.friendshipStatement.length > 240) {
    errors.push('friendshipStatement must be a string <= 240 characters.');
  }
  if (typeof data.gangSubtitle !== 'string' || data.gangSubtitle.length > 180) {
    errors.push('gangSubtitle must be a string <= 180 characters.');
  }
  if (typeof data.footerNote !== 'string' || data.footerNote.length > 240) {
    errors.push('footerNote must be a string <= 240 characters.');
  }

  const about = data.aboutContent as unknown as Record<string, unknown>;
  if (!about || typeof about !== 'object' || Array.isArray(about)) {
    errors.push('aboutContent must be an object.');
  } else {
    for (const req of REQUIRED_ABOUT_KEYS) {
      if (!(req in about)) errors.push(`aboutContent.${req} is required.`);
    }
    for (const key of Object.keys(about)) {
      if (!(REQUIRED_ABOUT_KEYS as readonly string[]).includes(key)) {
        errors.push(`aboutContent.${key} is not an allowed key.`);
      }
    }
    if (typeof data.aboutContent.intro !== 'string' || data.aboutContent.intro.length > 600) {
      errors.push('aboutContent.intro must be a string <= 600 characters.');
    }
    if (
      typeof data.aboutContent.storyTitle !== 'string' ||
      data.aboutContent.storyTitle.length > 120
    ) {
      errors.push('aboutContent.storyTitle must be a string <= 120 characters.');
    }
    if (
      !Array.isArray(data.aboutContent.storyParagraphs) ||
      data.aboutContent.storyParagraphs.length > 10
    ) {
      errors.push('aboutContent.storyParagraphs must be an array of <= 10 strings.');
    } else {
      data.aboutContent.storyParagraphs.forEach((p, idx) => {
        if (typeof p !== 'string' || p.length > 1000) {
          errors.push(`aboutContent.storyParagraphs[${idx}] must be a string <= 1000 characters.`);
        }
      });
    }
    if (
      typeof data.aboutContent.closingStatement !== 'string' ||
      data.aboutContent.closingStatement.length > 300
    ) {
      errors.push('aboutContent.closingStatement must be a string <= 300 characters.');
    }
    errors.push(
      ...validateMediaObjectForRules(data.aboutContent.groupPhoto, 'aboutContent.groupPhoto')
    );
  }

  if (!Array.isArray(data.socialLinks) || data.socialLinks.length > 8) {
    errors.push('socialLinks must be an array of <= 8 items.');
  } else {
    data.socialLinks.forEach((link, idx) => {
      const linkObj = link as unknown as Record<string, unknown>;
      const linkKeys = Object.keys(linkObj);
      if (
        !linkObj ||
        typeof linkObj !== 'object' ||
        linkKeys.length !== 2 ||
        !('label' in linkObj) ||
        !('url' in linkObj)
      ) {
        errors.push(`socialLinks[${idx}] must contain only "label" and "url".`);
        return;
      }
      if (typeof link.label !== 'string' || link.label.length < 1 || link.label.length > 40) {
        errors.push(`socialLinks[${idx}].label must be 1..40 characters.`);
      }
      if (
        typeof link.url !== 'string' ||
        link.url.length < 1 ||
        link.url.length > 500 ||
        !/^https?:\/\/.*$/.test(link.url)
      ) {
        errors.push(`socialLinks[${idx}].url must start with http:// or https:// (<= 500 chars).`);
      }
    });
  }

  if (data.updatedAt == null) {
    errors.push('updatedAt server timestamp is required.');
  }

  return errors;
}

/**
 * Pure builder producing the exact 13-key Firestore document payload expected by
 * firestore.rules `isValidWebsiteSettings`.
 */
export function buildWebsiteSettingsWritePayload<TTimestamp = FieldValue>(
  payload: Omit<SiteSettings, 'updatedAt'>,
  updatedAtValue: TTimestamp
): WebsiteSettingsWritePayload<TTimestamp> {
  return {
    gangName: payload.brandName.trim().slice(0, 80) || 'MEXICANA',
    tagline: payload.tagline.trim().slice(0, 160) || 'More Than Friends.',
    logo: serializeMediaForFirestore(payload.logo, 0),
    heroMedia: serializeMediaForFirestore(payload.heroPhoto, 0),
    heroTitle: (payload.heroTitle ?? payload.brandName).trim().slice(0, 120),
    heroSubtitle: payload.heroSupportingText.trim().slice(0, 240),
    aboutContent: {
      intro: payload.aboutContent.intro.trim().slice(0, 600),
      storyTitle: payload.aboutContent.storyTitle.trim().slice(0, 120),
      storyParagraphs: payload.aboutContent.storyParagraphs
        .map((p) => p.trim().slice(0, 1000))
        .filter(Boolean)
        .slice(0, 10),
      closingStatement: payload.aboutContent.closingStatement.trim().slice(0, 300),
      groupPhoto: serializeMediaForFirestore(payload.aboutContent.groupPhoto, 0),
    },
    friendshipStatement: payload.statementQuote.trim().slice(0, 240),
    statementPhoto: serializeMediaForFirestore(payload.statementPhoto, 0),
    gangSubtitle: payload.gangSubtitle.trim().slice(0, 180),
    footerNote: payload.footerNote.trim().slice(0, 240),
    socialLinks: serializeSocialLinksForFirestore(
      payload.socialLinks,
      SCHEMA_LIMITS.settingsMaxSocialLinks
    ),
    updatedAt: updatedAtValue,
  };
}

/**
 * Fetches public website branding and editorial settings from settings/website.
 * Returns neutral MEXICANA defaults if the document has not yet been created.
 */
export async function fetchWebsiteSettings(): Promise<SiteSettings> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    'settings:website',
    async () => {
      try {
        const snapshot = await getDoc(doc(firestore, 'settings', 'website'));
        if (!snapshot.exists()) {
          return DEFAULT_SITE_SETTINGS;
        }
        return mapSettingsDoc(snapshot.data() as Record<string, unknown>);
      } catch (error) {
        const message =
          error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
        if (
          message.includes('client is offline') ||
          message.includes('unavailable') ||
          message.includes('not-found')
        ) {
          return DEFAULT_SITE_SETTINGS;
        }
        handleFirestoreError(error, OperationType.GET, SETTINGS_DOC_PATH);
      }
    },
    120_000
  );
}

/**
 * Administrator-only settings create/update for settings/website.
 * Validates the outgoing payload against every firestore.rules constraint before writing.
 */
export async function updateWebsiteSettingsAdmin(
  payload: Omit<SiteSettings, 'updatedAt'>
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }

  const sanitized = buildWebsiteSettingsWritePayload(payload, serverTimestamp());
  const validationErrors = validateWebsiteSettingsPayloadForRules(sanitized);
  if (validationErrors.length > 0) {
    throw new Error(
      `Settings payload failed validation before saving: ${validationErrors[0]}`
    );
  }

  try {
    await setDoc(doc(db, 'settings', 'website'), sanitized, { merge: false });
    invalidateCacheByPrefix('settings:');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SETTINGS_DOC_PATH);
  }
}
