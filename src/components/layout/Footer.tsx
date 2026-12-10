import { Link } from '@/src/lib/router';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { isValidHttpUrl } from '../../utils/adminHelpers';
import { resolveMediaUrl } from '../../utils/media';
import { DESKTOP_NAV_ITEMS } from '../../utils/navigation';
import { PageContainer } from '../ui/PageContainer';

export function Footer() {
  const { settings } = useSiteSettings();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[#292929] bg-[#101010] pt-12 pb-24 md:py-14">
      <PageContainer>
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          {/* Brand block */}
          <div className="space-y-2 max-w-sm">
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-[0.06em] text-[#F5F3EC]"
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
            <p className="text-sm font-medium text-[#F5F3EC]/85">
              {settings.tagline}
            </p>
            <p className="text-xs leading-relaxed text-[#A3A3A3]">
              {settings.footerNote}
            </p>
          </div>

          {/* Navigation & Social */}
          <div className="flex flex-col gap-6 sm:flex-row sm:gap-12">
            <nav aria-label="Footer navigation" className="space-y-2.5">
              <p className="text-xs font-medium text-[#737373]">Explore</p>
              <ul className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-2">
                {DESKTOP_NAV_ITEMS.map((item) => (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      className="text-sm text-[#A3A3A3] transition-colors hover:text-[#F5F3EC] whitespace-nowrap"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {settings.socialLinks.filter((s) => isValidHttpUrl(s.url)).length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#737373]">Follow</p>
                <ul className="flex flex-row gap-5 sm:flex-col sm:gap-2">
                  {settings.socialLinks
                    .filter((social) => isValidHttpUrl(social.url))
                    .map((social) => (
                      <li key={social.label}>
                        <a
                          href={social.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-[#A3A3A3] transition-colors hover:text-[#F5F3EC]"
                        >
                          {social.label}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>

        {/* Bottom bar with discreet Admin Login */}
        <div className="mt-10 flex flex-col gap-3 border-t border-[#292929]/70 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#737373] font-mono tabular-nums">
            © {year} {settings.brandName}.
          </p>

          <Link
            to="/admin/login"
            className="w-fit text-xs text-[#666666] transition-colors hover:text-[#A3A3A3]"
          >
            Admin Login
          </Link>
        </div>
      </PageContainer>
    </footer>
  );
}
