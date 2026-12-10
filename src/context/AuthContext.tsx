'use client';

import { usePathname } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { clearQueryCache } from '../services/queryCache';
import {
  mapAdminAuthError,
  validateAdminLoginInput,
} from '../utils/adminAuth';

export interface AdminUser {
  uid: string;
  email: string | null;
}

export interface AdminLoginResult {
  ok: boolean;
  error?: string;
}

export interface AuthContextValue {
  user: AdminUser | null;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(isAdminRoute);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const verifyAdminSession = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/me', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      const data = (await response.json().catch(() => ({}))) as {
        authenticated?: boolean;
        code?: string;
        user?: AdminUser;
      };

      if (response.ok && data.authenticated && data.user) {
        setUser(data.user);
        setIsAuthorizedAdmin(true);
        setAuthError(null);
        return true;
      }

      setUser(null);
      setIsAuthorizedAdmin(false);
      if (data.code === 'session_expired') {
        setAuthError(mapAdminAuthError({ code: 'session_expired' }));
      }
      return false;
    } catch {
      setUser(null);
      setIsAuthorizedAdmin(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!isAdminRoute) {
      setIsInitializing(false);
      return;
    }
    let active = true;
    setIsInitializing(true);
    void verifyAdminSession().finally(() => {
      if (active) setIsInitializing(false);
    });
    return () => {
      active = false;
    };
  }, [isAdminRoute, verifyAdminSession]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const loginAdmin = useCallback(
    async (rawEmail: string, rawPassword: string): Promise<AdminLoginResult> => {
      const validated = validateAdminLoginInput(rawEmail, rawPassword);
      if (!validated.valid) {
        const firstError = validated.emailError || validated.passwordError;
        return { ok: false, error: firstError };
      }

      setIsLoggingIn(true);
      setAuthError(null);

      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          cache: 'no-store',
          body: JSON.stringify({
            email: validated.email,
            password: validated.password,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          error?: string;
          user?: AdminUser;
        };

        if (response.ok && data.ok && data.user) {
          setUser(data.user);
          setIsAuthorizedAdmin(true);
          setAuthError(null);
          return { ok: true };
        }

        const msg =
          data.error ||
          mapAdminAuthError({ code: data.code || 'invalid_credentials' });
        setUser(null);
        setIsAuthorizedAdmin(false);
        setAuthError(msg);
        return { ok: false, error: msg };
      } catch {
        const msg = mapAdminAuthError({ code: 'network_error' });
        setUser(null);
        setIsAuthorizedAdmin(false);
        setAuthError(msg);
        return { ok: false, error: msg };
      } finally {
        setIsLoggingIn(false);
      }
    },
    []
  );

  const logoutAdmin = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
      });
    } finally {
      setUser(null);
      setIsAuthorizedAdmin(false);
      setAuthError(null);
      clearQueryCache();
    }
  }, []);

  const getAdminIdToken = useCallback(async (): Promise<string> => {
    // Session authentication now uses HTTP-only cookies automatically sent by the browser.
    return '';
  }, []);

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
    throw new Error('useAdminAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
