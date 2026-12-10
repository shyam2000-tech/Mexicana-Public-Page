import { useEffect, useState } from 'react';
import { Link, useLocation } from '@/src/lib/router';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { resolveMediaUrl } from '../../utils/media';

export function MobileHeader() {
  const { pathname } = useLocation();
  const { settings } = useSiteSettings();
  const [scrolled, setScrolled] = useState(false);
  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const solidHeader = scrolled || !isHome;

  return (
    <header
      className={[
        'fixed inset-x-0 top-0 z-40 md:hidden pt-safe transition-colors duration-200',
        solidHeader
          ? 'bg-[#101010]/95 backdrop-blur-md border-b border-[#292929]/80'
          : 'bg-gradient-to-b from-[#101010]/85 to-transparent border-b border-transparent',
      ].join(' ')}
    >
      <div className="flex h-12 items-center justify-between px-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 font-display text-base font-extrabold tracking-[0.07em] text-[#F5F3EC] whitespace-nowrap"
        >
          {settings.logo?.secureUrl ? (
            <img
              src={resolveMediaUrl(settings.logo.secureUrl, { width: 56, height: 56, crop: 'fill' })}
              alt=""
              aria-hidden="true"
              className="h-5 w-5 rounded-sm object-cover"
            />
          ) : null}
          <span>
            {settings.brandName}
            <span className="text-[#E64C36]" aria-hidden="true">.</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
