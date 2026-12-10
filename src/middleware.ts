import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  normalizeEmail,
  verifyAdminSessionJwt,
} from '@/server/sessionToken';
import { sanitizeAdminRedirectPath } from '@/src/utils/adminAuth';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAdminLogin = pathname === '/admin/login';
  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isProtectedApi =
    pathname.startsWith('/api/admin/') || pathname.startsWith('/api/media/');

  if (!isAdminPage && !isProtectedApi) {
    return NextResponse.next();
  }

  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const secret = process.env.JWT_SECRET?.trim() ?? '';
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value ?? '';

  const session =
    email && secret.length >= 32 && token
      ? await verifyAdminSessionJwt(token, secret, email)
      : null;

  if (isAdminLogin) {
    if (session) {
      const from = sanitizeAdminRedirectPath(req.nextUrl.searchParams.get('from'));
      return NextResponse.redirect(new URL(from, req.url));
    }
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  if (isProtectedApi) {
    if (!session) {
      return NextResponse.json(
        { code: 'auth_required', error: 'Authentication required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    return res;
  }

  // Protected admin pages
  if (!session) {
    const loginUrl = new URL('/admin/login', req.url);
    const safeFrom = sanitizeAdminRedirectPath(pathname);
    if (safeFrom && safeFrom !== '/admin') {
      loginUrl.searchParams.set('from', safeFrom);
    }
    return NextResponse.redirect(loginUrl);
  }

  const res = NextResponse.next();
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api/admin/:path*', '/api/media/:path*'],
};
