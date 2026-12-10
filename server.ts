import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import {
  createRateLimiter,
  getMediaLimitsFromEnv,
  isMexicanaPublicId,
  validateSignUploadRequest,
} from './server/mediaSecurity.ts';
import {
  buildCspHeader,
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoMetaIntoHtml,
  isAllowedApiOrigin,
  resolveRouteSeoMeta,
  type SeoDataFetcher,
  type SitemapEntry,
} from './server/seoMeta.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || undefined;
  const configured = Boolean(cloudName && apiKey && apiSecret);
  if (configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }
  return { cloudName, apiKey, apiSecret, uploadPreset, configured };
}

interface AuthenticatedAdminRequest extends Request {
  adminUid?: string;
  adminEmail?: string | null;
  adminIdToken?: string;
}

const mediaRateLimiter = createRateLimiter({
  maxRequests: 30,
  windowMs: 60_000,
});

const adminVerifyRateLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
});

function getClientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
}

function makeRateLimitMiddleware(
  limiter: (key: string, now?: number) => { allowed: boolean; retryAfterSec: number }
) {
  return function rateLimit(req: Request, res: Response, next: NextFunction): void {
    const result = limiter(getClientIp(req));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        code: 'rate_limited',
        error: 'Too many attempts. Please try again later.',
      });
      return;
    }
    next();
  };
}

const rateLimitMiddleware = makeRateLimitMiddleware(mediaRateLimiter);
const verifyRateLimitMiddleware = makeRateLimitMiddleware(adminVerifyRateLimiter);

/**
 * Fails closed until replacement administrator authentication is implemented with MongoDB.
 */
async function requireAdminAuth(
  _req: AuthenticatedAdminRequest,
  res: Response,
  _next: NextFunction
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.status(503).json({
    code: 'auth_not_configured',
    error: 'Administrator authentication is temporarily unavailable during the MongoDB migration.',
  });
}

