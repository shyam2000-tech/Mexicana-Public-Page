import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFacebookShareUrl,
  buildPostShareUrl,
  buildSharePayload,
  buildWhatsAppShareUrl,
  isAbortError,
} from './share';
import {
  clampPan,
  clampZoom,
  getPreloadIndices,
  getStepIndex,
  mergeUniqueById,
  mergeUniqueByKey,
  resolveVideoUrl,
} from './interactive';

test('buildPostShareUrl uses supplied origin and encodes post ID cleanly', () => {
  assert.equal(
    buildPostShareUrl('post-highland-dawn', 'https://mexicana.example.com/'),
    'https://mexicana.example.com/feed/post-highland-dawn'
  );
  assert.equal(
    buildPostShareUrl('post-highland-dawn', ''),
    '/feed/post-highland-dawn'
  );
});

test('share payloads and WhatsApp/Facebook URLs include brand and exact post URL', () => {
  const payload = buildSharePayload({
    postId: 'post-midnight-turf',
    caption: 'Last-minute winner under the floodlights.',
    brandName: 'MEXICANA',
    origin: 'https://mexicana.club',
  });
  assert.equal(payload.title, 'MEXICANA — Memory');
  assert.equal(payload.url, 'https://mexicana.club/feed/post-midnight-turf');
  assert.ok(payload.text.includes('MEXICANA'));

  const waUrl = buildWhatsAppShareUrl(payload);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(
    decodeURIComponent(waUrl).includes('https://mexicana.club/feed/post-midnight-turf')
  );

  const fbUrl = buildFacebookShareUrl(payload);
  assert.equal(
    fbUrl,
    'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fmexicana.club%2Ffeed%2Fpost-midnight-turf'
  );
});

test('isAbortError detects user-cancelled Web Share AbortError only', () => {
  const abort = new Error('User cancelled');
  abort.name = 'AbortError';
  assert.equal(isAbortError(abort), true);
  assert.equal(isAbortError(new Error('Network error')), false);
  assert.equal(isAbortError(null), false);
});

test('clampZoom and clampPan keep viewer zoom/pan within bounds', () => {
  assert.equal(clampZoom(0.4), 1);
  assert.equal(clampZoom(2.2), 2.2);
  assert.equal(clampZoom(6), 3);

  assert.deepEqual(clampPan({ x: 90, y: -90 }, 1, { width: 800, height: 600 }), {
    x: 0,
    y: 0,
  });
  assert.deepEqual(clampPan({ x: 500, y: -500 }, 2, { width: 800, height: 600 }), {
    x: 400,
    y: -300,
  });
});

test('getStepIndex and getPreloadIndices stay strictly within collection bounds', () => {
  assert.equal(getStepIndex(0, 4, -1), 0);
  assert.equal(getStepIndex(0, 4, 1), 1);
  assert.equal(getStepIndex(3, 4, 1), 3);

  assert.deepEqual(getPreloadIndices(0, 5), [0, 1]);
  assert.deepEqual(getPreloadIndices(2, 5), [1, 2, 3]);
  assert.deepEqual(getPreloadIndices(4, 5), [3, 4]);
});

test('mergeUniqueById and mergeUniqueByKey prevent duplicate paginated entries', () => {
  const mergedPosts = mergeUniqueById(
    [{ id: 'p1' }, { id: 'p2' }],
    [{ id: 'p2' }, { id: 'p3' }]
  );
  assert.deepEqual(mergedPosts, [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]);

  const mergedGallery = mergeUniqueByKey(
    [{ key: 'p1-m1' }],
    [{ key: 'p1-m1' }, { key: 'p1-m2' }]
  );
  assert.deepEqual(mergedGallery, [{ key: 'p1-m1' }, { key: 'p1-m2' }]);
});

test('resolveVideoUrl preserves local paths and optimizes Cloudinary video URLs', () => {
  assert.equal(
    resolveVideoUrl('/videos/mexicana_football_night.mp4'),
    '/videos/mexicana_football_night.mp4'
  );
  assert.equal(
    resolveVideoUrl(
      'https://res.cloudinary.com/demo/video/upload/v1/mexicana/clip.mp4'
    ),
    'https://res.cloudinary.com/demo/video/upload/f_auto,q_auto/v1/mexicana/clip.mp4'
  );
});
