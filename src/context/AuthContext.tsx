import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { clearQueryCache } from '../services/queryCache';
import {
  isSessionInvalidationCode,
  mapAdminAuthError,
  validateAdminLoginInput,
} from '../utils/adminAuth';

interface ServerVerifyResult {
  authorized: boolean;
  code?: string;
  error?: string;
}

export interface AdminLoginResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  user: User | null;
  isInitializing: boolean;
  isAuthorizedAdmin: boolean;
  isLoggingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginAdmin: (email: string, password: string) => Promise<AdminLoginResult>;
  logoutAdmin: () => Promise<void>;
  verifyAdminSession: (forceRefresh?: boolean) => Promise<boolean>;
  getAdminIdToken: (forceRefresh?: boolean) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function verifyIdTokenWithServer(idToken: string): Promise<ServerVerifyResult> {
  try {
    const response = await fetch('/api/admin/verify', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      cache: 'no-store',
    });

    const data = (await response.json().catch(() => ({}))) as {
      authorized?: boolean;
      code?: string;
      error?: string;
    };

    if (response.ok && data.authorized === true) {
      return { authorized: true };
    }

    if (response.status === 503) {
      return {
        authorized: false,
        code: data.code || 'admin_not_configured',
        error: mapAdminAuthError({ code: data.code || 'admin_not_configured' }),
      };
    }

    if (response.status === 429) {
      return {
        authorized: false,
        code: 'rate_limited',
        error: mapAdminAuthError({ code: 'rate_limited' }),
      };
    }

    if (response.status === 403) {
      return {
        authorized: false,
        code: data.code || 'admin_access_denied',
        error: mapAdminAuthError({ code: data.code || 'admin_access_denied' }),
      };
    }

    return {
      authorized: false,
      code: data.code || 'session_expired',
      error: mapAdminAuthError({ code: data.code || 'session_expired' }),
    };
  } catch {
    return {
      authorized: false,
      code: 'network_error',
      error: mapAdminAuthError({ code: 'network_error' }),
    };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(Boolean(auth));
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const verifySeqRef = useRef(0);
  const activeLoginRef = useRef(false);

  const forceSignOutAndReset = useCallback(async (message: string | null) => {
    setUser(null);
    setIsAuthorizedAdmin(false);
    setAuthError(message);
    clearQueryCache();
    if (auth?.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut failure while still clearing local state
      }
    }
  }, []);

  const verifyFirebaseUser = useCallback(
    async (
      firebaseUser: User,
      options?: { forceRefresh?: boolean; signOutOnFailure?: boolean }
    ): Promise<ServerVerifyResult> => {
      const seq = ++verifySeqRef.current;

      let idToken: string;
      try {
        idToken = await firebaseUser.getIdToken(Boolean(options?.forceRefresh));
      } catch (err) {
        const mapped = mapAdminAuthError(err);
        if (options?.signOutOnFailure !== false) {
          await forceSignOutAndReset(mapped);
        }
        return { authorized: false, error: mapped };
      }

      const result = await verifyIdTokenWithServer(idToken);
      if (seq !== verifySeqRef.current) {
        return { authorized: false };
      }

      if (result.authorized) {
        setUser(firebaseUser);
        setIsAuthorizedAdmin(true);
        setAuthError(null);
        return { authorized: true };
      }

      // Immediately revoke unauthorized or unconfigured sessions so no unauthorized
      // Firebase account stays signed in or accesses protected routes.
      if (options?.signOutOnFailure !== false) {
        await forceSignOutAndReset(result.error ?? 'Administrator access denied.');
      } else {
        setIsAuthorizedAdmin(false);
        setAuthError(result.error ?? 'Administrator access denied.');
      }

      return result;
    },
    [forceSignOutAndReset]
  );

  // Single lightweight Firebase Auth listener.
  // Public visitors with no active session resolve immediately with zero network requests.
  useEffect(() => {
    if (!auth) {
      setIsInitializing(false);
      setUser(null);
      setIsAuthorizedAdmin(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (activeLoginRef.current) {
        // loginAdmin() handles verification and state updates deterministically
        return;
      }

      if (!nextUser) {
        verifySeqRef.current += 1;
        setUser(null);
        setIsAuthorizedAdmin(false);
        setIsInitializing(false);
        return;
      }

      // Re-verify persisted session against server ADMIN_UID before unlocking protected routes
      setIsInitializing(true);
      void verifyFirebaseUser(nextUser, {
        forceRefresh: false,
        signOutOnFailure: true,
      }).finally(() => {
        setIsInitializing(false);
      });
    });

    return () => {
      unsubscribe();
    };
  }, [verifyFirebaseUser]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const loginAdmin = useCallback(
    async (rawEmail: string, rawPassword: string): Promise<AdminLoginResult> => {
      if (activeLoginRef.current) {
        return { ok: false };
      }

      const validated = validateAdminLoginInput(rawEmail, rawPassword);
      if (!validated.valid) {
        const firstError = validated.emailError || validated.passwordError;
        return { ok: false, error: firstError };
      }

      if (!auth || !isFirebaseConfigured) {
        const msg = mapAdminAuthError({ code: 'firebase_not_configured' });
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      activeLoginRef.current = true;
      setIsLoggingIn(true);
      setAuthError(null);

      try {
        // Session-based persistence managed by Firebase Auth SDK (survives page refresh
        // in the same browser session without manually storing tokens or passwords).
        await setPersistence(auth, browserSessionPersistence);

        const credential = await signInWithEmailAndPassword(
          auth,
          validated.email,
          validated.password
        );

        const verification = await verifyFirebaseUser(credential.user, {
          forceRefresh: true,
          signOutOnFailure: true,
        });

        if (!verification.authorized) {
          return {
            ok: false,
            error: verification.error || 'Administrator access denied.',
          };
        }

        return { ok: true };
      } catch (error) {
        const mapped = mapAdminAuthError(error);
        setUser(null);
        setIsAuthorizedAdmin(false);
        setAuthError(mapped);
        return { ok: false, error: mapped };
      } finally {
        activeLoginRef.current = false;
        setIsLoggingIn(false);
        setIsInitializing(false);
      }
    },
    [verifyFirebaseUser]
  );

  const logoutAdmin = useCallback(async () => {
    verifySeqRef.current += 1;
    await forceSignOutAndReset(null);
  }, [forceSignOutAndReset]);

  const verifyAdminSession = useCallback(
    async (forceRefresh = false): Promise<boolean> => {
      const currentUser = auth?.currentUser;
      if (!currentUser) {
        setUser(null);
        setIsAuthorizedAdmin(false);
        return false;
      }
      const result = await verifyFirebaseUser(currentUser, {
        forceRefresh,
        signOutOnFailure: true,
      });
      return result.authorized;
    },
    [verifyFirebaseUser]
  );

  const getAdminIdToken = useCallback(
    async (forceRefresh = false): Promise<string> => {
      const currentUser = auth?.currentUser;
      if (!currentUser || !isAuthorizedAdmin) {
        throw new Error('Your session has expired. Please sign in again.');
      }

      try {
        return await currentUser.getIdToken(forceRefresh);
      } catch (error) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code ?? '')
            : '';
        if (isSessionInvalidationCode(code)) {
          await forceSignOutAndReset('Your session has expired. Please sign in again.');
        }
        throw new Error(mapAdminAuthError(error));
      }
    },
    [forceSignOutAndReset, isAuthorizedAdmin]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isInitializing,
      isAuthorizedAdmin,
      isLoggingIn,
      authError,
      clearAuthError,
      loginAdmin,
      logoutAdmin,
      verifyAdminSession,
      getAdminIdToken,
    }),
    [
      user,
      isInitializing,
      isAuthorizedAdmin,
      isLoggingIn,
      authError,
      clearAuthError,
      loginAdmin,
      logoutAdmin,
      verifyAdminSession,
      getAdminIdToken,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAdminAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within an AuthProvider');
  }
  return ctx;
}
