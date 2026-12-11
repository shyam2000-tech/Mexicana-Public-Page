import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { deleteCloudinaryAssetSafely } from '@/server/cloudinary';
import { connectToDatabase } from '@/server/db';
import { mapMemberDocumentToMember, validateMemberPayload } from '@/server/memberService';
import { Member } from '@/server/models/index';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid member identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid member update payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const validation = validateMemberPayload(body, { isPatch: true });
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const updated = await Member.findByIdAndUpdate(
      id,
      { $set: validation.data },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Member not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        member: mapMemberDocumentToMember(updated, {
          includePrivateBirthday: true,
        }),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === 'ValidationError'
            ? err.message
            : 'Failed to update member.',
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
      { error: 'Invalid member identifier.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await connectToDatabase();
    const deletedDoc = await Member.findByIdAndDelete(id).lean();
    if (!deletedDoc) {
      return NextResponse.json(
        { error: 'Member not found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    let cleanupWarning: string | undefined;
    const img = deletedDoc.profileImage;
    if (img?.publicId && img.publicId.startsWith('mexicana/')) {
      const res = await deleteCloudinaryAssetSafely({
        publicId: img.publicId,
        resourceType: 'image',
        deliveryType: img.deliveryType ?? 'upload',
      });
      if (!res.ok && res.status !== 409) {
        cleanupWarning = res.error;
      }
    }

    return NextResponse.json(
      { deleted: true, id, cleanupWarning },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete member.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
