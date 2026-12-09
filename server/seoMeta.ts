export interface SeoMetaPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogType: 'website' | 'article';
  ogImage?: string | null;
  siteName: string;
}

export interface PublicFirestoreDocument {
  id: string;
  fields: Record<string, unknown>;
}

/**
 * Escapes untrusted strings for safe inclusion inside HTML attributes and title tags.
 */
export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Validates that an incoming Origin header on /api/* requests matches the
 * application's own Host / X-Forwarded-Host or configured APP_URL.
 * Same-origin requests without an Origin header (e.g. GET or server probes) are permitted.
 */
export function isAllowedApiOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  appUrl?: string
): boolean {
  if (!originHeader) return true;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  const normalizedHost = (hostHeader ?? '').split(',')[0].trim().toLowerCase();
  if (normalizedHost && parsedOrigin.host.toLowerCase() === normalizedHost) {
    return true;
  }

  if (appUrl) {
    try {
      const configured = new URL(appUrl.trim());
      if (parsedOrigin.origin.toLowerCase() === configured.origin.toLowerCase()) {
        return true;
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }

  return false;
}

/**
 * Builds a Content-Security-Policy tailored for MEXICANA's exact dependencies:
 * Firebase Auth/Firestore, Cloudinary media delivery/upload, and Google Fonts.
 * Preserves iframe compatibility for Google AI Studio previews.
 */
export function buildCspHeader(isProduction: boolean): string {
  const scriptSrc = isProduction
    ? ["'self'", 'https://apis.google.com', 'https://www.gstatic.com']
    : [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        'https://apis.google.com',
        'https://www.gstatic.com',
      ];

  const connectSrc = [
    "'self'",
    'https://*.googleapis.com',
    'https://*.firebaseio.com',
    'wss://*.firebaseio.com',
    'https://*.firebaseapp.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://api.cloudinary.com',
    'https://res.cloudinary.com',
    ...(isProduction ? [] : ['ws://localhost:*', 'wss://localhost:*']),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https://res.cloudinary.com https://*.googleusercontent.com data: blob:",
    "media-src 'self' https://res.cloudinary.com blob:",
    `connect-src ${connectSrc.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return directives.join('; ');
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /api/',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export interface SitemapEntry {
  path: string;
  lastmod?: string | null;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

export function buildSitemapXml(origin: string, entries: SitemapEntry[]): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const seen = new Set<string>();
  const urlBlocks: string[] = [];

  for (const entry of entries) {
    const normalizedPath = entry.path.startsWith('/') ? entry.path : `/${entry.path}`;
    if (
      normalizedPath.startsWith('/admin') ||
      normalizedPath.startsWith('/api') ||
      seen.has(normalizedPath)
    ) {
      continue;
    }
    seen.add(normalizedPath);

    const loc = escapeHtmlAttr(`${cleanOrigin}${normalizedPath}`);
    const parts = [`    <loc>${loc}</loc>`];
    if (entry.lastmod) {
      parts.push(`    <lastmod>${escapeHtmlAttr(entry.lastmod.slice(0, 10))}</lastmod>`);
    }
    if (entry.changefreq) {
      parts.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    }
    if (entry.priority) {
      parts.push(`    <priority>${entry.priority}</priority>`);
    }
    urlBlocks.push(`  <url>\n${parts.join('\n')}\n  </url>`);
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urlBlocks,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Decodes a Firestore REST API typed value into a plain JS value.
 */
export function decodeFirestoreValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] })?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> })?.fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, child] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(child);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreDocument(raw: unknown): PublicFirestoreDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as { name?: unknown; fields?: Record<string, unknown> };
  if (typeof doc.name !== 'string') return null;
  const segments = doc.name.split('/');
  const id = segments[segments.length - 1] || '';
  const decoded: Record<string, unknown> = {};
  if (doc.fields && typeof doc.fields === 'object') {
    for (const [key, val] of Object.entries(doc.fields)) {
      decoded[key] = decodeFirestoreValue(val);
    }
  }
  return { id, fields: decoded };
}

/**
 * Extracts a safe PUBLIC preview image URL from a Firestore media object.
 * Strictly blocks any confidential `authenticated` deliveryType media.
 */
export function extractSafePublicPreviewImage(media: unknown): string | null {
  if (!media || typeof media !== 'object') return null;
  const m = media as Record<string, unknown>;
  if (m.deliveryType === 'authenticated') return null;

  const resourceType = m.resourceType === 'video' ? 'video' : 'image';
  const candidate =
    resourceType === 'video'
      ? typeof m.thumbnailUrl === 'string' && m.thumbnailUrl.startsWith('https://')
        ? m.thumbnailUrl
        : null
      : typeof m.secureUrl === 'string' && m.secureUrl.startsWith('https://')
      ? m.secureUrl
      : null;

  if (!candidate) return null;

  // Optimize Cloudinary OG preview image to 1200px jpg/auto
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/.exec(candidate);
  if (match) {
    const [, prefix, rest] = match;
    if (!/^[a-z]{1,3}_/.test(rest)) {
      return `${prefix}f_jpg,q_auto,c_limit,w_1200/${rest}`;
    }
  }

  return candidate;
}

function truncateText(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export interface SeoDataFetcher {
  getSettings: () => Promise<Record<string, unknown> | null>;
  getPublishedPost: (postId: string) => Promise<Record<string, unknown> | null>;
  getPublishedAlbum: (slugOrId: string) => Promise<Record<string, unknown> | null>;
  getActiveMember: (slugOrId: string) => Promise<Record<string, unknown> | null>;
}

/**
 * Resolves route-specific SEO and OpenGraph metadata safely on the server.
 * Never leaks draft posts, draft albums, inactive members, or private media.
 */
export async function resolveRouteSeoMeta(
  pathname: string,
  origin: string,
  fetcher?: SeoDataFetcher
): Promise<SeoMetaPayload> {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = pathname.split('?')[0] || '/';
  const canonicalUrl = `${cleanOrigin}${cleanPath === '/' ? '/' : cleanPath}`;

  // Admin routes: strictly noindex, static title, zero Firestore lookup
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return {
      title: 'Administrator — MEXICANA',
      description: 'Authorized administrator access for MEXICANA.',
      canonicalUrl,
      robots: 'noindex, nofollow, noarchive',
      ogType: 'website',
      ogImage: null,
      siteName: 'MEXICANA',
    };
  }

  const settings = (await fetcher?.getSettings().catch(() => null)) ?? null;
  const siteName =
    typeof settings?.gangName === 'string' && settings.gangName.trim()
      ? settings.gangName.trim()
      : 'MEXICANA';
  const tagline =
    typeof settings?.tagline === 'string' && settings.tagline.trim()
      ? settings.tagline.trim()
      : 'More Than Friends.';
  const defaultDesc =
    typeof settings?.heroSubtitle === 'string' && settings.heroSubtitle.trim()
      ? settings.heroSubtitle.trim()
      : `${tagline} Explore photographs, videos, trips, albums, and unforgettable memories of the ${siteName} crew.`;
  const defaultImage = extractSafePublicPreviewImage(settings?.heroMedia);

  // Individual published post: /feed/:postId
  const postMatch = /^\/feed\/([a-zA-Z0-9_-]{1,128})$/.exec(cleanPath);
  if (postMatch && fetcher) {
    const post = await fetcher.getPublishedPost(postMatch[1]).catch(() => null);
    if (post && post.status === 'published') {
      const rawCaption = typeof post.caption === 'string' ? post.caption.trim() : '';
      const location = typeof post.location === 'string' ? post.location.trim() : '';
      const mediaList = Array.isArray(post.media) ? post.media : [];
      const firstPublicImage =
        mediaList.map(extractSafePublicPreviewImage).find(Boolean) ?? defaultImage;

      const title = rawCaption
        ? `${truncateText(rawCaption, 54)} — ${siteName}`
        : location
        ? `${location} Memory — ${siteName}`
        : `Memory — ${siteName}`;

      const description = rawCaption
        ? truncateText(location ? `${rawCaption} · ${location}` : rawCaption, 155)
        : `Shared memory from ${siteName}${location ? ` in ${location}` : ''}. ${tagline}`;

      return {
        title,
        description,
        canonicalUrl,
        robots: 'index, follow',
        ogType: 'article',
        ogImage: firstPublicImage,
        siteName,
      };
    }
  }

  // Individual published album: /albums/:albumId
  const albumMatch = /^\/albums\/([a-zA-Z0-9_-]{1,128})$/.exec(cleanPath);
  if (albumMatch && fetcher) {
    const album = await fetcher.getPublishedAlbum(albumMatch[1]).catch(() => null);
    if (album && album.status === 'published') {
      const albumTitle =
        typeof album.title === 'string' && album.title.trim() ? album.title.trim() : 'Album';
      const albumDesc =
        typeof album.description === 'string' && album.description.trim()
          ? truncateText(album.description, 155)
          : `Browse photos and videos from the ${albumTitle} album on ${siteName}.`;
      const albumImage = extractSafePublicPreviewImage(album.coverImage) ?? defaultImage;

      return {
        title: `${albumTitle} — ${siteName}`,
        description: albumDesc,
        canonicalUrl,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: albumImage,
        siteName,
      };
    }
  }

  // Individual active member: /members/:memberId
  const memberMatch = /^\/members\/([a-zA-Z0-9_-]{1,128})$/.exec(cleanPath);
  if (memberMatch && fetcher) {
    const member = await fetcher.getActiveMember(memberMatch[1]).catch(() => null);
    if (member && member.isActive === true) {
      const memberName =
        typeof member.name === 'string' && member.name.trim() ? member.name.trim() : 'Member';
      const memberDesc =
        typeof member.description === 'string' && member.description.trim()
          ? truncateText(member.description, 155)
          : `Explore ${memberName}'s profile and tagged memories with ${siteName}.`;
      const memberImage = extractSafePublicPreviewImage(member.profileImage) ?? defaultImage;

      return {
        title: `${memberName} — ${siteName}`,
        description: memberDesc,
        canonicalUrl,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: memberImage,
        siteName,
      };
    }
  }

  const staticRoutes: Record<string, { title: string; description: string }> = {
    '/': {
      title: `${siteName} — ${tagline}`,
      description: defaultDesc,
    },
    '/feed': {
      title: `Feed — ${siteName}`,
      description: `Browse the latest published photos, videos, and stories from ${siteName}.`,
    },
    '/gallery': {
      title: `Gallery — ${siteName}`,
      description: `Explore the full photography and video archive of ${siteName}.`,
    },
    '/members': {
      title: `The Gang — ${siteName}`,
      description: `Meet the friends behind ${siteName} and explore their shared memories.`,
    },
    '/albums': {
      title: `Our Adventures — ${siteName}`,
      description: `Browse curated trip, birthday, football, and weekend albums from ${siteName}.`,
    },
    '/memories': {
      title: `Our Memories — ${siteName}`,
      description: `Walk through the chronological timeline of ${siteName} memories year by year.`,
    },
    '/about': {
      title: `About Us — ${siteName}`,
      description: `The story, people, and bond behind ${siteName}. ${tagline}`,
    },
  };

  const matched = staticRoutes[cleanPath];
  if (matched) {
    return {
      title: matched.title,
      description: matched.description,
      canonicalUrl,
      robots: 'index, follow',
      ogType: 'website',
      ogImage: defaultImage,
      siteName,
    };
  }

  return {
    title: `${siteName} — ${tagline}`,
    description: defaultDesc,
    canonicalUrl,
    robots: 'noindex, follow',
    ogType: 'website',
    ogImage: defaultImage,
    siteName,
  };
}

/**
 * Replaces the default SEO & social meta tags in index.html with route-specific values.
 */
export function injectSeoMetaIntoHtml(html: string, meta: SeoMetaPayload): string {
  const title = escapeHtmlAttr(meta.title);
  const desc = escapeHtmlAttr(meta.description);
  const canonical = escapeHtmlAttr(meta.canonicalUrl);
  const robots = escapeHtmlAttr(meta.robots);
  const siteName = escapeHtmlAttr(meta.siteName);
  const ogType = escapeHtmlAttr(meta.ogType);

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);

  const metaTags = [
    `<meta name="description" content="${desc}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${canonical}" />`,
    `<meta property="og:site_name" content="${siteName}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    ...(meta.ogImage
      ? [
          `<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`,
          `<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImage)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="${meta.ogImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
  ].join('\n    ');

  // Strip static placeholder meta tags before injecting fresh route tags
  out = out
    .replace(/<meta\s+name="description"[\s\S]*?\/>\s*/gi, '')
    .replace(/<meta\s+name="robots"[\s\S]*?\/>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>\s*/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[\s\S]*?\/>\s*/gi, '')
    .replace(/<meta\s+name="twitter:[^"]+"[\s\S]*?\/>\s*/gi, '');

  return out.replace(/<\/title>/i, `</title>\n    ${metaTags}`);
}
