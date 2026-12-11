import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { mapAlbumDocumentToAlbum } from '@/server/albumService';
import { connectToDatabase } from '@/server/db';
import { Album } from '@/server/models/index';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const normalized = id.trim();
  if (!normalized) {
    return NextResponse.json({ error: 'Album not found.' }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const query: Record<string, unknown> = mongoose.isValidObjectId(normalized)
      ? {
          $or: [{ _id: normalized }, { slug: normalized.toLowerCase() }],
          status: 'published',
        }
      : { slug: normalized.toLowerCase(), status: 'published' };

    const doc = await Album.findOne(query).lean();
    if (!doc) {
      return NextResponse.json(
        { error: 'Album not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { album: mapAlbumDocumentToAlbum(doc) },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load album.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
