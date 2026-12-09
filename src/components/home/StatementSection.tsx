import { motion } from 'motion/react';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { MediaContainer } from '../ui/MediaContainer';
import { PageContainer } from '../ui/PageContainer';

export function StatementSection() {
  const { settings } = useSiteSettings();
  const { statementQuote, statementPhoto } = settings;

  return (
    <section
      aria-label="Friendship statement"
      className="border-t border-[#292929]/70 py-12 md:py-20"
    >
      <PageContainer>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818]"
        >
          {statementPhoto ? (
            <>
              <MediaContainer
                src={statementPhoto.secureUrl}
                alt={statementPhoto.altText || statementQuote}
                aspectClass="aspect-[4/3] sm:aspect-[16/9] md:aspect-[21/9]"
                width={1600}
                focalPoint={statementPhoto.focalPoint ?? 'center 52%'}
              />
              <div
                className="absolute inset-0 bg-[#101010]/62"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#101010]/85 via-transparent to-[#101010]/45"
                aria-hidden="true"
              />
            </>
          ) : (
            <div
              className="aspect-[4/3] sm:aspect-[16/9] md:aspect-[21/9] w-full bg-[radial-gradient(circle_at_center,_rgba(230,76,54,0.09),_#141414_65%)]"
              aria-hidden="true"
            />
          )}

          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center sm:p-10 md:p-14">
            <blockquote className="max-w-2xl font-display text-2xl font-bold leading-tight tracking-tight text-[#F5F3EC] sm:text-3xl md:text-4xl text-balance">
              &ldquo;{statementQuote}&rdquo;
            </blockquote>
            <span
              className="mt-4 h-[2px] w-10 bg-[#E64C36]"
              aria-hidden="true"
            />
          </div>
        </motion.div>
      </PageContainer>
    </section>
  );
}
