import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {
  isMatchingAdminEmail,
  normalizeBcryptHash,
  verifyAdminPassword,
} from './auth.ts';
import {
  parseSessionMaxAgeSeconds,
  signAdminSessionJwt,
  verifyAdminSessionJwt,
} from './sessionToken.ts';

test('normalizeBcryptHash unescapes backslash-dollar sequences from .env', () => {
  const escaped = '\\$2b\\$12\\$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ01234';
  assert.equal(
    normalizeBcryptHash(escaped),
    '$2b$12$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ01234'
  );
});

test('isMatchingAdminEmail compares emails case-insensitively in constant time', () => {
  assert.equal(isMatchingAdminEmail('Admin@Mexicana.Club', 'admin@mexicana.club'), true);
  assert.equal(isMatchingAdminEmail('other@mexicana.club', 'admin@mexicana.club'), false);
  assert.equal(isMatchingAdminEmail('', 'admin@mexicana.club'), false);
});

test('verifyAdminPassword validates bcrypt hashes and rejects wrong passwords', async () => {
  const hash = await bcrypt.hash('MexicanaSecret!2026', 10);
  assert.equal(await verifyAdminPassword('MexicanaSecret!2026', hash), true);
  assert.equal(await verifyAdminPassword('WrongPassword', hash), false);
});

test('signAdminSessionJwt and verifyAdminSessionJwt enforce signature, expiration, and admin email', async () => {
  const secret = 'a'.repeat(64);
  const token = await signAdminSessionJwt({
    email: 'admin@mexicana.club',
    secret,
    maxAgeSeconds: 3600,
  });

  const verified = await verifyAdminSessionJwt(token, secret, 'admin@mexicana.club');
  assert.deepEqual(verified, {
    sub: 'admin',
    email: 'admin@mexicana.club',
    role: 'admin',
  });

  // Wrong email rejected
  assert.equal(await verifyAdminSessionJwt(token, secret, 'other@mexicana.club'), null);
  // Wrong secret rejected
  assert.equal(await verifyAdminSessionJwt(token, 'b'.repeat(64), 'admin@mexicana.club'), null);
  // Expired token rejected
  const expiredToken = await signAdminSessionJwt({
    email: 'admin@mexicana.club',
    secret,
    maxAgeSeconds: -10,
  });
  assert.equal(await verifyAdminSessionJwt(expiredToken, secret, 'admin@mexicana.club'), null);
});

test('parseSessionMaxAgeSeconds defaults to 7 days and parses duration strings', () => {
  assert.equal(parseSessionMaxAgeSeconds(undefined), 7 * 86400);
  assert.equal(parseSessionMaxAgeSeconds('7d'), 7 * 86400);
  assert.equal(parseSessionMaxAgeSeconds('12h'), 12 * 3600);
});
