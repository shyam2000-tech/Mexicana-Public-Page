import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAlbumByIdOrSlug,
  getArchiveStats,
  getGalleryItems,
  getMemberByIdOrSlug,
  getMemberMemories,
  getMemoriesTimeline,
  getPostById,
  getPublishedAlbums,
  getPublishedMembers,
  getPublishedPosts,
  getRelatedPosts,
} from './contentService';
import { formatBirthday, formatDateRange } from '../utils/media';

test('getPublishedPosts excludes draft posts and sorts newest published first', () => {
  const { items, total } = getPublishedPosts();
  assert.equal(total, 14);
  assert.equal(items.every((p) => p.status === 'published'), true);
  assert.equal(getPostById('post-draft-unreleased'), null);

  for (let i = 1; i < items.length; i += 1) {
    const prev = new Date(items[i - 1].publishedAt!).getTime();
    const curr = new Date(items[i].publishedAt!).getTime();
    assert.ok(prev >= curr, 'Posts should be ordered newest published first');
  }
});

test('getPublishedPosts supports mediaType filtering and incremental pagination', () => {
  const videos = getPublishedPosts({ mediaType: 'video' });
  assert.equal(videos.total, 3);
  assert.equal(
    videos.items.every((p) => p.media.some((m) => m.resourceType === 'video')),
    true
  );

  const page1 = getPublishedPosts({ offset: 0, limit: 6 });
  assert.equal(page1.items.length, 6);
  assert.equal(page1.hasMore, true);

  const page3 = getPublishedPosts({ offset: 12, limit: 6 });
  assert.equal(page3.items.length, 2);
  assert.equal(page3.hasMore, false);
});

test('getGalleryItems derives media strictly from published posts with post references', () => {
  const all = getGalleryItems();
  assert.ok(all.total >= 20);
  assert.equal(all.items.every((entry) => Boolean(entry.postId)), true);
  assert.equal(
    all.items.some((entry) => entry.postId === 'post-draft-unreleased'),
    false
  );

  const roadTrips = getGalleryItems({ albumId: 'alb-road-trips' });
  assert.ok(roadTrips.total > 0);
  assert.equal(
    roadTrips.items.every((entry) => entry.albumId === 'alb-road-trips'),
    true
  );
});

test('getPublishedAlbums computes dynamic media counts matching gallery totals', () => {
  const albums = getPublishedAlbums();
  assert.equal(albums.length, 6);

  for (const album of albums) {
    const gallery = getGalleryItems({ albumId: album.id });
    assert.equal(album.mediaCount, gallery.total);
  }

  assert.equal(getAlbumByIdOrSlug('road-trips')?.id, 'alb-road-trips');
  assert.equal(getAlbumByIdOrSlug('alb-road-trips')?.slug, 'road-trips');
});

test('member lookup and getMemberMemories derive tagged posts, media, and albums', () => {
  const members = getPublishedMembers();
  assert.equal(members.length, 12);

  const member = getMemberByIdOrSlug('aarav-menon');
  assert.ok(member);
  assert.equal(getMemberByIdOrSlug(member.id)?.slug, 'aarav-menon');

  const memories = getMemberMemories(member.id);
  assert.ok(memories.posts.length >= 4);
  assert.ok(memories.photos.length >= 4);
  assert.ok(memories.albums.length >= 2);
});

test('getMemoriesTimeline groups strictly by memoryDate descending and filters by year', () => {
  const allTimeline = getMemoriesTimeline();
  assert.deepEqual(allTimeline.availableYears, [2026, 2025, 2024]);
  assert.equal(allTimeline.totalMemories, 14);
  assert.equal(allTimeline.groups[0].year, 2026);

  const year2024 = getMemoriesTimeline(2024);
  assert.equal(year2024.groups.length, 1);
  assert.equal(year2024.groups[0].year, 2024);
  assert.equal(year2024.totalMemories, 2);
});

test('getRelatedPosts and getArchiveStats return consistent derived results', () => {
  const post = getPostById('post-highland-dawn')!;
  const related = getRelatedPosts(post, 3);
  assert.equal(related.length, 3);
  assert.equal(related.some((r) => r.id === post.id), false);

  const stats = getArchiveStats();
  assert.equal(stats.members, 12);
  assert.equal(stats.memories, 14);
  assert.equal(stats.albums, 6);
  assert.ok(stats.photos > 0 && stats.videos > 0);
});

test('formatDateRange and formatBirthday format cleanly', () => {
  assert.equal(
    formatDateRange('2024-11-10T00:00:00Z', '2026-02-14T00:00:00Z'),
    'Nov 2024 – Feb 2026'
  );
  assert.equal(formatBirthday('03-14'), '14 Mar');
  assert.equal(formatBirthday('invalid'), '');
});
