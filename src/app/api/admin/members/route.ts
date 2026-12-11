import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { connectToDatabase } from '@/server/db';
import { mapMemberDocumentToMember, validateMemberPayload } from '@/server/memberService';
import { Member } from '@/server/models/index';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  try {
    await connectToDatabase();
    const docs = await Member.find({}).sort({ displayOrder: 1, createdAt: 1 }).lean();
    const members = docs.map((d) =>
      mapMemberDocumentToMember(d, { includePrivateBirthday: true })
    );
    return NextResponse.json(
      { members },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load members from MongoDB.' },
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
      { error: 'Invalid member payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validateMemberPayload(body, { isPatch: false });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    // Ensure unique slug if duplicate name exists
    const baseSlug = validation.data.slug!;
    let slug = baseSlug;
    const existingSlug = await Member.findOne({ slug }).select('_id').lean();
    if (existingSlug) {
      slug = `${baseSlug.slice(0, 88)}-${Date.now().toString(36).slice(-5)}`;
    }

    const created = await Member.create({
      ...validation.data,
      slug,
    });

    const member = mapMemberDocumentToMember(created.toObject(), {
      includePrivateBirthday: true,
    });
    return NextResponse.json(
      { member },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to create member in MongoDB.',
      },
      {
        status: err instanceof Error && err.name === 'ValidationError' ? 400 : 503,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}

/**
 * Reorders members in bulk (`{ orderedMemberIds: string[] }`).
 */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  let body: { orderedMemberIds?: unknown };
  try {
    body = (await req.json()) as { orderedMemberIds?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Invalid reorder payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!Array.isArray(body.orderedMemberIds)) {
    return NextResponse.json(
      { error: 'orderedMemberIds must be an array.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validIds = body.orderedMemberIds.filter(
    (id): id is string => typeof id === 'string' && mongoose.isValidObjectId(id)
  );

  try {
    await connectToDatabase();
    if (validIds.length > 0) {
      await Member.bulkWrite(
        validIds.map((id, idx) => ({
          updateOne: {
            filter: { _id: new mongoose.Types.ObjectId(id) },
            update: { $set: { displayOrder: idx } },
          },
        }))
      );
    }
    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to reorder members.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
