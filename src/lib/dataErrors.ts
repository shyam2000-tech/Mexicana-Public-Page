import type { AppDataError } from '../types';

function extractRawErrorText(error: unknown): { code: string; message: string } {
  if (error instanceof Error) {
    const maybeCode = (error as Error & { code?: string }).code ?? '';
    return { code: maybeCode, message: error.message };
  }
  return { code: '', message: String(error ?? '') };
}

/**
 * Classifies data/network failures into clean, safe public-facing messages
 * without exposing database internals or sensitive diagnostics to visitors.
 */
export function classifyDataError(error: unknown): AppDataError {
  const { code, message } = extractRawErrorText(error);
  const combined = `${code} ${message}`.toLowerCase();

  if (
    combined.includes('database-not-configured') ||
    combined.includes('mongodb-not-configured')
  ) {
    return {
      kind: 'missing-config',
      userMessage: 'The MEXICANA archive is temporarily unavailable while setup completes.',
      retryable: false,
    };
  }

  if (
    combined.includes('quota exceeded') ||
    combined.includes('resource-exhausted')
  ) {
    return {
      kind: 'quota-exceeded',
      userMessage: 'The archive is temporarily busy. Please try again later.',
      retryable: true,
    };
  }

  if (
    combined.includes('failed-precondition') ||
    combined.includes('requires an index')
  ) {
    return {
      kind: 'missing-index',
      userMessage: 'This view is still being indexed. Please check back shortly.',
      retryable: true,
    };
  }

  if (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions')
  ) {
    return {
      kind: 'permission-denied',
      userMessage: 'This content is currently unavailable.',
      retryable: false,
    };
  }

  if (
    combined.includes('unavailable') ||
    combined.includes('offline') ||
    combined.includes('network') ||
    combined.includes('failed to fetch')
  ) {
    return {
      kind: 'offline',
      userMessage: 'Unable to reach the archive right now. Check your connection and try again.',
      retryable: true,
    };
  }

  return {
    kind: 'unknown',
    userMessage: 'Something went wrong while loading memories. Please try again.',
    retryable: true,
  };
}

export function isPermissionDeniedError(error: unknown): boolean {
  const { code, message } = extractRawErrorText(error);
  const combined = `${code} ${message}`.toLowerCase();
  return (
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions')
  );
}

export async function formatAdminDataError(
  error: unknown,
  fallbackMessage: string
): Promise<string> {
  const { message } = extractRawErrorText(error);
  return message || fallbackMessage;
}
