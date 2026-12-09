import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_SETTINGS,
  mapAlbumDoc,
  mapMemberDoc,
  mapPostDoc,
  mapSettingsDoc,
  serializeMediaForFirestore,
  timestampToIso,
} from './firestoreConverters';
import {
  deriveArchiveStats,
  deriveGalleryFromPosts,
  deriveMemberMemoriesFromPosts,
  deriveTimelineFromPosts,
} from './derivations';
import { enrichAlbumsWithPosts } from './albumsService';
import { validateMediaFile } from './mediaService';
import {
  buildResponsiveSrcSet,
  getMediaPreviewUrl,
  resolveMediaUrl,
} from '../utils/media';
import { resolveVideoUrl } from '../utils/interactive';

test('timestampToIso safely converts Firestore-like timestamps, Dates, and ISO strings', () => {
  const fakeTs = { toDate: () => new Date('2026-02-14T10:00:00.000Z') };
  assert.equal(timestampToIso(fakeTs), '2026-02-14T10:00:00.000Z');
  assert.equal(timestampToIso({ seconds: 1739527200, nanoseconds: 0 }), '2025-02-14T10:00:00.000Z');
  assert.equal(timestampToIso('2025-11-02T00:00:00Z'), '2025-11-02T00:00:00.000Z');
  assert.equal(timestampToIso(null), null);
});

test('mapPostDoc filters out authenticated draft media from public output and derives counts', () => {
  const post = mapPostDoc('post-1', {
    caption: 'Coastal highway sunset',
    status: 'published',
    isFeatured: true,
    albumId: 'alb-1',
    location: 'Coastal Highway',
    taggedMemberIds: ['mem-1', 'mem-2'],
    memoryDate: { toDate: () => new Date('2026-01-12T12:00:00Z') },
    publishedAt: { toDate: () => new Date('2026-01-13T12:00:00Z') },
    createdAt: { toDate: () => new Date('2026-01-13T12:00:00Z') },
    updatedAt: { toDate: () => new Date('2026-01-13T12:00:00Z') },
    media: [
      {
        id: 'm1',
        publicId: 'mexicana/posts/images/mx_1',
        secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/mexicana/posts/images/mx_1.jpg',
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'jpg',
        width: 1600,
        height: 1200,
        displayOrder: 0,
      },
      {
        id: 'm2-private',
        publicId: 'mexicana/posts/images/mx_secret',
        secureUrl: 'https://res.cloudinary.com/demo/image/authenticated/v1/mexicana/posts/images/mx_secret.jpg',
        resourceType: 'image',
        deliveryType: 'authenticated',
        format: 'jpg',
        width: 1200,
        height: 900,
        displayOrder: 1,
      },
    ],
  });

  assert.equal(post.media.length, 1);
  assert.equal(post.photoCount, 1);
  assert.equal(post.videoCount, 0);
  assert.equal(post.hasImages, true);
  assert.equal(post.hasVideos, false);
  assert.equal(post.memoryYear, 2026);
});

test('mapMemberDoc, mapAlbumDoc, and mapSettingsDoc handle clean defaults and missing optional fields', () => {
  const member = mapMemberDoc('m-1', {
    slug: 'kiran',
    name: 'Kiran',
    nickname: 'K',
    description: 'Always up for midnight drives.',
    profileImage: null,
    birthday: '05-14',
    showBirthday: true,
    socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/kiran' }],
    displayOrder: 1,
    isActive: true,
  });
  assert.equal(member.fullName, 'Kiran');
  assert.equal(member.isActive, true);
  assert.equal(member.socialLinks?.length, 1);

  const album = mapAlbumDoc('alb-1', {
    slug: 'road-trips',
    title: 'Road Trips',
    category: 'Trips',
    description: 'Highway chapters',
    coverImage: null,
    coverIsShared: false,
    displayOrder: 1,
    isFeatured: true,
    status: 'published',
  });
  assert.equal(album.title, 'Road Trips');
  assert.equal(album.status, 'published');

  const emptySettings = mapSettingsDoc(null);
  assert.equal(emptySettings.brandName, DEFAULT_SITE_SETTINGS.brandName);
  assert.equal(emptySettings.tagline, 'More Than Friends.');
});

