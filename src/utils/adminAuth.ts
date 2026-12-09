/**
 * Pure authentication validation, error normalization, and safe redirect helpers
 * for MEXICANA single-administrator authentication (Step 6).
 */

export interface AdminLoginValidation {
  valid: boolean;
  email: string;
  password: string;
  emailError?: string;
  passwordError?: string;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates login form inputs:
 * - Trims surrounding whitespace on email only.
 * - Never trims or modifies the entered password.
 */
export function validateAdminLoginInput(
  rawEmail: string,
  rawPassword: string
): AdminLoginValidation {
  const email = rawEmail.trim();
  const password = rawPassword;

  let emailError: string | undefined;
  let passwordError: string | undefined;

  if (!email) {
    emailError = 'Enter your email address.';
  } else if (email.length > 254 || !SIMPLE_EMAIL_PATTERN.test(email)) {
    emailError = 'Enter a valid email address.';
  }

  if (password.length === 0) {
    passwordError = 'Enter your password.';
  }

  return {
    valid: !emailError && !passwordError,
    email,
    password,
    emailError,
    passwordError,
  };
}

/**
 * Approved internal administrator routes that may be used as post-login redirect targets.
 * Prevents open redirects, protocol-relative URLs, path traversal, and redirects to /admin/login.
 */
const APPROVED_ADMIN_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/admin$/,
  /^\/admin\/posts$/,
  /^\/admin\/posts\/create$/,
  /^\/admin\/posts\/[a-zA-Z0-9_-]{1,128}\/edit$/,
  /^\/admin\/members$/,
  /^\/admin\/albums$/,
  /^\/admin\/settings$/,
];

export function isApprovedAdminRedirectPath(path: string | null | undefined): boolean {
  if (!path || typeof path !== 'string') return false;
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  if (path.includes('\\') || path.includes('..') || path.includes('\0')) return false;
  if (path.includes('?') || path.includes('#')) return false;
  return APPROVED_ADMIN_ROUTE_PATTERNS.some((pattern) => pattern.test(path));
}

export function sanitizeAdminRedirectPath(path: string | null | undefined): string {
  if (isApprovedAdminRedirectPath(path)) {
    return path!;
  }
  return '/admin';
}

/**
 * Extracts a Firebase or server error code safely without leaking internals.
 */
function extractErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const maybeCode = (error as { code?: unknown }).code;
  return typeof maybeCode === 'string' ? maybeCode.trim().toLowerCase() : '';
}

/**
 * Maps Firebase Authentication errors and backend verification errors into clean,
 * non-enumerating, user-safe messages. Never reveals whether an email exists,
 * never exposes raw Firebase error codes or stack traces.
 */
export function mapAdminAuthError(error: unknown): string {
  const code = extractErrorCode(error);

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'auth/invalid-login-credentials':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
    case 'rate_limited':
      return 'Too many attempts. Please try again later.';
    case 'auth/network-request-failed':
    case 'network_error':
      return 'Unable to connect. Please try again.';
    case 'auth/user-disabled':
    case 'admin_access_denied':
      return 'Administrator access denied.';
    case 'auth/id-token-expired':
    case 'auth/id-token-revoked':
    case 'auth/user-token-expired':
    case 'session_expired':
    case 'invalid_token':
    case 'auth_required':
      return 'Your session has expired. Please sign in again.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not enabled in Firebase Authentication.';
    case 'admin_not_configured':
      return 'Administrator authorization is not configured on the server.';
    case 'firebase_not_configured':
      return 'Firebase authentication is not configured.';
    default:
      return 'Unable to sign in right now. Please try again.';
  }
}

export function isSessionInvalidationCode(code: string): boolean {
  const normalized = code.trim().toLowerCase();
  return (
    normalized === 'auth/id-token-expired' ||
    normalized === 'auth/id-token-revoked' ||
    normalized === 'auth/user-token-expired' ||
    normalized === 'auth/user-disabled' ||
    normalized === 'auth/user-not-found' ||
    normalized === 'session_expired' ||
    normalized === 'invalid_token'
  );
}
