import { doc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseProjectId, firestoreDatabaseId } from './firebase';
import type { AppDataError } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Emits structured Firestore error context for permission / query diagnostics
 * and throws an Error carrying the serialized FirestoreErrorInfo JSON payload.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };

  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function extractRawErrorText(error: unknown): { code: string; message: string } {
  if (error instanceof Error) {
    const maybeCode = (error as Error & { code?: string }).code ?? '';
    // Unwrap JSON-serialized FirestoreErrorInfo if already wrapped
    if (error.message.startsWith('{') && error.message.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
        return {
          code: maybeCode,
          message: parsed.error ?? error.message,
        };
      } catch {
        return { code: maybeCode, message: error.message };
      }
    }
    return { code: maybeCode, message: error.message };
  }
  return { code: '', message: String(error ?? '') };
}

/**
 * Classifies Firestore/network failures into clean, safe public-facing messages
 * without exposing database paths, rules, or sensitive diagnostics to visitors.
 */
export function classifyDataError(error: unknown): AppDataError {
  const { code, message } = extractRawErrorText(error);
  const combined = `${code} ${message}`.toLowerCase();

  if (combined.includes('firebase-not-configured')) {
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

/**
 * Formats Firestore write errors for the admin UI, automatically inspecting
 * /admins/{uid} on permission-denied errors so misconfigured admin documents,
 * missing uid fields, wrong types, or stale published rules are diagnosed accurately.
 */
export async function formatAdminFirestoreError(
  error: unknown,
  fallbackMessage: string
): Promise<string> {
  const { message } = extractRawErrorText(error);

  if (isPermissionDeniedError(error) && db && auth?.currentUser) {
    const uid = auth.currentUser.uid;
    const emailVerified = auth.currentUser.emailVerified;
    const targetLabel = `${firebaseProjectId || 'unknown-project'} / ${
      firestoreDatabaseId || '(default)'
    }`;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (!adminSnap.exists()) {
        return `Firestore (${targetLabel}) rejected this save because document admins/${uid} does not exist. In Firebase Console → Firestore Database, create collection "admins", document ID "${uid}", with fields: uid = "${uid}" (string) and isAdmin = true (boolean).`;
      }
      const data = adminSnap.data() as Record<string, unknown>;
      const presentKeys = Object.keys(data).join(', ') || '(none)';
      if (data.uid !== uid) {
        return `Firestore (${targetLabel}) rejected this save because admins/${uid} is missing field "uid" equal to "${uid}" (string). Current fields on admins/${uid}: ${presentKeys}.`;
      }
      if (data.isAdmin !== true) {
        return `Firestore (${targetLabel}) rejected this save because admins/${uid} has "isAdmin" set to ${typeof data.isAdmin} (${JSON.stringify(
          data.isAdmin ?? null
        )}) instead of boolean true.`;
      }
      const emailHint = !emailVerified
        ? ' Your Firebase Auth account has emailVerified = false, so if an older ruleset checking request.auth.token.email_verified == true is still published, writes will be denied.'
        : '';
      return `Firestore (${targetLabel}) rejected this write even though admins/${uid} (uid + isAdmin: true) and the outgoing payload schema both passed validation.${emailHint} Verify the exact latest firestore.rules are published to database "${
        firestoreDatabaseId || '(default)'
      }" in project "${firebaseProjectId || 'unknown-project'}".`;
    } catch (adminReadError) {
      const readDenied = isPermissionDeniedError(adminReadError);
      if (readDenied) {
        return `Firestore (${targetLabel}) denied even reading admins/${uid} for signed-in UID "${uid}". This means the currently published Firestore security rules on "${targetLabel}" do not match the latest firestore.rules (or are published to a different database).`;
      }
      return `Firestore (${targetLabel}) rejected this save (permission denied for ${uid}). Verify that admins/${uid} exists with uid = "${uid}" (string) and isAdmin = true (boolean), and that the latest firestore.rules are published in Firebase Console.`;
    }
  }

  return message || fallbackMessage;
}
