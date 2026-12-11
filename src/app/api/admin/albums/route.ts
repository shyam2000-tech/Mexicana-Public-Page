import { NextRequest, NextResponse } from 'next/server';
import { mapAlbumDocumentToAlbum, validateAlbumPayload } from '@/server/albumService';
import { requireAdminSession } from '@/server/auth';
import { connectToDatabase } from '@/server/db';
import { Album } from '@/server/models/index';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  try {
    await connectToDatabase();
    const docs = await Album.find({}).sort({ displayOrder: 1, createdAt: 1 }).lean();
    const albums = docs.map((d) => mapAlbumDocumentToAlbum(d));
    return NextResponse.json(
      { albums },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load albums from MongoDB.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid album payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validateAlbumPayload(body, { isPatch: false });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const baseSlug = validation.data.slug!;
    let slug = baseSlug;
    const existingSlug = await Album.findOne({ slug }).select('_id').lean();
    if (existingSlug) {
      slug = `${baseSlug.slice(0, 88)}-${Date.now().toString(36).slice(-5)}`;
    }

    const created = await Album.create({
      ...validation.data,
      slug,
    });

    return NextResponse.json(
      { album: mapAlbumDocumentToAlbum(created.toObject()) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to create album in MongoDB.',
      },
      {
        status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
