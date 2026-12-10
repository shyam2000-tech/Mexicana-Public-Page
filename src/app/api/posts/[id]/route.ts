import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db';
import { Post } from '@/server/models/index';
import { mapPostDocumentToPost } from '@/server/postService';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Post not found.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const doc = await Post.findOne({
      _id: id,
      isPublished: true,
      status: 'published',
    })
      .select(
        'caption media taggedMemberIds albumId location memoryDate memoryYear isFeatured isPublished status publishedAt createdAt updatedAt'
      )
      .lean();

    if (!doc) {
      return NextResponse.json(
        { error: 'Post not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const mapped = mapPostDocumentToPost(doc);
    const publicMedia = mapped.media.filter((m) => m.deliveryType !== 'authenticated');
    if (publicMedia.length === 0) {
      return NextResponse.json(
        { error: 'Post not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const photoCount = publicMedia.filter((m) => m.resourceType === 'image').length;
    const videoCount = publicMedia.filter((m) => m.resourceType === 'video').length;
    const mediaTypes: Array<'image' | 'video'> = [];
    if (photoCount > 0) mediaTypes.push('image');
    if (videoCount > 0) mediaTypes.push('video');

    return NextResponse.json(
      {
        post: {
          ...mapped,
          media: publicMedia,
          hasImages: photoCount > 0,
          hasVideos: videoCount > 0,
          mediaTypes,
          photoCount,
          videoCount,
        },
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
      { error: 'Unable to load post right now.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
