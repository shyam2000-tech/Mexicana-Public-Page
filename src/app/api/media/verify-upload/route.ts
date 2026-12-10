import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { verifyUploadedCloudinaryAsset } from '@/server/cloudinary';

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid verification payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const result = await verifyUploadedCloudinaryAsset({
    publicId: body.publicId,
    resourceType: body.resourceType,
    deliveryType: body.deliveryType,
    altText: body.altText,
    displayOrder: body.displayOrder,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { media: result.media },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
