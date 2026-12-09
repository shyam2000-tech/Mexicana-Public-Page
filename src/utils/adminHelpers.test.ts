import test from 'node:test';
import assert from 'node:assert/strict';
import type { Post } from '../types';
import {
  dateInputToIso,
  filterAndSortAdminPosts,
  formatBytes,
  generateDocId,
  generateSlug,
  isoToDateInput,
  isValidHttpUrl,
  reorderList,
  runWithConcurrency,
  sanitizeSocialLinksInput,
  validateAlbumFormInput,
  validateMemberFormInput,
  validatePostBeforeSubmit,
} from './adminHelpers';

test('generateSlug and generateDocId produce Firestore-rules-compliant identifiers', () => {
  assert.equal(generateSlug('Goa Road Trip 2026!'), 'goa-road-trip-2026');
  assert.equal(generateSlug('  Café & Night Drives  '), 'cafe-night-drives');
  assert.match(generateSlug('!!!', 'member'), /^member-[a-z0-9]+$/);
  assert.match(generateDocId('post'), /^post_[a-z0-9_-]+$/);
});

test('formatBytes and reorderList behave deterministically', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.00 MB');

  assert.deepEqual(reorderList(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(reorderList(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(reorderList(['a', 'b'], -1, 1), ['a', 'b']);
});

test('date input helpers round-trip cleanly without timezone shift', () => {
  const iso = dateInputToIso('2026-08-15');
  assert.equal(iso, '2026-08-15T12:00:00.000Z');
  assert.equal(isoToDateInput(iso), '2026-08-15');
  assert.equal(dateInputToIso('not-a-date'), null);
});

test('URL and social links sanitization rejects non-HTTP schemes', () => {
  assert.equal(isValidHttpUrl('https://instagram.com/mexicana'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('data:text/html,hi'), false);

  const ok = sanitizeSocialLinksInput(
    [
      { label: 'Instagram', url: 'https://instagram.com/mexicana' },
      { label: '', url: '' },
    ],
    6
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.links.length, 1);

  const bad = sanitizeSocialLinksInput(
    [{ label: 'Bad', url: 'ftp://example.com' }],
    6
  );
  assert.equal(bad.valid, false);
});

test('form validators enforce post, member, and album integrity', () => {
  assert.equal(
    validatePostBeforeSubmit({
      mediaCount: 0,
      memoryDate: '2026-03-01',
      caption: '',
      location: '',
      targetStatus: 'published',
    }).valid,
    false
  );
  assert.equal(
    validatePostBeforeSubmit({
      mediaCount: 2,
      memoryDate: '2026-03-01',
      caption: '',
      location: '',
      targetStatus: 'published',
    }).valid,
    true
  );

  assert.equal(
    validateMemberFormInput({
      name: 'Arjun',
      nickname: 'AJ',
      description: 'Road trips',
      birthday: '14-03',
      socialLinks: [],
    }).valid,
    false
  );
  assert.equal(
    validateMemberFormInput({
      name: 'Arjun',
      nickname: 'AJ',
      description: 'Road trips',
      birthday: '03-14',
      socialLinks: [],
    }).valid,
    true
  );

  assert.equal(
    validateAlbumFormInput({
      title: 'Weekend Trip',
      description: '',
      startDate: '2026-05-10',
      endDate: '2026-05-01',
      category: 'Trips',
      status: 'published',
      coverMedia: null,
    }).valid,
    false
  );
});

test('filterAndSortAdminPosts filters by caption, status, media type, and album', () => {
  const samplePosts: Post[] = [
    {
      id: 'p1',
      caption: 'Midnight beach bonfire',
      media: [],
      hasImages: true,
      hasVideos: false,
      mediaTypes: ['image'],
      photoCount: 2,
      videoCount: 0,
      taggedMemberIds: [],
      albumId: 'alb-1',
      location: 'Kochi',
      memoryDate: '2026-01-10T12:00:00Z',
      memoryYear: 2026,
      isFeatured: false,
      status: 'published',
      publishedAt: '2026-01-11T12:00:00Z',
      createdAt: '2026-01-10T12:00:00Z',
      updatedAt: '2026-01-12T12:00:00Z',
    },
    {
      id: 'p2',
      caption: 'Turf match highlights',
      media: [],
      hasImages: false,
      hasVideos: true,
      mediaTypes: ['video'],
      photoCount: 0,
      videoCount: 1,
      taggedMemberIds: [],
      albumId: null,
      location: 'Arena',
      memoryDate: '2026-02-10T12:00:00Z',
      memoryYear: 2026,
      isFeatured: false,
      status: 'draft',
      publishedAt: null,
      createdAt: '2026-02-10T12:00:00Z',
      updatedAt: '2026-02-12T12:00:00Z',
    },
  ];

  assert.equal(
    filterAndSortAdminPosts(samplePosts, {
      search: 'bonfire',
      status: 'published',
      mediaType: 'image',
      albumId: 'alb-1',
      sortBy: 'updatedAt',
      sortDir: 'desc',
    }).length,
    1
  );

  assert.equal(
    filterAndSortAdminPosts(samplePosts, {
      search: '',
      status: 'draft',
      mediaType: 'video',
      albumId: 'unassigned',
      sortBy: 'memoryDate',
      sortDir: 'desc',
    })[0]?.id,
    'p2'
  );
});

test('runWithConcurrency enforces maximum concurrent workers while preserving order', async () => {
  let active = 0;
  let maxActive = 0;

  const output = await runWithConcurrency([1, 2, 3, 4, 5], 2, async (item) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 15));
    active -= 1;
    return item * 10;
  });

  assert.equal(maxActive <= 2, true);
  assert.deepEqual(output, [10, 20, 30, 40, 50]);
});
