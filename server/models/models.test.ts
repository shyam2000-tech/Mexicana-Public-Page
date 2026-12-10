import test from 'node:test';
import assert from 'node:assert/strict';
import { Post, Settings } from './index.ts';

const sampleImage = {
  type: 'image' as const,
  url: 'https://res.cloudinary.com/demo/image/upload/v1/mexicana/posts/images/photo1.jpg',
  publicId: 'mexicana/posts/images/photo1',
  assetId: 'asset_1',
  resourceType: 'image' as const,
  deliveryType: 'upload' as const,
  format: 'jpg',
  width: 1200,
  height: 900,
  bytes: 204800,
  duration: null,
  thumbnailUrl: null,
  altText: 'Sunset walk',
  order: 0,
};

const sampleVideo = {
  type: 'video' as const,
  url: 'https://res.cloudinary.com/demo/video/upload/v1/mexicana/posts/videos/clip1.mp4',
  publicId: 'mexicana/posts/videos/clip1',
  assetId: 'asset_2',
  resourceType: 'video' as const,
  deliveryType: 'upload' as const,
  format: 'mp4',
  width: 1920,
  height: 1080,
  bytes: 5242880,
  duration: 18.5,
  thumbnailUrl: 'https://res.cloudinary.com/demo/video/upload/v1/mexicana/posts/videos/clip1.jpg',
  altText: 'Road trip clip',
  order: 1,
};

test('Post schema supports image-only, video-only, and mixed media while blocking empty or Base64 media', async () => {
  const mixedPost = new Post({
    caption: 'Weekend getaway',
    media: [sampleImage, sampleVideo],
    isPublished: true,
    memoryDate: new Date('2026-08-15T12:00:00.000Z'),
  });
  await mixedPost.validate();
  assert.equal(mixedPost.status, 'published');
  assert.equal(mixedPost.memoryYear, 2026);
  assert.ok(mixedPost.publishedAt instanceof Date);

  const emptyPost = new Post({
    caption: 'No media',
    media: [],
  });
  await assert.rejects(() => emptyPost.validate());

  const base64Post = new Post({
    caption: 'Invalid data URI',
    media: [
      {
        ...sampleImage,
        url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
      },
    ],
  });
  await assert.rejects(() => base64Post.validate());

  const mismatchedPost = new Post({
    caption: 'Mismatched media',
    media: [
      {
        ...sampleImage,
        type: 'video',
        resourceType: 'image',
      },
    ],
  });
  await assert.rejects(() => mismatchedPost.validate());
});

test('Settings schema enforces singleton key, branding defaults, and safe social URLs', async () => {
  const settings = new Settings({
    logo: sampleImage,
    heroImages: [sampleImage],
    socialLinks: [{ label: 'Instagram', url: 'https://instagram.com/mexicana' }],
  });
  await settings.validate();
  assert.equal(settings.key, 'website');
  assert.equal(settings.siteName, 'MEXICANA');
  assert.equal(settings.tagline, 'More Than Friends.');

  const keyPath = Settings.schema.path('key') as { options?: { unique?: boolean } };
  assert.equal(keyPath.options?.unique, true);

  const badSocial = new Settings({
    socialLinks: [{ label: 'Bad', url: 'javascript:alert(1)' }],
  });
  await assert.rejects(() => badSocial.validate());
});
