import { useEffect, useState } from 'react';
import { Link, useLocation } from '@/src/lib/router';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { resolveMediaUrl } from '../../utils/media';
import { DESKTOP_NAV_ITEMS, isRouteActive } from '../../utils/navigation';
import { PageContainer } from '../ui/PageContainer';

export function DesktopNav() {
  const { pathname } = useLocation();
  const { settings } = useSiteSettings();
  const [scrolled, setScrolled] = useState(false);
  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const solidHeader = scrolled || !isHome;

  return (
    <header
      className={[
        'fixed inset-x-0 top-0 z-40 hidden md:block transition-colors duration-200',
        solidHeader
          ? 'bg-[#101010]/95 backdrop-blur-md border-b border-[#292929]/80'
          : 'bg-gradient-to-b from-[#101010]/85 via-[#101010]/35 to-transparent border-b border-transparent',
      ].join(' ')}
    >
      <PageContainer>
        <div className="grid h-16 grid-cols-[auto_1fr_auto] items-center gap-6">
          {/* Left: MEXICANA Wordmark (+ optional logo) */}
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-[0.06em] text-[#F5F3EC] whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90"
          >
            {settings.logo?.secureUrl ? (
              <img
                src={resolveMediaUrl(settings.logo.secureUrl, { width: 64, height: 64, crop: 'fill' })}
                alt=""
                aria-hidden="true"
                className="h-6 w-6 rounded-sm object-cover"
              />
            ) : null}
            <span>
              {settings.brandName}
              <span className="text-[#E64C36]" aria-hidden="true">.</span>
            </span>
          </Link>

          {/* Center: Clean single-line navigation links */}
          <nav aria-label="Primary navigation" className="flex items-center justify-center">
            <ul className="flex items-center gap-5 lg:gap-7">
              {DESKTOP_NAV_ITEMS.map((item) => {
                const active = isRouteActive(pathname, item.path);
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'relative inline-flex py-1.5 text-[13px] lg:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0',
                        active
                          ? 'text-[#F5F3EC]'
                          : 'text-[#A3A3A3] hover:text-[#F5F3EC]',
                      ].join(' ')}
                    >
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={[
                          'absolute inset-x-0 -bottom-0.5 h-[2px] bg-[#E64C36] transition-transform duration-200 origin-left',
                          active ? 'scale-x-100' : 'scale-x-0',
                        ].join(' ')}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Right: Intentionally minimal to keep visual focus on content */}
          <div className="w-[104px] shrink-0" aria-hidden="true" />
        </div>
      </PageContainer>
    </header>
  );
}
