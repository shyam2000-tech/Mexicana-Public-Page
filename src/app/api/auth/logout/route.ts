import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, buildSessionCookieOptions } from '@/server/auth';
import { isAllowedApiOrigin } from '@/server/seoMeta';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin') ?? undefined;
  const host =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? undefined;

  if (!isAllowedApiOrigin(origin, host, process.env.APP_URL)) {
    return NextResponse.json(
      { code: 'origin_not_allowed', error: 'Cross-origin API requests are not permitted.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );

  response.cookies.set(ADMIN_COOKIE_NAME, '', {
    ...buildSessionCookieOptions(0),
    expires: new Date(0),
  });

  return response;
}
