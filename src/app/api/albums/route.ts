import { NextRequest, NextResponse } from 'next/server';
import { mapAlbumDocumentToAlbum } from '@/server/albumService';
import { connectToDatabase } from '@/server/db';
import { Album } from '@/server/models/index';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await connectToDatabase();
    const featuredOnly = req.nextUrl.searchParams.get('featured') === 'true';
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || 50);
    const limit = Math.min(50, Math.max(1, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 50));

    const filter: Record<string, unknown> = { status: 'published' };
    if (featuredOnly) {
      filter.isFeatured = true;
    }

    const docs = await Album.find(filter)
      .sort({ displayOrder: 1, createdAt: 1 })
      .limit(limit)
      .lean();
    const albums = docs.map((d) => mapAlbumDocumentToAlbum(d));

    return NextResponse.json(
      { albums },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load albums.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
