import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { isAllowedApiOrigin } from './seoMeta.ts';
import {
  ADMIN_COOKIE_NAME,
  constantTimeEqual,
  normalizeEmail,
  parseSessionMaxAgeSeconds,
  signAdminSessionJwt,
  verifyAdminSessionJwt,
  type AdminSessionPayload,
} from './sessionToken.ts';

export {
  ADMIN_COOKIE_NAME,
  parseSessionMaxAgeSeconds,
  signAdminSessionJwt,
  verifyAdminSessionJwt,
  type AdminSessionPayload,
};

export interface AdminAuthConfig {
  configured: boolean;
  email: string;
  passwordHash: string;
  jwtSecret: string;
  maxAgeSeconds: number;
}

/**
 * Normalizes bcrypt hashes loaded from .env files in case '$' characters were
 * escaped as '\$' to prevent Next.js dotenv-expand variable substitution.
 */
export function normalizeBcryptHash(rawHash: string | undefined): string {
  if (typeof rawHash !== 'string') return '';
  return rawHash.trim().replace(/\\\$/g, '$');
}

export function getAdminAuthConfig(): AdminAuthConfig {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const passwordHash = normalizeBcryptHash(process.env.ADMIN_PASSWORD_HASH);
  const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  const maxAgeSeconds = parseSessionMaxAgeSeconds(process.env.JWT_EXPIRES_IN);

  const isValidHash = /^\$2[aby]\$\d{2}\$.{53}$/.test(passwordHash);
  const configured = Boolean(email && isValidHash && jwtSecret.length >= 32);

  return {
    configured,
    email,
    passwordHash,
    jwtSecret,
    maxAgeSeconds,
  };
}

export function isMatchingAdminEmail(
  candidateEmail: string,
  configuredEmail: string
): boolean {
  return constantTimeEqual(
    normalizeEmail(candidateEmail),
    normalizeEmail(configuredEmail)
  );
}

export async function verifyAdminPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  if (!plainPassword || !passwordHash) return false;
  try {
    return await bcrypt.compare(plainPassword, passwordHash);
  } catch {
    return false;
  }
}

export function buildSessionCookieOptions(maxAgeSeconds: number) {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export async function requireAdminSession(
  req: NextRequest
): Promise<
  | { ok: true; session: AdminSessionPayload }
  | { ok: false; response: NextResponse }
> {
  const origin = req.headers.get('origin') ?? undefined;
  const host =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? undefined;

  if (!isAllowedApiOrigin(origin, host, process.env.APP_URL)) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'origin_not_allowed', error: 'Cross-origin API requests are not permitted.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  const config = getAdminAuthConfig();
  if (!config.configured) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          code: 'admin_not_configured',
          error: 'Administrator authentication is not configured on the server.',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value ?? '';
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'auth_required', error: 'Authentication required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  const session = await verifyAdminSessionJwt(token, config.jwtSecret, config.email);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'session_expired', error: 'Your session has expired. Please sign in again.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  return { ok: true, session };
}
