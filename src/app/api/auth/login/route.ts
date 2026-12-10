import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  buildSessionCookieOptions,
  getAdminAuthConfig,
  isMatchingAdminEmail,
  signAdminSessionJwt,
  verifyAdminPassword,
} from '@/server/auth';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from '@/server/rateLimit';
import { isAllowedApiOrigin } from '@/server/seoMeta';
import { validateAdminLoginInput } from '@/src/utils/adminAuth';

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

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

  const config = getAdminAuthConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        code: 'admin_not_configured',
        error: 'Administrator authentication is not configured on the server.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const clientIp = getClientIp(req);
  const rateCheck = await checkLoginRateLimit(clientIp);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        code: 'rate_limited',
        error: 'Too many attempts. Please try again later.',
      },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(rateCheck.retryAfterSeconds),
        },
      }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await req.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { code: 'invalid_request', error: 'Invalid login payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawEmail = typeof body.email === 'string' ? body.email : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';
  const validation = validateAdminLoginInput(rawEmail, rawPassword);
  if (!validation.valid) {
    return NextResponse.json(
      {
        code: 'invalid_credentials',
        error: validation.emailError || validation.passwordError || 'Invalid email or password.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const emailMatches = isMatchingAdminEmail(validation.email, config.email);
  const passwordMatches = await verifyAdminPassword(
    validation.password,
    config.passwordHash
  );

  if (!emailMatches || !passwordMatches) {
    await recordFailedLoginAttempt(clientIp);
    return NextResponse.json(
      {
        code: 'invalid_credentials',
        error: 'Invalid email or password.',
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await clearLoginRateLimit(clientIp);

  const token = await signAdminSessionJwt({
    email: config.email,
    secret: config.jwtSecret,
    maxAgeSeconds: config.maxAgeSeconds,
  });

  const response = NextResponse.json(
    {
      ok: true,
      user: {
        uid: 'admin',
        email: config.email,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );

  response.cookies.set(
    ADMIN_COOKIE_NAME,
    token,
    buildSessionCookieOptions(config.maxAgeSeconds)
  );

  return response;
}
