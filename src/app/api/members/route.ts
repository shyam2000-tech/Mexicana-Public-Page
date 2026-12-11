import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db';
import { mapMemberDocumentToMember } from '@/server/memberService';
import { Member } from '@/server/models/index';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectToDatabase();
    const docs = await Member.find({ isActive: true })
      .sort({ displayOrder: 1, createdAt: 1 })
      .limit(50)
      .lean();
    const members = docs.map((d) =>
      mapMemberDocumentToMember(d, { includePrivateBirthday: false })
    );
    return NextResponse.json(
      { members },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to load members.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