test('Cloudinary image and video optimization helpers transform cleanly without duplication', () => {
  const rawImg = 'https://res.cloudinary.com/mexicana/image/upload/v1700/mexicana/posts/images/p1.jpg';
  const optimized = resolveMediaUrl(rawImg, { width: 800 });
  assert.equal(
    optimized,
    'https://res.cloudinary.com/mexicana/image/upload/f_auto,q_auto,c_limit,w_800/v1700/mexicana/posts/images/p1.jpg'
  );
  // Idempotent if called again on already-transformed URL
  assert.equal(resolveMediaUrl(optimized, { width: 400 }),
    'https://res.cloudinary.com/mexicana/image/upload/f_auto,q_auto,c_limit,w_400/v1700/mexicana/posts/images/p1.jpg'
  );

  const srcSet = buildResponsiveSrcSet(rawImg, [400, 800, 1200]);
  assert.ok(srcSet?.includes('w_400') && srcSet?.includes('w_1200'));
  assert.equal(buildResponsiveSrcSet('/src/assets/images/local.jpg'), undefined);

  const rawVid = 'https://res.cloudinary.com/mexicana/video/upload/v1700/mexicana/posts/videos/v1.mp4';
  assert.equal(
    resolveVideoUrl(rawVid, { maxWidth: 720 }),
    'https://res.cloudinary.com/mexicana/video/upload/f_auto,q_auto,c_limit,w_720/v1700/mexicana/posts/videos/v1.mp4'
  );

  const derivedPoster = getMediaPreviewUrl(
    {
      id: 'v1',
      publicId: 'mexicana/posts/videos/v1',
      secureUrl: rawVid,
      resourceType: 'video',
      deliveryType: 'upload',
      format: 'mp4',
      width: 1280,
      height: 720,
      duration: 12,
      thumbnailUrl: null,
      altText: 'Match clip',
      order: 0,
    },
    640
  );
  assert.equal(
    derivedPoster,
    'https://res.cloudinary.com/mexicana/video/upload/so_auto,f_jpg,q_auto,c_limit,w_640/v1700/mexicana/posts/videos/v1.jpg'
  );
});

test('validateMediaFile validates client file sizes and formats cleanly', () => {
  assert.equal(
    validateMediaFile({ name: 'photo.jpg', type: 'image/jpeg', size: 1024 * 1024 }).valid,
    true
  );
  assert.equal(
    validateMediaFile({ name: 'clip.mp4', type: 'video/mp4', size: 20 * 1024 * 1024 }).valid,
    true
  );
  assert.equal(
    validateMediaFile({ name: 'huge.png', type: 'image/png', size: 15 * 1024 * 1024 }).valid,
    false
  );
  assert.equal(
    validateMediaFile({ name: 'script.exe', type: 'application/octet-stream', size: 500 }).valid,
    false
  );
});

