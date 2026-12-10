import {
  createContext,
  useCallback,
  useContext,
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
  const [user, setUser] = useState<AdminUser | null>(null);
  const [isInitializing] = useState<boolean>(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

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
      try {
        const msg = mapAdminAuthError({ code: 'auth_not_configured' });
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
    setUser(null);
    setIsAuthorizedAdmin(false);
    setAuthError(null);
    clearQueryCache();
  }, []);

  const verifyAdminSession = useCallback(async (): Promise<boolean> => {
    setUser(null);
    setIsAuthorizedAdmin(false);
    return false;
  }, []);

  const getAdminIdToken = useCallback(async (): Promise<string> => {
    throw new Error('Administrator authentication is temporarily unavailable.');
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
