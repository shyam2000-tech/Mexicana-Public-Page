import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/server/auth';
import { publishCloudinaryAsset } from '@/server/cloudinary';

export async function POST(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid publish-asset payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const result = await publishCloudinaryAsset({
    publicId: body.publicId,
    resourceType: body.resourceType,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      published: result.published,
      secureUrl: result.secureUrl,
      deliveryType: result.deliveryType,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