test('Pure derivations compute gallery, timeline, album counts, member memories, and stats accurately', () => {
  const album = mapAlbumDoc('alb-1', {
    slug: 'turf',
    title: 'Turf Nights',
    category: 'Football',
    status: 'published',
    displayOrder: 1,
  });
  const post = mapPostDoc('post-1', {
    caption: 'Late goal under floodlights',
    status: 'published',
    albumId: 'alb-1',
    taggedMemberIds: ['mem-1'],
    memoryDate: '2026-02-01T18:00:00Z',
    publishedAt: '2026-02-02T10:00:00Z',
    media: [
      {
        id: 'img-1',
        publicId: 'mexicana/posts/images/a',
        secureUrl: 'https://res.cloudinary.com/demo/image/upload/v1/mexicana/posts/images/a.jpg',
        resourceType: 'image',
        format: 'jpg',
        width: 1200,
        height: 900,
        displayOrder: 0,
      },
      {
        id: 'vid-1',
        publicId: 'mexicana/posts/videos/b',
        secureUrl: 'https://res.cloudinary.com/demo/video/upload/v1/mexicana/posts/videos/b.mp4',
        resourceType: 'video',
        format: 'mp4',
        width: 1280,
        height: 720,
        duration: 15,
        displayOrder: 1,
      },
    ],
  });

  const [enrichedAlbum] = enrichAlbumsWithPosts([album], [post]);
  assert.equal(enrichedAlbum.photoCount, 1);
  assert.equal(enrichedAlbum.videoCount, 1);
  assert.equal(enrichedAlbum.mediaCount, 2);

  const galleryAll = deriveGalleryFromPosts([post], [enrichedAlbum]);
  assert.equal(galleryAll.length, 2);
  assert.equal(deriveGalleryFromPosts([post], [enrichedAlbum], { mediaType: 'video' }).length, 1);

  const timeline = deriveTimelineFromPosts([post]);
  assert.deepEqual(timeline.availableYears, [2026]);
  assert.equal(timeline.totalMemories, 1);

  const memberMem = deriveMemberMemoriesFromPosts([post], [enrichedAlbum]);
  assert.equal(memberMem.photos.length, 1);
  assert.equal(memberMem.videos.length, 1);
  assert.equal(memberMem.albums.length, 1);

  const stats = deriveArchiveStats({ memberCount: 12, posts: [post], albumCount: 1 });
  assert.deepEqual(stats, { members: 12, memories: 1, albums: 1, photos: 1, videos: 1 });
});

