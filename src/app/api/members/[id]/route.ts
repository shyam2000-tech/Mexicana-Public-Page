import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db';
import { mapMemberDocumentToMember } from '@/server/memberService';
import { Member } from '@/server/models/index';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const normalized = id.trim();
  if (!normalized) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const query: Record<string, unknown> = mongoose.isValidObjectId(normalized)
      ? { $or: [{ _id: normalized }, { slug: normalized.toLowerCase() }], isActive: true }
      : { slug: normalized.toLowerCase(), isActive: true };

    const doc = await Member.findOne(query).lean();
    if (!doc) {
      return NextResponse.json(
        { error: 'Member not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        member: mapMemberDocumentToMember(doc, {
          includePrivateBirthday: false,
        }),
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load member.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
