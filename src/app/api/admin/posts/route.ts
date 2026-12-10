import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { connectToDatabase } from '@/server/db';
import { Post } from '@/server/models/index';
import { mapPostDocumentToPost, validatePostPayload } from '@/server/postService';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  try {
    await connectToDatabase();

    const { searchParams } = req.nextUrl;
    const page = Math.max(1, Number(searchParams.get('page') || 1) || 1);
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50) || 50));
    const statusParam = searchParams.get('status');

    const filter: Record<string, unknown> = {};
    if (statusParam === 'published' || statusParam === 'draft') {
      filter.status = statusParam;
    }

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      Post.find(filter)
        .select(
          'caption media taggedMemberIds albumId location memoryDate memoryYear isFeatured isPublished status publishedAt createdAt updatedAt'
        )
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    const posts = docs.map((doc) => mapPostDocumentToPost(doc));

    return NextResponse.json(
      {
        posts,
        total,
        page,
        limit,
        hasMore: skip + posts.length < total,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load posts from MongoDB.' },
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
      { error: 'Invalid post payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validatePostPayload(body, { isPatch: false });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const created = await Post.create(validation.data);
    const post = mapPostDocumentToPost(created.toObject());

    return NextResponse.json(
      { post },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to create post in MongoDB.',
      },
      { status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
