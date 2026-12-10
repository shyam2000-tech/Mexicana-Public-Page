import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { deleteCloudinaryAssetSafely } from '@/server/cloudinary';
import { connectToDatabase } from '@/server/db';
import { Post } from '@/server/models/index';
import { mapPostDocumentToPost, validatePostPayload } from '@/server/postService';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid post identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const doc = await Post.findById(id).lean();
    if (!doc) {
      return NextResponse.json(
        { error: 'Post not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { post: mapPostDocumentToPost(doc) },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load post details from MongoDB.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid post identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid post update payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validatePostPayload(body, { isPatch: true });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const existing = await Post.findById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Post not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const updates = validation.data;
    if (updates.title !== undefined) existing.title = updates.title;
    if (updates.caption !== undefined) existing.caption = updates.caption;
    if (updates.media !== undefined) existing.media = updates.media;
    if (updates.taggedMemberIds !== undefined) {
      existing.taggedMemberIds = updates.taggedMemberIds;
    }
    if (updates.albumId !== undefined) existing.albumId = updates.albumId;
    if (updates.location !== undefined) existing.location = updates.location;
    if (updates.memoryDate !== undefined) existing.memoryDate = updates.memoryDate;
    if (updates.memoryYear !== undefined) existing.memoryYear = updates.memoryYear;
    if (updates.isFeatured !== undefined) existing.isFeatured = updates.isFeatured;

    if (updates.status !== undefined) {
      existing.status = updates.status;
      existing.isPublished = updates.status === 'published';
      if (updates.status === 'published') {
        existing.publishedAt = updates.publishedAt ?? existing.publishedAt ?? new Date();
      } else if (updates.publishedAt === null) {
        existing.publishedAt = null;
      }
    }

    await existing.save();

    return NextResponse.json(
      { post: mapPostDocumentToPost(existing.toObject()) },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to update post in MongoDB.',
      },
      { status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid post identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const deletedDoc = await Post.findByIdAndDelete(id).lean();
    if (!deletedDoc) {
      return NextResponse.json(
        { error: 'Post not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const failedCleanups: Array<{
      publicId: string;
      resourceType: 'image' | 'video';
      deliveryType: 'upload' | 'authenticated';
      reason: string;
    }> = [];

    const mediaItems = Array.isArray(deletedDoc.media) ? deletedDoc.media : [];
    for (const item of mediaItems) {
      if (!item.publicId || !item.publicId.startsWith('mexicana/')) {
        continue;
      }
      const res = await deleteCloudinaryAssetSafely({
        publicId: item.publicId,
        resourceType: item.resourceType,
        deliveryType: item.deliveryType ?? 'upload',
      });

      if (!res.ok) {
        // If asset is still referenced by another post/settings, do not treat as a cleanup failure
        if (res.status === 409) continue;
        failedCleanups.push({
          publicId: item.publicId,
          resourceType: item.resourceType,
          deliveryType: item.deliveryType ?? 'upload',
          reason: res.error || 'Cleanup failed.',
        });
      }
    }

    return NextResponse.json(
      { deleted: true, id, failedCleanups },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete post from MongoDB.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
