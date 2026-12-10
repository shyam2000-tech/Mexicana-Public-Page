import { useEffect, useRef } from 'react';
import { ExternalLink, LogOut, X } from 'lucide-react';
import { Link, NavLink } from '@/src/lib/router';
import { ADMIN_NAV_ITEMS } from './AdminSidebar';

interface AdminMobileDrawerProps {
  open: boolean;
  onClose: () => void;
  brandName: string;
  adminEmail: string | null;
  onLogout: () => void;
  isLoggingOut: boolean;
}

export function AdminMobileDrawer({
  open,
  onClose,
  brandName,
  adminEmail,
  onLogout,
  isLoggingOut,
}: AdminMobileDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Administrator navigation menu"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-[#292929] bg-[#141414] [padding-bottom:env(safe-area-inset-bottom)]">
        <div className="flex h-14 items-center justify-between border-b border-[#292929] px-4">
          <Link
            to="/admin"
            onClick={onClose}
            className="inline-flex items-baseline font-display text-base font-extrabold tracking-[0.06em] text-[#F5F3EC]"
          >
            {brandName}
            <span className="text-[#E64C36]" aria-hidden="true">.</span>
          </Link>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Mobile admin sections">
          <ul className="space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#202020] text-[#F5F3EC]'
                          : 'text-[#A3A3A3] hover:bg-[#1A1A1A] hover:text-[#F5F3EC]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#E64C36]' : 'text-[#8A8A8A]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-[#292929] px-3 py-3">
          {adminEmail ? (
            <p className="mb-2 truncate px-3 text-xs text-[#8A8A8A]">{adminEmail}</p>
          ) : null}
          <Link
            to="/"
            onClick={onClose}
            className="flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm font-medium text-[#A3A3A3] transition-colors hover:bg-[#1A1A1A] hover:text-[#F5F3EC]"
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-[#8A8A8A]" aria-hidden="true" />
            <span>View Website</span>
          </Link>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-[#A3A3A3] transition-colors hover:bg-[#1A1A1A] hover:text-[#E64C36] disabled:opacity-50"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isLoggingOut ? 'Signing Out...' : 'Logout'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
