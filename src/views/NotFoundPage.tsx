import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { PageContainer } from '../components/ui/PageContainer';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { usePageSeo } from '../utils/seo';

export default function NotFoundPage() {
  const { settings } = useSiteSettings();

  usePageSeo({
    title: `Page Not Found — ${settings.brandName}`,
    description: `The requested page does not exist on ${settings.brandName}.`,
    robots: 'noindex, follow',
  });

  return (
    <section className="flex min-h-[72dvh] items-center pt-20 pb-16 md:pt-28">
      <PageContainer>
        <div className="mx-auto max-w-lg rounded-md border border-[#292929] bg-[#181818] p-6 sm:p-8">
          <p className="font-mono text-xs text-[#E64C36]">404 · Not Found</p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F3EC] sm:text-3xl">
            Page not found
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#A3A3A3]">
            The page you requested does not exist in the {settings.brandName}{' '}
            archive.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button to="/" variant="primary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Button>
            <Button to="/feed" variant="secondary" size="sm">
              Explore Feed
            </Button>
          </div>
        </div>
      </PageContainer>
    </section>
  );
}