test('serializeMediaForFirestore outputs only the 15 keys allowed by firestore.rules isValidMediaObject', () => {
  const allowedKeys = new Set([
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

  const serialized = serializeMediaForFirestore(
    {
      id: 'asset-1',
      publicId: 'mexicana/posts/images/mx_123',
      assetId: 'asset-1',
      secureUrl: 'https://res.cloudinary.com/dqpews9xk/image/upload/v1/mexicana/posts/images/mx_123.jpg',
      resourceType: 'image',
      deliveryType: 'upload',
      format: 'jpg',
      width: 1600.4,
      height: 1200.6,
      duration: null,
      bytes: 245000.2,
      thumbnailUrl: null,
      altText: 'Road trip photo',
      order: 3,
      displayOrder: 3,
      uploadedAt: '2026-12-09T00:00:00.000Z',
    },
    1
  );

  assert.ok(serialized);
  assert.equal('order' in serialized, false);
  assert.equal('uploadedAt' in serialized, false);
  assert.equal(serialized.displayOrder, 1);
  assert.equal(serialized.width, 1600);
  assert.equal(serialized.height, 1201);
  assert.equal(serialized.bytes, 245000);
  for (const key of Object.keys(serialized)) {
    assert.equal(allowedKeys.has(key), true, `Unexpected Firestore media key: ${key}`);
  }
});

test('buildWebsiteSettingsWritePayload with uploaded logo and hero photo satisfies every firestore.rules isValidWebsiteSettings predicate', async () => {
  const {
    buildWebsiteSettingsWritePayload,
    validateWebsiteSettingsPayloadForRules,
  } = await import('./settingsService');

  const logoMedia = {
    id: '8b5c2a1f9e3d4c7b6a0f1e2d3c4b5a69',
    publicId: 'mexicana/branding/mx_1765280000000_abcdef1234567890',
    assetId: '8b5c2a1f9e3d4c7b6a0f1e2d3c4b5a69',
    secureUrl:
      'HTTPS://res.cloudinary.com/dqpews9xk/image/upload/v1765280000/mexicana/branding/mx_1765280000000_abcdef1234567890.png',
    resourceType: 'image' as const,
    deliveryType: 'upload' as const,
    format: 'PNG',
    width: 1024,
    height: 1024,
    duration: null,
    bytes: 482910,
    thumbnailUrl: '   ',
    altText: '',
    order: 0,
    displayOrder: 0,
    uploadedAt: '2026-12-09T10:00:00.000Z',
  };

  const heroMedia = {
    id: '9a4d1e2f8c7b6a504132231405968778',
    publicId: 'mexicana/branding/mx_1765280001000_1234567890abcdef',
    assetId: '9a4d1e2f8c7b6a504132231405968778',
    secureUrl:
      'https://res.cloudinary.com/dqpews9xk/image/upload/v1765280001/mexicana/branding/mx_1765280001000_1234567890abcdef.jpg',
    resourceType: 'image' as const,
    deliveryType: 'upload' as const,
    format: 'jpg',
    width: 1920,
    height: 1080,
    duration: null,
    bytes: 1245800,
    thumbnailUrl: null,
    altText: 'MEXICANA Hero',
    order: 0,
    displayOrder: 0,
  };

  const payload = buildWebsiteSettingsWritePayload(
    {
      brandName: DEFAULT_SITE_SETTINGS.brandName,
      tagline: DEFAULT_SITE_SETTINGS.tagline,
      logo: logoMedia,
      heroTitle: DEFAULT_SITE_SETTINGS.heroTitle,
      heroSupportingText: DEFAULT_SITE_SETTINGS.heroSupportingText,
      heroPhoto: heroMedia,
      statementQuote: DEFAULT_SITE_SETTINGS.statementQuote,
      statementPhoto: null,
      gangSubtitle: DEFAULT_SITE_SETTINGS.gangSubtitle,
      footerNote: DEFAULT_SITE_SETTINGS.footerNote,
      aboutContent: {
        ...DEFAULT_SITE_SETTINGS.aboutContent,
        groupPhoto: null,
      },
      socialLinks: [
        { label: 'Instagram', url: 'HTTPS://instagram.com/mexicana' },
      ],
    },
    { _methodName: 'serverTimestamp' }
  );

  // Verify protocol normalization, whitespace cleanup, and exact key count
  assert.equal(Object.keys(payload).length, 13);
  assert.equal(Object.keys(payload.aboutContent).length, 5);
  assert.equal(payload.logo?.secureUrl.startsWith('https://'), true);
  assert.equal(payload.logo?.thumbnailUrl, null);
  assert.equal(payload.logo?.format, 'png');
  assert.equal(payload.socialLinks[0]?.url, 'https://instagram.com/mexicana');

  const issues = validateWebsiteSettingsPayloadForRules(payload);
  assert.deepEqual(issues, []);
});

test('validateWebsiteSettingsPayloadForRules catches invalid media URLs, extra keys, and non-integer dimensions', async () => {
  const {
    buildWebsiteSettingsWritePayload,
    validateWebsiteSettingsPayloadForRules,
  } = await import('./settingsService');

  const base = buildWebsiteSettingsWritePayload(
    {
      brandName: 'MEXICANA',
      tagline: 'More Than Friends.',
      logo: null,
      heroTitle: 'MEXICANA',
      heroSupportingText: 'Archive',
      heroPhoto: null,
      statementQuote: 'More than friends.',
      statementPhoto: null,
      gangSubtitle: 'Crew',
      footerNote: 'Official archive.',
      aboutContent: DEFAULT_SITE_SETTINGS.aboutContent,
      socialLinks: [],
    },
    { _methodName: 'serverTimestamp' }
  );

  const badPayload = {
    ...base,
    logo: {
      id: 'm1',
      publicId: 'mexicana/branding/mx_1',
      assetId: null,
      secureUrl: 'http://insecure.example.com/a.jpg',
      resourceType: 'image' as const,
      deliveryType: 'upload' as const,
      format: 'jpg',
      width: 1200.5,
      height: 800,
      duration: null,
      bytes: 1000,
      thumbnailUrl: null,
      displayOrder: 0,
      altText: '',
      focalPoint: null,
    },
  };

  const issues = validateWebsiteSettingsPayloadForRules(badPayload);
  assert.equal(
    issues.some((m) => m.includes('logo.secureUrl')),
    true
  );
  assert.equal(
    issues.some((m) => m.includes('logo.width')),
    true
  );
});
