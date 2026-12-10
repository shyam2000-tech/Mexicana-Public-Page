import { getCloudinaryConfig } from './cloudinary.ts';
import { isMexicanaPublicId } from './mediaSecurity.ts';
import type { IMediaItem, ISettings } from './models/index.ts';
import { DEFAULT_SITE_SETTINGS } from '../src/services/dataDefaults.ts';
import type { MediaItem, SiteSettings, SocialLink } from '../src/types/index.ts';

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

function serializeOptionalMedia(
  raw: unknown,
  fieldName: string,
  cloudName: string
): { ok: true; value: IMediaItem | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: `${fieldName} must be a media object or null.` };
  }

  const m = raw as Record<string, unknown>;
  const publicId = m.publicId;
  if (!isMexicanaPublicId(publicId)) {
    return { ok: false, error: `${fieldName} has an invalid Cloudinary publicId.` };
  }

  const resourceType = m.resourceType === 'video' ? 'video' : 'image';
  const secureUrl = typeof m.secureUrl === 'string' ? m.secureUrl : m.url;
  if (!isValidCloudinaryUrl(secureUrl, cloudName)) {
    return {
      ok: false,
      error: `${fieldName} must use a verified Cloudinary HTTPS URL.`,
    };
  }

  const format =
    typeof m.format === 'string' && m.format.trim()
      ? m.format.trim().toLowerCase().slice(0, 20)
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

  return {
    ok: true,
    value: {
      type: resourceType,
      url: secureUrl.trim(),
      publicId,
      assetId: typeof m.assetId === 'string' ? m.assetId.trim().slice(0, 128) : null,
      resourceType,
      deliveryType: m.deliveryType === 'authenticated' ? 'authenticated' : 'upload',
      format,
      width,
      height,
      bytes,
      duration: null,
      thumbnailUrl: null,
      altText: typeof m.altText === 'string' ? m.altText.trim().slice(0, 300) : '',
      order: typeof m.order === 'number' && Number.isFinite(m.order) ? Math.max(0, Math.round(m.order)) : 0,
      focalPoint:
        typeof m.focalPoint === 'string' && m.focalPoint.trim()
          ? m.focalPoint.trim().slice(0, 60)
          : null,
    },
  };
}

function mapMediaToClient(m: IMediaItem | null | undefined): MediaItem | null {
  if (!m || !m.url) return null;
  return {
    id: m.assetId || m.publicId || 'media-0',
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
    order: m.order ?? 0,
    displayOrder: m.order ?? 0,
    focalPoint: m.focalPoint ?? undefined,
  };
}

export function mapSettingsDocumentToSiteSettings(
  doc: (Partial<ISettings> & { _id?: unknown }) | null | undefined
): SiteSettings {
  if (!doc) {
    return DEFAULT_SITE_SETTINGS;
  }

  const heroImages = Array.isArray(doc.heroImages) ? doc.heroImages : [];
  const heroPhoto = mapMediaToClient(heroImages[0] ?? null);

  return {
    brandName: doc.siteName?.trim() || DEFAULT_SITE_SETTINGS.brandName,
    tagline: doc.tagline?.trim() || DEFAULT_SITE_SETTINGS.tagline,
    logo: mapMediaToClient(doc.logo),
    heroTitle: doc.heroTitle?.trim() || doc.siteName?.trim() || DEFAULT_SITE_SETTINGS.heroTitle,
    heroSupportingText:
      doc.heroSubtitle?.trim() ||
      doc.siteDescription?.trim() ||
      DEFAULT_SITE_SETTINGS.heroSupportingText,
    heroPhoto,
    statementQuote: doc.statementQuote?.trim() ?? DEFAULT_SITE_SETTINGS.statementQuote,
    statementPhoto: mapMediaToClient(doc.statementPhoto),
    gangSubtitle: doc.gangSubtitle?.trim() ?? DEFAULT_SITE_SETTINGS.gangSubtitle,
    footerNote: doc.footerNote?.trim() ?? DEFAULT_SITE_SETTINGS.footerNote,
    aboutContent: {
      intro: doc.aboutContent?.intro?.trim() || DEFAULT_SITE_SETTINGS.aboutContent.intro,
      storyTitle:
        doc.aboutContent?.storyTitle?.trim() || DEFAULT_SITE_SETTINGS.aboutContent.storyTitle,
      storyParagraphs:
        Array.isArray(doc.aboutContent?.storyParagraphs) &&
        doc.aboutContent.storyParagraphs.length > 0
          ? doc.aboutContent.storyParagraphs
          : DEFAULT_SITE_SETTINGS.aboutContent.storyParagraphs,
      closingStatement:
        doc.aboutContent?.closingStatement?.trim() ||
        DEFAULT_SITE_SETTINGS.aboutContent.closingStatement,
      groupPhoto: mapMediaToClient(doc.aboutContent?.groupPhoto),
      isPlaceholderCopy: false,
    },
    socialLinks: Array.isArray(doc.socialLinks)
      ? doc.socialLinks.map((l) => ({ label: l.label, url: l.url }))
      : [],
    updatedAt:
      doc.updatedAt instanceof Date
        ? doc.updatedAt.toISOString()
        : typeof doc.updatedAt === 'string'
        ? doc.updatedAt
        : null,
  };
}

