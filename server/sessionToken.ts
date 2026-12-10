import { jwtVerify, SignJWT } from 'jose';

export const ADMIN_COOKIE_NAME = 'mexicana_admin_session';
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AdminSessionPayload {
  sub: 'admin';
  email: string;
  role: 'admin';
}

/**
 * Constant-time string comparison safe for Edge and Node.js runtimes.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeEmail(raw: string | undefined | null): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function parseSessionMaxAgeSeconds(rawExpiresIn?: string): number {
  const val = rawExpiresIn?.trim().toLowerCase();
  if (!val) return DEFAULT_SESSION_MAX_AGE_SECONDS;

  const match = /^(\d+)\s*([smhd])$/.exec(val);
  if (!match) return DEFAULT_SESSION_MAX_AGE_SECONDS;

  const num = Number(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_SESSION_MAX_AGE_SECONDS;

  switch (unit) {
    case 's':
      return num;
    case 'm':
      return num * 60;
    case 'h':
      return num * 3600;
    case 'd':
      return num * 86400;
    default:
      return DEFAULT_SESSION_MAX_AGE_SECONDS;
  }
}

export async function signAdminSessionJwt(params: {
  email: string;
  secret: string;
  maxAgeSeconds?: number;
}): Promise<string> {
  const maxAge = params.maxAgeSeconds ?? DEFAULT_SESSION_MAX_AGE_SECONDS;
  const key = new TextEncoder().encode(params.secret);
  return new SignJWT({
    email: normalizeEmail(params.email),
    role: 'admin',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('admin')
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(key);
}

export async function verifyAdminSessionJwt(
  token: string,
  secret: string,
  expectedEmail: string
): Promise<AdminSessionPayload | null> {
  if (!token || !secret || !expectedEmail) return null;
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
    });

    if (payload.sub !== 'admin' || payload.role !== 'admin') {
      return null;
    }

    const tokenEmail = normalizeEmail(
      typeof payload.email === 'string' ? payload.email : ''
    );
    const configuredEmail = normalizeEmail(expectedEmail);
    if (!constantTimeEqual(tokenEmail, configuredEmail)) {
      return null;
    }

    return {
      sub: 'admin',
      email: tokenEmail,
      role: 'admin',
    };
  } catch {
    return null;
  }
}
