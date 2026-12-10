import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from '@/src/lib/router';
import { useAdminAuth } from '../../context/AuthContext';
import { sanitizeAdminRedirectPath } from '../../utils/adminAuth';

interface AdminRouteGuardProps {
  children?: ReactNode;
}

/**
 * Reusable administrator route guard.
 * - Never flashes protected content while authentication is initializing.
 * - Redirects unauthenticated or unauthorized visitors to /admin/login with a
 *   sanitized internal destination so post-login navigation stays safe.
 */
export function AdminRouteGuard({ children }: AdminRouteGuardProps) {
  const { user, isInitializing, isAuthorizedAdmin } = useAdminAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center bg-[#101010] px-4 text-[#F5F3EC]"
        role="status"
        aria-live="polite"
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2
            className="h-5 w-5 animate-spin text-[#E64C36]"
            aria-hidden="true"
          />
          <p className="text-xs tracking-wide text-[#A3A3A3]">
            Verifying administrator session...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !isAuthorizedAdmin) {
    const safeDestination = sanitizeAdminRedirectPath(location.pathname);
    const loginUrl =
      safeDestination && safeDestination !== '/admin'
        ? `/admin/login?from=${encodeURIComponent(safeDestination)}`
        : '/admin/login';
    return <Navigate to={loginUrl} replace />;
  }

  return <>{children}</>;
}
