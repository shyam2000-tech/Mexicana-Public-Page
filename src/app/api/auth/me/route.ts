import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getAdminAuthConfig,
  verifyAdminSessionJwt,
} from '@/server/auth';

export async function GET(req: NextRequest) {
  const config = getAdminAuthConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        authenticated: false,
        code: 'admin_not_configured',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json(
      {
        authenticated: false,
        code: 'auth_required',
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const session = await verifyAdminSessionJwt(token, config.jwtSecret, config.email);
  if (!session) {
    return NextResponse.json(
      {
        authenticated: false,
        code: 'session_expired',
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        uid: session.sub,
        email: session.email,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