async function createApp() {
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers applied across all responses (preserves AI Studio iframe support)
  const cspHeader = buildCspHeader(isProduction);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Content-Security-Policy', cspHeader);

    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (
      req.path === '/admin' ||
      req.path.startsWith('/admin/') ||
      req.path.startsWith('/api/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }

    next();
  });

  // Restrict cross-origin requests to /api/* (never emit wildcard CORS)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (!isAllowedApiOrigin(origin, host, process.env.APP_URL)) {
      res.status(403).json({
        code: 'origin_not_allowed',
        error: 'Cross-origin API requests are not permitted.',
      });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Restrict JSON payload size to protect against large body abuse
  app.use(express.json({ limit: '64kb' }));

  // Minimal safe health check (never exposes secrets, keys, or UIDs)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cloud = getCloudinaryConfig();
    res.json({
      ok: true,
      services: {
        databaseConfigured: false,
        cloudinaryConfigured: cloud.configured,
        adminConfigured: false,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Single Administrator Session Verification Endpoint
  // ---------------------------------------------------------------------------
  app.get(
    '/api/admin/verify',
    verifyRateLimitMiddleware,
    requireAdminAuth,
    (req: AuthenticatedAdminRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        authorized: true,
        uid: req.adminUid,
        email: req.adminEmail ?? null,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Privileged Cloudinary Media Endpoints (Strictly Admin-Authenticated)
  // ---------------------------------------------------------------------------

  app.post(
    '/api/media/sign-upload',
    rateLimitMiddleware,
    requireAdminAuth,
    (req: AuthenticatedAdminRequest, res: Response) => {
      const cloud = getCloudinaryConfig();
      if (!cloud.configured) {
        res.status(503).json({
          error: 'Cloudinary storage is not configured on the server.',
        });
        return;
      }

      const limits = getMediaLimitsFromEnv();
      const validation = validateSignUploadRequest(
        (req.body ?? {}) as Record<string, unknown>,
        limits
      );
      if (
        !validation.ok ||
        !validation.folder ||
        !validation.resourceType ||
        !validation.deliveryType ||
        !validation.allowedFormats ||
        !validation.publicId
      ) {
        res.status(400).json({ error: validation.error || 'Invalid upload parameters.' });
        return;
      }

      const timestamp = Math.floor(Date.now() / 1000);
      const paramsToSign: Record<string, string | number> = {
        allowed_formats: validation.allowedFormats,
        public_id: validation.publicId,
        timestamp,
        type: validation.deliveryType,
      };
      if (cloud.uploadPreset) {
        paramsToSign.upload_preset = cloud.uploadPreset;
      }

      const signature = cloudinary.utils.api_sign_request(
        paramsToSign,
        cloud.apiSecret
      );

      res.json({
        cloudName: cloud.cloudName,
        apiKey: cloud.apiKey,
        timestamp,
        signature,
        folder: validation.folder,
        publicId: validation.publicId,
        resourceType: validation.resourceType,
        deliveryType: validation.deliveryType,
        allowedFormats: validation.allowedFormats,
        uploadPreset: cloud.uploadPreset,
        uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(
          cloud.cloudName
        )}/${validation.resourceType}/upload`,
      });
    }
  );

  app.post(
    '/api/media/verify-upload',
    rateLimitMiddleware,
    requireAdminAuth,
    async (req: AuthenticatedAdminRequest, res: Response) => {
      const cloud = getCloudinaryConfig();
      if (!cloud.configured) {
        res.status(503).json({
          error: 'Cloudinary storage is not configured on the server.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const publicId = body.publicId;
      const resourceType = body.resourceType;
      const deliveryType = body.deliveryType ?? 'upload';
      const altText =
        typeof body.altText === 'string' ? body.altText.trim().slice(0, 300) : '';
      const displayOrder =
        typeof body.displayOrder === 'number' && Number.isFinite(body.displayOrder)
          ? Math.max(0, Math.min(100, Math.round(body.displayOrder)))
          : 0;

      if (!isMexicanaPublicId(publicId)) {
        res.status(400).json({ error: 'Invalid MEXICANA asset identifier.' });
        return;
      }
      if (resourceType !== 'image' && resourceType !== 'video') {
        res.status(400).json({ error: 'Invalid media resource type.' });
        return;
      }
      if (deliveryType !== 'upload' && deliveryType !== 'authenticated') {
        res.status(400).json({ error: 'Invalid delivery type.' });
        return;
      }

      try {
        const resource = (await cloudinary.api.resource(publicId, {
          resource_type: resourceType,
          type: deliveryType,
        })) as Record<string, unknown>;

        const limits = getMediaLimitsFromEnv();
        const bytes = typeof resource.bytes === 'number' ? resource.bytes : 0;
        const maxBytes =
          resourceType === 'video' ? limits.maxVideoBytes : limits.maxImageBytes;

        if (bytes > maxBytes) {
          // Immediately destroy oversized asset to prevent quota abuse
          await cloudinary.uploader
            .destroy(publicId, {
              resource_type: resourceType,
              type: deliveryType,
              invalidate: true,
            })
            .catch(() => {});
          res.status(400).json({
            error: 'Uploaded file exceeded configured size limits and was removed.',
          });
          return;
        }

        const secureUrl =
          typeof resource.secure_url === 'string' ? resource.secure_url : '';
        const format =
          typeof resource.format === 'string' ? resource.format : resourceType === 'video' ? 'mp4' : 'jpg';
        const thumbnailUrl =
          resourceType === 'video' && deliveryType === 'upload'
            ? cloudinary.url(publicId, {
                resource_type: 'video',
                type: 'upload',
                format: 'jpg',
                secure: true,
                transformation: [
                  { start_offset: 'auto', fetch_format: 'auto', quality: 'auto', width: 960, crop: 'limit' },
                ],
              })
            : null;

        res.json({
          media: {
            id: typeof resource.asset_id === 'string' ? resource.asset_id : publicId,
            publicId,
            assetId: typeof resource.asset_id === 'string' ? resource.asset_id : null,
            secureUrl,
            resourceType,
            deliveryType,
            format,
            width: typeof resource.width === 'number' ? resource.width : 1200,
            height: typeof resource.height === 'number' ? resource.height : 900,
            duration: typeof resource.duration === 'number' ? resource.duration : null,
            bytes,
            thumbnailUrl,
            displayOrder,
            order: displayOrder,
            altText,
          },
        });
      } catch {
        res.status(404).json({ error: 'Uploaded asset could not be verified.' });
      }
    }
  );

  app.post(
    '/api/media/delete',
    rateLimitMiddleware,
    requireAdminAuth,
    async (req: AuthenticatedAdminRequest, res: Response) => {
      const cloud = getCloudinaryConfig();
      if (!cloud.configured) {
        res.status(503).json({
          error: 'Cloudinary storage is not configured on the server.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const publicId = body.publicId;
      const resourceType = body.resourceType;
      const deliveryType = body.deliveryType ?? 'upload';

      if (!isMexicanaPublicId(publicId)) {
        res.status(400).json({
          error: 'Only verified MEXICANA assets under mexicana/ can be deleted.',
        });
        return;
      }
      if (resourceType !== 'image' && resourceType !== 'video') {
        res.status(400).json({ error: 'Invalid media resource type.' });
        return;
      }
      if (deliveryType !== 'upload' && deliveryType !== 'authenticated') {
        res.status(400).json({ error: 'Invalid delivery type.' });
        return;
      }

      // Reference safety check will be backed by MongoDB in the next phase; fail closed for now.
      res.status(503).json({
        error: 'Database reference verification is unavailable until MongoDB is configured; deletion aborted.',
      });
    }
  );

  app.post(
    '/api/media/publish-asset',
    rateLimitMiddleware,
    requireAdminAuth,
    async (req: AuthenticatedAdminRequest, res: Response) => {
      const cloud = getCloudinaryConfig();
      if (!cloud.configured) {
        res.status(503).json({
          error: 'Cloudinary storage is not configured on the server.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const publicId = body.publicId;
      const resourceType = body.resourceType;

      if (!isMexicanaPublicId(publicId)) {
        res.status(400).json({ error: 'Invalid MEXICANA asset identifier.' });
        return;
      }
      if (resourceType !== 'image' && resourceType !== 'video') {
        res.status(400).json({ error: 'Invalid media resource type.' });
        return;
      }

      try {
        // Transitions a confidential authenticated draft asset to public delivery on publish
        const renamed = (await cloudinary.uploader.rename(publicId, publicId, {
          resource_type: resourceType,
          type: 'authenticated',
          to_type: 'upload',
          invalidate: true,
          overwrite: false,
        })) as Record<string, unknown>;

        res.json({
          published: true,
          secureUrl: typeof renamed.secure_url === 'string' ? renamed.secure_url : null,
          deliveryType: 'upload',
        });
      } catch {
        res.status(502).json({
          error: 'Could not transition draft media asset to public delivery.',
        });
      }
    }
  );

  app.post(
    '/api/media/sign-preview',
    rateLimitMiddleware,
    requireAdminAuth,
    (req: AuthenticatedAdminRequest, res: Response) => {
      const cloud = getCloudinaryConfig();
      if (!cloud.configured) {
        res.status(503).json({
          error: 'Cloudinary storage is not configured on the server.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const publicId = body.publicId;
      const resourceType = body.resourceType;
      const format =
        typeof body.format === 'string' && /^[a-z0-9]{2,10}$/i.test(body.format.trim())
          ? body.format.trim().toLowerCase()
          : resourceType === 'video'
          ? 'mp4'
          : 'jpg';

      if (!isMexicanaPublicId(publicId)) {
        res.status(400).json({ error: 'Invalid MEXICANA asset identifier.' });
        return;
      }
      if (resourceType !== 'image' && resourceType !== 'video') {
        res.status(400).json({ error: 'Invalid media resource type.' });
        return;
      }

      const signedUrl = cloudinary.url(publicId, {
        resource_type: resourceType,
        type: 'authenticated',
        format,
        secure: true,
        sign_url: true,
        transformation:
          resourceType === 'image'
            ? [{ fetch_format: 'auto', quality: 'auto', width: 960, crop: 'limit' }]
            : [{ quality: 'auto', width: 960, crop: 'limit' }],
      });

      const thumbnailUrl =
        resourceType === 'video'
          ? cloudinary.url(publicId, {
              resource_type: 'video',
              type: 'authenticated',
              format: 'jpg',
              secure: true,
              sign_url: true,
              transformation: [
                { start_offset: 'auto', quality: 'auto', width: 640, crop: 'limit' },
              ],
            })
          : null;

      res.json({ signedUrl, thumbnailUrl });
    }
  );

  // Reject unknown API routes with JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // ---------------------------------------------------------------------------
  // Public SEO Metadata Helpers (prepared for MongoDB integration)
  // ---------------------------------------------------------------------------
  const seoFetcher: SeoDataFetcher = {
    getSettings: async () => null,
    getPublishedPost: async () => null,
    getPublishedAlbum: async () => null,
    getActiveMember: async () => null,
  };

  function getRequestOrigin(req: Request): string {
    if (process.env.APP_URL?.trim()) {
      return process.env.APP_URL.trim().replace(/\/+$/, '');
    }
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
      req.protocol ||
      'https';
    const host =
      (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
      req.headers.host ||
      `localhost:${PORT}`;
    return `${proto}://${host}`;
  }

  // Search engine robots.txt & dynamic sitemap.xml
  app.get('/robots.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(getRequestOrigin(req)));
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const origin = getRequestOrigin(req);
    const entries: SitemapEntry[] = [
      { path: '/', changefreq: 'weekly', priority: '1.0' },
      { path: '/feed', changefreq: 'daily', priority: '0.9' },
      { path: '/gallery', changefreq: 'weekly', priority: '0.8' },
      { path: '/members', changefreq: 'monthly', priority: '0.8' },
      { path: '/albums', changefreq: 'weekly', priority: '0.8' },
      { path: '/memories', changefreq: 'weekly', priority: '0.7' },
      { path: '/about', changefreq: 'monthly', priority: '0.7' },
    ];

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buildSitemapXml(origin, entries));
  });

  // ---------------------------------------------------------------------------
  // Frontend Mounting: Vite middleware in development, static dist/ in production
  // Server-injects dynamic SEO & OpenGraph metadata for social crawlers
  // ---------------------------------------------------------------------------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        const seoMeta = await resolveRouteSeoMeta(
          req.path,
          getRequestOrigin(req),
          seoFetcher
        );
        template = injectSeoMetaIntoHtml(template, seoMeta);
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const prodTemplate = fs.existsSync(path.join(distDir, 'index.html'))
      ? fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
      : '';

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1y',
        immutable: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html') || filePath.endsWith('.svg')) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    app.get('*', async (req: Request, res: Response) => {
      const seoMeta = await resolveRouteSeoMeta(
        req.path,
        getRequestOrigin(req),
        seoFetcher
      );
      const html = prodTemplate
        ? injectSeoMetaIntoHtml(prodTemplate, seoMeta)
        : '';
      if (req.path === '/admin' || req.path.startsWith('/admin/')) {
        res.setHeader('Cache-Control', 'no-store');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=60');
      }
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    });
  }

  return app;
}

const PORT = Number(process.env.PORT) || 3000;

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[MEXICANA] Server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[MEXICANA] Failed to start server:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