export interface NormalizedSettingsWrite {
  siteName: string;
  tagline: string;
  siteDescription: string;
  logo: IMediaItem | null;
  heroImages: IMediaItem[];
  heroTitle: string;
  heroSubtitle: string;
  statementQuote: string;
  statementPhoto: IMediaItem | null;
  gangSubtitle: string;
  footerNote: string;
  aboutContent: {
    intro: string;
    storyTitle: string;
    storyParagraphs: string[];
    closingStatement: string;
    groupPhoto: IMediaItem | null;
  };
  socialLinks: SocialLink[];
}

export function validateSettingsPayload(
  body: Record<string, unknown>,
  cloudName = getCloudinaryConfig().cloudName
): { ok: true; data: NormalizedSettingsWrite } | { ok: false; error: string } {
  const rawName =
    typeof body.brandName === 'string'
      ? body.brandName
      : typeof body.siteName === 'string'
      ? body.siteName
      : '';
  const siteName = rawName.trim().slice(0, 80);
  if (!siteName) {
    return { ok: false, error: 'Website name is required.' };
  }

  const tagline = typeof body.tagline === 'string' ? body.tagline.trim().slice(0, 160) : '';
  if (!tagline) {
    return { ok: false, error: 'Tagline is required.' };
  }

  const logoResult = serializeOptionalMedia(body.logo, 'logo', cloudName);
  if (!logoResult.ok) return logoResult;

  const rawHero = body.heroPhoto ?? (Array.isArray(body.heroImages) ? body.heroImages[0] : null);
  const heroResult = serializeOptionalMedia(rawHero, 'heroPhoto', cloudName);
  if (!heroResult.ok) return heroResult;

  const statementPhotoResult = serializeOptionalMedia(
    body.statementPhoto,
    'statementPhoto',
    cloudName
  );
  if (!statementPhotoResult.ok) return statementPhotoResult;

  const rawAbout =
    body.aboutContent && typeof body.aboutContent === 'object' && !Array.isArray(body.aboutContent)
      ? (body.aboutContent as Record<string, unknown>)
      : {};

  const groupPhotoResult = serializeOptionalMedia(
    rawAbout.groupPhoto,
    'aboutContent.groupPhoto',
    cloudName
  );
  if (!groupPhotoResult.ok) return groupPhotoResult;

  const storyParagraphs = Array.isArray(rawAbout.storyParagraphs)
    ? rawAbout.storyParagraphs
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.trim().slice(0, 1000))
        .slice(0, 10)
    : DEFAULT_SITE_SETTINGS.aboutContent.storyParagraphs;

  const socialLinks: SocialLink[] = [];
  if (Array.isArray(body.socialLinks)) {
    if (body.socialLinks.length > 8) {
      return { ok: false, error: 'A maximum of 8 social links is allowed.' };
    }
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
      socialLinks.push({ label, url });
    }
  }

  const heroSubtitle =
    typeof body.heroSupportingText === 'string'
      ? body.heroSupportingText.trim().slice(0, 240)
      : typeof body.heroSubtitle === 'string'
      ? body.heroSubtitle.trim().slice(0, 240)
      : '';

  return {
    ok: true,
    data: {
      siteName,
      tagline,
      siteDescription: heroSubtitle || DEFAULT_SITE_SETTINGS.heroSupportingText,
      logo: logoResult.value,
      heroImages: heroResult.value ? [heroResult.value] : [],
      heroTitle:
        typeof body.heroTitle === 'string' && body.heroTitle.trim()
          ? body.heroTitle.trim().slice(0, 120)
          : siteName,
      heroSubtitle,
      statementQuote:
        typeof body.statementQuote === 'string'
          ? body.statementQuote.trim().slice(0, 240)
          : '',
      statementPhoto: statementPhotoResult.value,
      gangSubtitle:
        typeof body.gangSubtitle === 'string'
          ? body.gangSubtitle.trim().slice(0, 180)
          : '',
      footerNote:
        typeof body.footerNote === 'string'
          ? body.footerNote.trim().slice(0, 240)
          : '',
      aboutContent: {
        intro:
          typeof rawAbout.intro === 'string'
            ? rawAbout.intro.trim().slice(0, 600)
            : DEFAULT_SITE_SETTINGS.aboutContent.intro,
        storyTitle:
          typeof rawAbout.storyTitle === 'string'
            ? rawAbout.storyTitle.trim().slice(0, 120)
            : DEFAULT_SITE_SETTINGS.aboutContent.storyTitle,
        storyParagraphs,
        closingStatement:
          typeof rawAbout.closingStatement === 'string'
            ? rawAbout.closingStatement.trim().slice(0, 300)
            : DEFAULT_SITE_SETTINGS.aboutContent.closingStatement,
        groupPhoto: groupPhotoResult.value,
      },
      socialLinks,
    },
  };
}
