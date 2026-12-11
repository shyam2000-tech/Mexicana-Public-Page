import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { mapAlbumDocumentToAlbum, validateAlbumPayload } from '@/server/albumService';
import { requireAdminSession } from '@/server/auth';
import { deleteCloudinaryAssetSafely } from '@/server/cloudinary';
import { connectToDatabase } from '@/server/db';
import { Album, Post } from '@/server/models/index';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid album identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid album update payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validateAlbumPayload(body, { isPatch: true });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const updated = await Album.findByIdAndUpdate(
      id,
      { $set: validation.data },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Album not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { album: mapAlbumDocumentToAlbum(updated) },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to update album.',
      },
      {
        status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503,
        headers: { 'Cache-Control': 'no-store' },
      }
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
      { error: 'Invalid album identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const deletedDoc = await Album.findByIdAndDelete(id).lean();
    if (!deletedDoc) {
      return NextResponse.json(
        { error: 'Album not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Safely detach associated posts without deleting posts
    const detachResult = await Post.updateMany(
      { albumId: id },
      { $set: { albumId: null } }
    );

    let cleanupWarning: string | undefined;
    const cover = deletedDoc.coverImage;
    if (!deletedDoc.coverIsShared && cover?.publicId && cover.publicId.startsWith('mexicana/')) {
      const res = await deleteCloudinaryAssetSafely({
        publicId: cover.publicId,
        resourceType: 'image',
        deliveryType: cover.deliveryType ?? 'upload',
      });
      if (!res.ok && res.status !== 409) {
        cleanupWarning = res.error;
      }
    }

    return NextResponse.json(
      {
        deleted: true,
        id,
        detachedPostCount: detachResult.modifiedCount ?? 0,
        cleanupWarning,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete album.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
