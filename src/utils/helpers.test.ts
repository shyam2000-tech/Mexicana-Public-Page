import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveMediaUrl,
  formatMemoryDate,
  formatDuration,
  getPostMediaSummary,
  getInitials,
} from './media';
import { isRouteActive, isMoreRouteActive } from './navigation';
import type { Post } from '../types';

test('resolveMediaUrl leaves local asset paths untouched and transforms Cloudinary URLs', () => {
  const localPath = '/src/assets/images/mexicana_sunset_walk.jpg';
  assert.equal(resolveMediaUrl(localPath, { width: 800 }), localPath);

  const cloudUrl = 'https://res.cloudinary.com/demo/image/upload/v123/mexicana/posts/images/pic.jpg';
  assert.equal(
    resolveMediaUrl(cloudUrl, { width: 900 }),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_900/v123/mexicana/posts/images/pic.jpg'
  );
});

test('formatMemoryDate formats full and monthYear dates consistently in UTC', () => {
  assert.equal(formatMemoryDate('2025-11-18T00:00:00Z', 'full'), '18 Nov 2025');
  assert.equal(formatMemoryDate('2025-11-18T00:00:00Z', 'monthYear'), 'Nov 2025');
  assert.equal(formatMemoryDate(null), '');
});

test('formatDuration converts seconds to M:SS format', () => {
  assert.equal(formatDuration(45), '0:45');
  assert.equal(formatDuration(125), '2:05');
  assert.equal(formatDuration(null), '');
});

test('getPostMediaSummary identifies multiple media and video presence', () => {
  const samplePost: Post = {
    id: 'p1',
    caption: 'Test',
    media: [
      {
        id: 'm2',
        publicId: 'id2',
        secureUrl: '/img2.jpg',
        resourceType: 'video',
        deliveryType: 'upload',
        format: 'mp4',
        width: 1200,
        height: 900,
        duration: 32,
        thumbnailUrl: '/thumb.jpg',
        altText: 'Clip',
        order: 1,
        uploadedAt: '2025-10-01T00:00:00Z',
      },
      {
        id: 'm1',
        publicId: 'id1',
        secureUrl: '/img1.jpg',
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'jpg',
        width: 1200,
        height: 900,
        duration: null,
        thumbnailUrl: null,
        altText: 'Photo',
        order: 0,
        uploadedAt: '2025-10-01T00:00:00Z',
      },
    ],
    mediaTypes: ['image', 'video'],
    photoCount: 1,
    videoCount: 1,
    taggedMemberIds: [],
    albumId: null,
    location: null,
    memoryDate: '2025-10-01T00:00:00Z',
    memoryYear: 2025,
    isFeatured: false,
    status: 'published',
    publishedAt: '2025-10-02T00:00:00Z',
    createdAt: '2025-10-02T00:00:00Z',
    updatedAt: '2025-10-02T00:00:00Z',
  };

  const summary = getPostMediaSummary(samplePost);
  assert.equal(summary.totalMedia, 2);
  assert.equal(summary.hasMultiple, true);
  assert.equal(summary.hasVideo, true);
  assert.equal(summary.primaryMedia?.id, 'm1');
});

test('getInitials generates clean 2-letter initials', () => {
  assert.equal(getInitials('Aarav Menon'), 'AM');
  assert.equal(getInitials('Kabir'), 'KA');
  assert.equal(getInitials(''), 'MX');
});

test('navigation active route helpers match root, nested paths, and More routes', () => {
  assert.equal(isRouteActive('/', '/'), true);
  assert.equal(isRouteActive('/feed', '/'), false);
  assert.equal(isRouteActive('/members/arjun', '/members'), true);
  assert.equal(isMoreRouteActive('/albums/road-trips'), true);
  assert.equal(isMoreRouteActive('/memories'), true);
  assert.equal(isMoreRouteActive('/about'), true);
  assert.equal(isMoreRouteActive('/gallery'), false);
});
