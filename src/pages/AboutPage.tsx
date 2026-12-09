import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MemberCard } from '../components/cards/MemberCard';
import { Button } from '../components/ui/Button';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { MediaContainer } from '../components/ui/MediaContainer';
import { PageContainer } from '../components/ui/PageContainer';
import { SectionHeading } from '../components/ui/SectionHeading';
import { MemberCardSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchPublishedAlbums } from '../services/albumsService';
import { deriveArchiveStats } from '../services/derivations';
import { fetchActiveMembers } from '../services/membersService';
import { fetchMemoriesPosts } from '../services/postsService';
import type { Album, AppDataError, Member, Post } from '../types';
import { usePageSeo } from '../utils/seo';

export default function AboutPage() {
  const { settings } = useSiteSettings();
  const { aboutContent } = settings;

  const [members, setMembers] = useState<Member[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [activeMembers, publishedPosts, publishedAlbums] = await Promise.all([
        fetchActiveMembers(),
        fetchMemoriesPosts({ limitCount: 100 }),
        fetchPublishedAlbums(),
      ]);
      setMembers(activeMembers);
      setPosts(publishedPosts);
      setAlbums(publishedAlbums);
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePageSeo({
    title: `About Us — ${settings.brandName}`,
    description:
      aboutContent.intro ||
      `The story, people, and bond behind ${settings.brandName}. ${settings.tagline}`,
    ogImage: aboutContent.groupPhoto?.secureUrl ?? settings.heroPhoto?.secureUrl ?? null,
  });

  const stats = useMemo(
    () =>
      deriveArchiveStats({
        memberCount: members.length,
        posts,
        albumCount: albums.length,
      }),
    [members.length, posts, albums.length]
  );

  const previewMembers = useMemo(() => members.slice(0, 6), [members]);

  const statCards = [
    { label: 'Members', value: stats.members },
    { label: 'Memories', value: stats.memories },
    { label: 'Albums', value: stats.albums },
  ];

  return (
    <div className="pt-20 pb-16 md:pt-24 md:pb-24">
      <PageContainer>
        <div className="mx-auto max-w-5xl space-y-14 md:space-y-20">
          {/* Section 1 — Introduction */}
          <section aria-label="Introduction" className="space-y-6">
            {aboutContent.groupPhoto ? (
              <div className="relative overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818]">
                <MediaContainer
                  src={aboutContent.groupPhoto.secureUrl}
                  alt={aboutContent.groupPhoto.altText || `${settings.brandName} group`}
                  aspectClass="aspect-[16/10] sm:aspect-[16/9] max-h-[460px] w-full"
                  width={1600}
                  priority
                  focalPoint={aboutContent.groupPhoto.focalPoint ?? 'center 38%'}
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101010]/85 via-transparent to-transparent"
                  aria-hidden="true"
                />
              </div>
            ) : null}

            <div className="max-w-2xl space-y-2.5">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-5xl">
                {settings.brandName}
                <span className="text-[#E64C36]" aria-hidden="true">
                  .
                </span>
              </h1>
              <p className="font-display text-lg font-semibold text-[#F5F3EC]/90 sm:text-xl">
                {settings.tagline}
              </p>
              <p className="text-sm leading-relaxed text-[#A3A3A3] sm:text-[15px]">
                {aboutContent.intro}
              </p>
            </div>
          </section>

          {/* Section 2 — Our Story */}
          <section
            aria-labelledby="our-story-heading"
            className="grid grid-cols-1 gap-6 border-t border-[#292929]/70 pt-10 md:grid-cols-[220px_1fr] md:gap-10"
          >
            <div>
              <h2
                id="our-story-heading"
                className="font-display text-xl font-bold tracking-tight text-[#F5F3EC] sm:text-2xl"
              >
                {aboutContent.storyTitle}
              </h2>
            </div>

            <div className="space-y-4 text-sm leading-relaxed text-[#A3A3A3] sm:text-[15px]">
              {aboutContent.storyParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </section>

          {/* Section 3 — Our Bond (Minimal derived stats) */}
          <section
            aria-labelledby="our-bond-heading"
            className="border-t border-[#292929]/70 pt-10"
          >
            <h2
              id="our-bond-heading"
              className="mb-6 font-display text-xl font-bold tracking-tight text-[#F5F3EC] sm:text-2xl"
            >
              Our Bond
            </h2>

            {error ? (
              <DataErrorState error={error} onRetry={() => void load()} compact />
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:gap-6">
                {statCards.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-md border border-[#292929]/80 bg-[#141414] px-4 py-5 sm:px-6 sm:py-6"
                  >
                    <p className="font-display text-2xl font-extrabold text-[#F5F3EC] sm:text-4xl font-mono tabular-nums">
                      {loading ? '—' : stat.value}
                    </p>
                    <p className="mt-1 text-xs text-[#A3A3A3] sm:text-sm">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 4 — The People Behind MEXICANA */}
          <section
            aria-labelledby="people-behind-heading"
            className="border-t border-[#292929]/70 pt-10"
          >
            <SectionHeading
              headingId="people-behind-heading"
              title="The People Behind MEXICANA"
              subtitle={settings.gangSubtitle}
              actionLabel="Meet the Gang"
              actionTo="/members"
              className="mb-6"
            />

            {loading ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <MemberCardSkeleton key={idx} />
                ))}
              </div>
            ) : previewMembers.length === 0 ? (
              <EmptyState
                title="Member profiles coming soon"
                description="Active MEXICANA member profiles will appear here once published."
                actionLabel="View Members Page"
                actionTo="/members"
              />
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-6">
                {previewMembers.map((member) => (
                  <MemberCard key={member.id} member={member} />
                ))}
              </div>
            )}

            <div className="mt-6">
              <Button to="/members" variant="secondary" size="sm">
                <span>Meet the Gang</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </section>

          {/* Section 5 — Closing Statement */}
          <section
            aria-label="Closing statement"
            className="border-t border-[#292929]/70 pt-12 pb-4 text-center"
          >
            <p className="mx-auto max-w-2xl font-display text-2xl font-bold tracking-tight text-[#F5F3EC] sm:text-3xl text-balance">
              &ldquo;{aboutContent.closingStatement}&rdquo;
            </p>
            <span
              className="mx-auto mt-4 block h-[2px] w-10 bg-[#E64C36]"
              aria-hidden="true"
            />
          </section>
        </div>
      </PageContainer>
    </div>
  );
}
