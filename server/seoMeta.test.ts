import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCspHeader,
  buildRobotsTxt,
  buildSitemapXml,
  escapeHtmlAttr,
  extractSafePublicPreviewImage,
  injectSeoMetaIntoHtml,
  isAllowedApiOrigin,
  resolveRouteSeoMeta,
  type SeoDataFetcher,
} from './seoMeta.ts';

test('isAllowedApiOrigin allows same-origin and configured APP_URL, rejects cross-origin', () => {
  assert.equal(isAllowedApiOrigin(undefined, 'mexicana.example.com'), true);
  assert.equal(
    isAllowedApiOrigin('https://mexicana.example.com', 'mexicana.example.com'),
    true
  );
  assert.equal(
    isAllowedApiOrigin(
      'https://app.mexicana.test',
      'internal-host:3000',
      'https://app.mexicana.test'
    ),
    true
  );
  assert.equal(
    isAllowedApiOrigin('https://evil.attacker.test', 'mexicana.example.com'),
    false
  );
  assert.equal(
    isAllowedApiOrigin('javascript:alert(1)', 'mexicana.example.com'),
    false
  );
});

test('buildCspHeader allows Firebase & Cloudinary while blocking unsafe-eval in production', () => {
  const prodCsp = buildCspHeader(true);
  assert.ok(prodCsp.includes('https://res.cloudinary.com'));
  assert.ok(prodCsp.includes('https://api.cloudinary.com'));
  assert.ok(prodCsp.includes('https://*.googleapis.com'));
  assert.ok(prodCsp.includes("object-src 'none'"));
  assert.equal(prodCsp.includes("'unsafe-eval'"), false);
});

test('extractSafePublicPreviewImage blocks authenticated draft media and optimizes Cloudinary images', () => {
  assert.equal(
    extractSafePublicPreviewImage({
      deliveryType: 'authenticated',
      resourceType: 'image',
      secureUrl: 'https://res.cloudinary.com/demo/image/authenticated/s--abc--/v1/mexicana/posts/images/draft.jpg',
    }),
    null
  );

  const optimized = extractSafePublicPreviewImage({
    deliveryType: 'upload',
    resourceType: 'image',
    secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/mexicana/posts/images/ok.jpg',
  });
  assert.equal(
    optimized,
    'https://res.cloudinary.com/demo/image/upload/f_jpg,q_auto,c_limit,w_1200/v1/mexicana/posts/images/ok.jpg'
  );
});

test('resolveRouteSeoMeta sets noindex for admin routes and never leaks draft posts', async () => {
  const fetcher: SeoDataFetcher = {
    getSettings: async () => ({ gangName: 'MEXICANA', tagline: 'More Than Friends.' }),
    getPublishedPost: async (id) => {
      if (id === 'draft_1') {
        return {
          status: 'draft',
          caption: 'Secret draft memory',
          media: [
            {
              deliveryType: 'authenticated',
              resourceType: 'image',
              secureUrl: 'https://res.cloudinary.com/demo/image/authenticated/draft.jpg',
            },
          ],
        };
      }
      if (id === 'pub_1') {
        return {
          status: 'published',
          caption: 'Sunset drive to Wayanad <script>alert(1)</script>',
          location: 'Wayanad',
          media: [
            {
              deliveryType: 'upload',
              resourceType: 'image',
              secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/mexicana/posts/images/sunset.jpg',
            },
          ],
        };
      }
      return null;
    },
    getPublishedAlbum: async () => null,
    getActiveMember: async () => null,
  };

  const adminMeta = await resolveRouteSeoMeta('/admin/posts', 'https://mexicana.test', fetcher);
  assert.equal(adminMeta.robots, 'noindex, nofollow, noarchive');

  const draftMeta = await resolveRouteSeoMeta('/feed/draft_1', 'https://mexicana.test', fetcher);
  assert.equal(draftMeta.title.includes('Secret draft'), false);
  assert.equal(draftMeta.ogImage, null);

  const pubMeta = await resolveRouteSeoMeta('/feed/pub_1', 'https://mexicana.test', fetcher);
  assert.equal(pubMeta.ogType, 'article');
  assert.ok(pubMeta.ogImage?.includes('f_jpg,q_auto,c_limit,w_1200'));

  const html = injectSeoMetaIntoHtml(
    '<!doctype html><html><head><title>Old</title></head><body></body></html>',
    pubMeta
  );
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('property="og:image"'));
});

test('robots.txt and sitemap.xml exclude admin and api paths', () => {
  const robots = buildRobotsTxt('https://mexicana.test/');
  assert.ok(robots.includes('Disallow: /admin'));
  assert.ok(robots.includes('Disallow: /api/'));
  assert.ok(robots.includes('Sitemap: https://mexicana.test/sitemap.xml'));

  const sitemap = buildSitemapXml('https://mexicana.test', [
    { path: '/' },
    { path: '/feed/post_1', lastmod: '2026-05-01T00:00:00Z' },
    { path: '/admin/posts' },
    { path: '/api/health' },
  ]);
  assert.ok(sitemap.includes('<loc>https://mexicana.test/</loc>'));
  assert.ok(sitemap.includes('<loc>https://mexicana.test/feed/post_1</loc>'));
  assert.equal(sitemap.includes('/admin'), false);
  assert.equal(sitemap.includes('/api/'), false);
  assert.equal(escapeHtmlAttr('"a&b"'), '&quot;a&amp;b&quot;');
});
