import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isApprovedAdminRedirectPath,
  isSessionInvalidationCode,
  mapAdminAuthError,
  sanitizeAdminRedirectPath,
  validateAdminLoginInput,
} from './adminAuth';

test('validateAdminLoginInput trims email only and preserves password whitespace verbatim', () => {
  const result = validateAdminLoginInput('  admin@mexicana.club  ', '  secret pass  ');
  assert.equal(result.valid, true);
  assert.equal(result.email, 'admin@mexicana.club');
  assert.equal(result.password, '  secret pass  ');
  assert.equal(result.emailError, undefined);
  assert.equal(result.passwordError, undefined);
});

test('validateAdminLoginInput reports required email, invalid email, and required password clearly', () => {
  const emptyAll = validateAdminLoginInput('   ', '');
  assert.equal(emptyAll.valid, false);
  assert.equal(emptyAll.emailError, 'Enter your email address.');
  assert.equal(emptyAll.passwordError, 'Enter your password.');

  const badEmail = validateAdminLoginInput('not-an-email', 'pass123');
  assert.equal(badEmail.valid, false);
  assert.equal(badEmail.emailError, 'Enter a valid email address.');
  assert.equal(badEmail.passwordError, undefined);

  const spaceOnlyPass = validateAdminLoginInput('admin@example.com', '   ');
  assert.equal(spaceOnlyPass.valid, true, 'Spaces-only password must not be trimmed to empty');
});

test('sanitizeAdminRedirectPath allows only approved internal admin routes and blocks open redirects', () => {
  const validPaths = [
    '/admin',
    '/admin/posts',
    '/admin/posts/create',
    '/admin/posts/post_2026-01/edit',
    '/admin/members',
    '/admin/albums',
    '/admin/settings',
  ];
  for (const path of validPaths) {
    assert.equal(isApprovedAdminRedirectPath(path), true, `Expected ${path} to be approved`);
    assert.equal(sanitizeAdminRedirectPath(path), path);
  }

  const unsafePaths = [
    '',
    null,
    undefined,
    '/',
    '/feed',
    '/admin/login',
    'https://evil.example.com/admin',
    '//evil.example.com/admin',
    '/admin/../feed',
    '/admin/posts/bad..id/edit',
    '/admin/settings?next=https://evil.com',
    '/admin/settings#hash',
    'javascript:alert(1)',
    '/admin/unknown-route',
  ];
  for (const path of unsafePaths) {
    assert.equal(isApprovedAdminRedirectPath(path), false, `Expected ${String(path)} to be rejected`);
    assert.equal(sanitizeAdminRedirectPath(path), '/admin');
  }
});

test('mapAdminAuthError hides internal codes, prevents user enumeration, and returns safe messages', () => {
  assert.equal(mapAdminAuthError({ code: 'auth/wrong-password' }), 'Invalid email or password.');
  assert.equal(mapAdminAuthError({ code: 'auth/user-not-found' }), 'Invalid email or password.');
  assert.equal(mapAdminAuthError({ code: 'auth/invalid-credential' }), 'Invalid email or password.');
  assert.equal(
    mapAdminAuthError({ code: 'auth/too-many-requests' }),
    'Too many attempts. Please try again later.'
  );
  assert.equal(
    mapAdminAuthError({ code: 'auth/network-request-failed' }),
    'Unable to connect. Please try again.'
  );
  assert.equal(mapAdminAuthError({ code: 'admin_access_denied' }), 'Administrator access denied.');
  assert.equal(
    mapAdminAuthError({ code: 'session_expired' }),
    'Your session has expired. Please sign in again.'
  );
  assert.equal(
    mapAdminAuthError({ code: 'admin_not_configured' }),
    'Administrator authorization is not configured on the server.'
  );
  assert.equal(
    mapAdminAuthError(new Error('Firebase: Error (auth/internal-xyz-debug)')),
    'Unable to sign in right now. Please try again.'
  );
  assert.equal(isSessionInvalidationCode('auth/id-token-revoked'), true);
  assert.equal(isSessionInvalidationCode('auth/wrong-password'), false);
});
