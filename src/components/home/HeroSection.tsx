import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { Button } from '../ui/Button';
import { MediaContainer } from '../ui/MediaContainer';
import { PageContainer } from '../ui/PageContainer';

export function HeroSection() {
  const { settings } = useSiteSettings();
  const { brandName, heroTitle, tagline, heroSupportingText, heroPhoto } = settings;
  const displayTitle = heroTitle || brandName;

  return (
    <section aria-label="Introduction" className="relative bg-[#101010]">
      <div
        className={`relative md:flex md:items-end md:overflow-hidden ${
          heroPhoto
            ? 'md:h-[84vh] md:min-h-[580px] md:max-h-[820px]'
            : 'md:min-h-[480px] md:pt-28 md:border-b md:border-[#292929]/60'
        }`}
      >
        {/* Background / Hero Visual Layer */}
        {heroPhoto ? (
          <div className="relative w-full overflow-hidden md:absolute md:inset-0 md:h-full">
            <MediaContainer
              src={heroPhoto.secureUrl}
              alt={heroPhoto.altText || `${brandName} hero`}
              aspectClass="aspect-[4/3] min-h-[260px] max-h-[360px] md:aspect-auto md:h-full md:min-h-0 md:max-h-none w-full"
              width={1920}
              sizes="100vw"
              priority
              focalPoint={heroPhoto.focalPoint ?? 'center 44%'}
            />
            {/* Mobile soft top/bottom blends */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#101010]/75 to-transparent md:hidden"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#101010] to-transparent md:hidden"
              aria-hidden="true"
            />
            {/* Desktop & tablet editorial scrims */}
            <div
              className="pointer-events-none hidden md:block md:absolute md:inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/35 to-[#101010]/45"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none hidden md:block md:absolute md:inset-0 bg-gradient-to-r from-[#101010]/70 via-[#101010]/20 to-transparent"
              aria-hidden="true"
            />
          </div>
        ) : (
          <>
            <div
              className="h-24 w-full bg-[radial-gradient(ellipse_at_top_right,_rgba(230,76,54,0.14),_transparent_70%)] md:hidden"
              aria-hidden="true"
            />
            <div className="pointer-events-none hidden md:block md:absolute md:inset-0" aria-hidden="true">
              <div className="h-full w-full bg-[radial-gradient(ellipse_at_top_right,_rgba(230,76,54,0.14),_rgba(16,16,16,0.95)_60%),linear-gradient(180deg,#161616_0%,#101010_100%)]" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/35 to-[#101010]/45" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#101010]/70 via-[#101010]/20 to-transparent" />
            </div>
          </>
        )}

        {/* Single Semantic Editorial Copy Block */}
        <PageContainer
          className={`${heroPhoto ? '-mt-4' : 'pt-2'} relative z-10 pb-8 md:mt-0 md:pt-0 md:pb-14 lg:pb-16`}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl space-y-3 md:space-y-4"
          >
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#F5F3EC] leading-[1.02] md:text-5xl md:leading-[0.98] lg:text-7xl text-balance">
              {displayTitle}
            </h1>

            <div className="space-y-1 md:space-y-1.5">
              <p className="font-display text-lg font-semibold text-[#F5F3EC]/95 md:text-xl lg:text-2xl">
                {tagline}
              </p>
              <p className="text-sm text-[#A3A3A3] lg:text-base">
                {heroSupportingText}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 md:gap-3">
              <Button to="/feed" variant="primary" size="md">
                <span>Explore Memories</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/members" variant="secondary" size="md">
                Meet the Gang
              </Button>
            </div>
          </motion.div>
        </PageContainer>
      </div>
    </section>
  );
}
