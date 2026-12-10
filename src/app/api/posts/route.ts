import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db';
import { Post } from '@/server/models/index';
import { mapPostDocumentToPost } from '@/server/postService';

export const dynamic = 'force-dynamic';

function stripPrivateMediaFromPublicPost(post: ReturnType<typeof mapPostDocumentToPost>) {
  const publicMedia = post.media.filter((m) => m.deliveryType !== 'authenticated');
  const photoCount = publicMedia.filter((m) => m.resourceType === 'image').length;
  const videoCount = publicMedia.filter((m) => m.resourceType === 'video').length;
  const mediaTypes: Array<'image' | 'video'> = [];
  if (photoCount > 0) mediaTypes.push('image');
  if (videoCount > 0) mediaTypes.push('video');

  return {
    ...post,
    media: publicMedia,
    hasImages: photoCount > 0,
    hasVideos: videoCount > 0,
    mediaTypes,
    photoCount,
    videoCount,
  };
}

export async function GET(req: NextRequest) {
  try {
    await connectToDatabase();

    const { searchParams } = req.nextUrl;
    const rawLimit = Number(searchParams.get('limit') || 10);
    const limit = Math.min(50, Math.max(1, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 10));

    const rawCursor = Number(searchParams.get('cursor') || 0);
    const cursor = Math.max(0, Number.isFinite(rawCursor) ? Math.round(rawCursor) : 0);

    const mediaType = searchParams.get('mediaType') || 'all';
    const albumId = searchParams.get('albumId')?.trim() || null;
    const memberId = searchParams.get('memberId')?.trim() || null;
    const rawYear = searchParams.get('year');
    const year = rawYear && /^\d{4}$/.test(rawYear.trim()) ? Number(rawYear.trim()) : null;
    const featured = searchParams.get('featured') === 'true';
    const sortBy = searchParams.get('sortBy') === 'memoryDate' ? 'memoryDate' : 'publishedAt';

    // Strictly published posts only
    const filter: Record<string, unknown> = {
      isPublished: true,
      status: 'published',
    };

    if (mediaType === 'image' || mediaType === 'video') {
      filter['media.resourceType'] = mediaType;
    }
    if (albumId) {
      filter.albumId = albumId;
    }
    if (memberId) {
      filter.taggedMemberIds = memberId;
    }
    if (year !== null) {
      filter.memoryYear = year;
    }
    if (featured) {
      filter.isFeatured = true;
    }

    const sortSpec: Record<string, 1 | -1> =
      sortBy === 'memoryDate'
        ? { memoryDate: -1, publishedAt: -1 }
        : { publishedAt: -1, createdAt: -1 };

    // Fetch limit + 1 to determine hasMore without an extra count query
    const docs = await Post.find(filter)
      .select(
        'caption media taggedMemberIds albumId location memoryDate memoryYear isFeatured isPublished status publishedAt createdAt updatedAt'
      )
      .sort(sortSpec)
      .skip(cursor)
      .limit(limit + 1)
      .lean();

    const hasMore = docs.length > limit;
    const pageDocs = hasMore ? docs.slice(0, limit) : docs;
    const items = pageDocs
      .map((doc) => stripPrivateMediaFromPublicPost(mapPostDocumentToPost(doc)))
      .filter((p) => p.media.length > 0);

    const nextCursor = hasMore ? cursor + pageDocs.length : null;

    return NextResponse.json(
      {
        items,
        nextCursor,
        hasMore,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=0, must-revalidate',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load published posts right now.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
