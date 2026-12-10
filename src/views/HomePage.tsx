import { FeaturedAlbumsSection } from '../components/home/FeaturedAlbumsSection';
import { GangPreviewSection } from '../components/home/GangPreviewSection';
import { HeroSection } from '../components/home/HeroSection';
import { LatestMemoriesSection } from '../components/home/LatestMemoriesSection';
import { StatementSection } from '../components/home/StatementSection';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { usePageSeo } from '../utils/seo';

export default function HomePage() {
  const { settings } = useSiteSettings();

  usePageSeo({
    title: `${settings.brandName} — ${settings.tagline}`,
    description:
      settings.heroSupportingText ||
      `${settings.tagline} Explore photographs, videos, trips, albums, and unforgettable memories of ${settings.brandName}.`,
    ogImage: settings.heroPhoto?.secureUrl ?? null,
  });

  return (
    <>
      <HeroSection />
      <LatestMemoriesSection />
      <GangPreviewSection />
      <FeaturedAlbumsSection />
      <StatementSection />
    </>
  );
}
