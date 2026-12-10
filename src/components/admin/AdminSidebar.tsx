import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileImage,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
} from 'lucide-react';
import { Link, NavLink } from '@/src/lib/router';

export interface AdminNavItem {
  label: string;
  to: string;
  end?: boolean;
  icon: typeof LayoutDashboard;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { label: 'Dashboard', to: '/admin', end: true, icon: LayoutDashboard },
  { label: 'Posts', to: '/admin/posts', icon: FileImage },
  { label: 'Members', to: '/admin/members', icon: Users },
  { label: 'Albums', to: '/admin/albums', icon: FolderOpen },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

interface AdminSidebarProps {
  brandName: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}

export function AdminSidebar({
  brandName,
  collapsed,
  onToggleCollapse,
  onLogout,
  isLoggingOut,
}: AdminSidebarProps) {
  return (
    <aside
      aria-label="Administrator navigation"
      className={`hidden shrink-0 flex-col border-r border-[#292929] bg-[#141414] lg:flex ${
        collapsed ? 'w-[68px]' : 'w-[224px]'
      } transition-[width] duration-150`}
    >
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between border-b border-[#292929] px-4">
        <Link
          to="/admin"
          className="inline-flex min-w-0 items-baseline font-display text-base font-extrabold tracking-[0.06em] text-[#F5F3EC] whitespace-nowrap"
          aria-label={`${brandName} Admin Dashboard`}
        >
          {collapsed ? (
            <>
              {brandName.charAt(0)}
              <span className="text-[#E64C36]" aria-hidden="true">.</span>
            </>
          ) : (
            <>
              <span className="truncate">{brandName}</span>
              <span className="text-[#E64C36]" aria-hidden="true">.</span>
            </>
          )}
        </Link>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8A8A8A] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] focus-visible:outline-2 focus-visible:outline-[#E64C36]"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3" aria-label="Admin sections">
        <ul className="space-y-0.5">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `group relative flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#202020] text-[#F5F3EC]'
                        : 'text-[#A3A3A3] hover:bg-[#1A1A1A] hover:text-[#F5F3EC]'
                    } ${collapsed ? 'justify-center px-0' : ''}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-[#E64C36]' : 'text-[#8A8A8A] group-hover:text-[#F5F3EC]'
                        }`}
                        aria-hidden="true"
                      />
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom utility links */}
      <div className="space-y-0.5 border-t border-[#292929] px-2.5 py-3">
        <Link
          to="/"
          title={collapsed ? 'View Website' : undefined}
          className={`flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-[#A3A3A3] transition-colors hover:bg-[#1A1A1A] hover:text-[#F5F3EC] whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-[#8A8A8A]" aria-hidden="true" />
          {!collapsed ? <span>View Website</span> : null}
        </Link>

        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          title={collapsed ? 'Logout' : undefined}
          className={`flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-[#A3A3A3] transition-colors hover:bg-[#1A1A1A] hover:text-[#E64C36] disabled:opacity-50 whitespace-nowrap ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed ? <span>{isLoggingOut ? 'Signing Out...' : 'Logout'}</span> : null}
        </button>
      </div>
    </aside>
  );
}
