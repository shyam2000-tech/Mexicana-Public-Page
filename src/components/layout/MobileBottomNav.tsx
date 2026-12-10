import { useEffect, useState } from 'react';
import { Link, useLocation } from '@/src/lib/router';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  Home,
  Images,
  Layers,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useScrollLock } from '../../hooks/useScrollLock';
import {
  isMoreRouteActive,
  isRouteActive,
  MORE_SHEET_ITEMS,
} from '../../utils/navigation';

const PRIMARY_TABS = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Feed', path: '/feed', icon: Layers },
  { label: 'Gallery', path: '/gallery', icon: Images },
  { label: 'Members', path: '/members', icon: Users },
] as const;

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  useScrollLock(moreOpen);

  const moreActive = isMoreRouteActive(pathname);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  return (
    <>
      <AnimatePresence>
        {moreOpen ? (
          <div
            className="fixed inset-0 z-50 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="More navigation links"
          >
            <motion.button
              type="button"
              aria-label="Close menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMoreOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-[#292929] bg-[#181818] px-4 pt-3 pb-safe"
            >
              <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-[#383838]" />

              <div className="mb-2 flex items-center justify-between px-1">
                <span className="font-display text-sm font-semibold text-[#F5F3EC]">
                  Explore MEXICANA
                </span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close more menu"
                  className="flex h-10 w-10 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#242424] hover:text-[#F5F3EC]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Additional pages" className="divide-y divide-[#292929] pb-4">
                {MORE_SHEET_ITEMS.map((item) => {
                  const active = isRouteActive(pathname, item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setMoreOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className="flex min-h-[56px] items-center justify-between gap-3 px-1 py-3 transition-colors active:bg-[#202020]"
                    >
                      <div className="min-w-0">
                        <p
                          className={[
                            'text-sm font-semibold',
                            active ? 'text-[#E64C36]' : 'text-[#F5F3EC]',
                          ].join(' ')}
                        >
                          {item.label}
                        </p>
                        <p className="truncate text-xs text-[#A3A3A3]">
                          {item.description}
                        </p>
                      </div>
                      <ChevronRight
                        className={[
                          'h-4 w-4 shrink-0',
                          active ? 'text-[#E64C36]' : 'text-[#666666]',
                        ].join(' ')}
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </nav>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#292929] bg-[#101010]/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {PRIMARY_TABS.map(({ label, path, icon: Icon }) => {
            const active = isRouteActive(pathname, path);
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? 'page' : undefined}
                className={[
                  'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors duration-150',
                  active ? 'text-[#E64C36]' : 'text-[#A3A3A3] active:text-[#F5F3EC]',
                ].join(' ')}
              >
                {active ? (
                  <span
                    className="absolute top-0 h-[2px] w-7 bg-[#E64C36]"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                <span className="text-[10px] font-medium leading-none tracking-tight">
                  {label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className={[
              'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer',
              moreOpen || moreActive
                ? 'text-[#E64C36]'
                : 'text-[#A3A3A3] active:text-[#F5F3EC]',
            ].join(' ')}
          >
            {moreActive ? (
              <span
                className="absolute top-0 h-[2px] w-7 bg-[#E64C36]"
                aria-hidden="true"
              />
            ) : null}
            <Menu className="h-[19px] w-[19px]" strokeWidth={moreOpen || moreActive ? 2.2 : 1.8} aria-hidden="true" />
            <span className="text-[10px] font-medium leading-none tracking-tight">
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
