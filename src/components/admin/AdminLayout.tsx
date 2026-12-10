import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from '@/src/lib/router';
import { useAdminAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { usePageSeo } from '../../utils/seo';
import { AdminHeader, type AdminBreadcrumb } from './AdminHeader';
import { AdminMobileDrawer } from './AdminMobileDrawer';
import { AdminSidebar } from './AdminSidebar';

interface AdminHeaderState {
  title: string;
  breadcrumbs?: AdminBreadcrumb[];
}

interface AdminLayoutContextValue {
  setHeader: (header: AdminHeaderState) => void;
}

const AdminLayoutContext = createContext<AdminLayoutContextValue>({
  setHeader: () => {},
});

/**
 * Sets the active page title, document.title, and optional breadcrumb trail inside AdminLayout.
 */
export function useAdminPageMeta(title: string, breadcrumbs?: AdminBreadcrumb[]) {
  const { setHeader } = useContext(AdminLayoutContext);
  const { settings } = useSiteSettings();
  const breadcrumbKey = breadcrumbs ? JSON.stringify(breadcrumbs) : '';

  usePageSeo({
    title: `${title} — ${settings.brandName} Admin`,
    description: `Administrator management panel for ${settings.brandName}.`,
    robots: 'noindex, nofollow',
  });

  useEffect(() => {
    setHeader({ title, breadcrumbs });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, breadcrumbKey, setHeader]);
}

export function AdminLayout({ children }: { children?: ReactNode }) {
  const { user, logoutAdmin } = useAdminAuth();
  const { settings } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [headerState, setHeaderState] = useState<AdminHeaderState>({
    title: 'Dashboard',
  });

  // Close mobile drawer automatically on route navigation
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleSetHeader = useCallback((next: AdminHeaderState) => {
    setHeaderState(next);
  }, []);

  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logoutAdmin();
      navigate('/', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }, [isLoggingOut, logoutAdmin, navigate]);

  const ctxValue = useMemo(
    () => ({ setHeader: handleSetHeader }),
    [handleSetHeader]
  );

  return (
    <AdminLayoutContext.Provider value={ctxValue}>
      <div className="flex min-h-dvh bg-[#101010] text-[#F5F3EC]">
        <AdminSidebar
          brandName={settings.brandName}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onLogout={handleLogout}
          isLoggingOut={isLoggingOut}
        />

        <AdminMobileDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          brandName={settings.brandName}
          adminEmail={user?.email ?? null}
          onLogout={handleLogout}
          isLoggingOut={isLoggingOut}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <AdminHeader
            title={headerState.title}
            breadcrumbs={headerState.breadcrumbs}
            adminEmail={user?.email ?? null}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onLogout={handleLogout}
            isLoggingOut={isLoggingOut}
          />

          <main className="flex-1 overflow-x-clip px-4 py-6 [padding-bottom:max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-[1160px]">
              {children}
            </div>
          </main>
        </div>
      </div>
    </AdminLayoutContext.Provider>
  );
}
