import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, LogOut, Menu, User } from 'lucide-react';
import { Link } from '@/src/lib/router';

export interface AdminBreadcrumb {
  label: string;
  to?: string;
}

interface AdminHeaderProps {
  title: string;
  breadcrumbs?: AdminBreadcrumb[];
  adminEmail: string | null;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}

export function AdminHeader({
  title,
  breadcrumbs,
  adminEmail,
  onOpenMobileMenu,
  onLogout,
  isLoggingOut,
}: AdminHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#292929] bg-[#101010]/95 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#292929] bg-[#181818] text-[#F5F3EC] transition-colors hover:bg-[#202020] focus-visible:outline-2 focus-visible:outline-[#E64C36] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 ? (
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-sm font-medium"
            >
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                    {idx > 0 ? (
                      <ChevronRight
                        className="h-3.5 w-3.5 shrink-0 text-[#525252]"
                        aria-hidden="true"
                      />
                    ) : null}
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="truncate text-[#A3A3A3] transition-colors hover:text-[#F5F3EC]"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="truncate font-display font-semibold text-[#F5F3EC]">
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          ) : (
            <span className="block truncate font-display text-sm font-semibold tracking-tight text-[#F5F3EC] sm:text-base">
              {title}
            </span>
          )}
        </div>
      </div>

      {/* Compact administrator account menu */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex h-9 items-center gap-2 rounded-md border border-[#292929] bg-[#181818] px-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#202020] focus-visible:outline-2 focus-visible:outline-[#E64C36]"
        >
          <User className="h-3.5 w-3.5 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
          <span className="hidden max-w-[180px] truncate sm:inline">
            {adminEmail || 'Administrator'}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[#8A8A8A] transition-transform ${
              menuOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className="absolute right-0 mt-1.5 w-56 rounded-md border border-[#292929] bg-[#181818] py-1 shadow-lg"
          >
            <div className="border-b border-[#292929] px-3 py-2">
              <p className="text-[11px] text-[#8A8A8A]">Signed in as</p>
              <p className="truncate text-xs font-medium text-[#F5F3EC]">
                {adminEmail || 'Administrator'}
              </p>
            </div>
            <Link
              to="/"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-xs text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#8A8A8A]" aria-hidden="true" />
              <span>View Public Website</span>
            </Link>
            <button
              type="button"
              role="menuitem"
              disabled={isLoggingOut}
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#E64C36] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isLoggingOut ? 'Signing Out...' : 'Logout'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
