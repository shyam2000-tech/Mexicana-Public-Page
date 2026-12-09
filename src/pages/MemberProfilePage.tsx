import { useCallback, useEffect, useMemo, useState } from 'react';
import { Cake, ExternalLink } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { AlbumCard } from '../components/cards/AlbumCard';
import { PostCard } from '../components/cards/PostCard';
import { MediaGrid } from '../components/media/MediaGrid';
import { BackNavigation } from '../components/ui/BackNavigation';
import { Button } from '../components/ui/Button';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { MediaContainer } from '../components/ui/MediaContainer';
import { PageContainer } from '../components/ui/PageContainer';
import { SectionHeading } from '../components/ui/SectionHeading';
import { MediaSkeleton, PostCardSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import {
  enrichAlbumsWithPosts,
  fetchPublishedAlbums,
} from '../services/albumsService';
import { deriveMemberMemoriesFromPosts } from '../services/derivations';
import { fetchMemberByIdOrSlug } from '../services/membersService';
import { fetchPostsByMember } from '../services/postsService';
import type { Album, AppDataError, Member, Post } from '../types';
import { isValidHttpUrl } from '../utils/adminHelpers';
import { formatBirthday, getInitials } from '../utils/media';
import { usePageSeo } from '../utils/seo';

type MemberTab = 'posts' | 'photos' | 'videos';

export default function MemberProfilePage() {
  const { memberId = '' } = useParams();
  const { settings } = useSiteSettings();
  const [activeTab, setActiveTab] = useState<MemberTab>('posts');

  const [member, setMember] = useState<Member | null>(null);
  const [memberPosts, setMemberPosts] = useState<Post[]>([]);
  const [publishedAlbums, setPublishedAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setMember(null);
    setMemberPosts([]);
    setActiveTab('posts');

    try {
      const foundMember = await fetchMemberByIdOrSlug(memberId);
      setMember(foundMember);

      if (foundMember) {
        const [posts, albums] = await Promise.all([
          fetchPostsByMember(foundMember.id, 50),
          fetchPublishedAlbums(),
        ]);
        setMemberPosts(posts);
        setPublishedAlbums(enrichAlbumsWithPosts(albums, posts));
      }
    } catch (err) {
      setError(classifyDataError(err));
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  const memories = useMemo(
    () =>
      member ? deriveMemberMemoriesFromPosts(memberPosts, publishedAlbums) : null,
    [member, memberPosts, publishedAlbums]
  );

  usePageSeo({
    title: loading
      ? `Loading Member — ${settings.brandName}`
      : member
      ? `${member.fullName} — ${settings.brandName}`
      : `Member Not Found — ${settings.brandName}`,
    description: member
      ? member.shortBio || `Explore ${member.fullName}'s profile and tagged memories with ${settings.brandName}.`
      : `Member profile on ${settings.brandName}.`,
    robots: !loading && !member ? 'noindex, follow' : 'index, follow',
    ogImage: member?.avatar?.deliveryType === 'upload' ? member.avatar.secureUrl : null,
  });

  if (loading) {
    return (
      <div className="pt-20 pb-16 md:pt-24 md:pb-24">
        <PageContainer>
          <div className="mb-6 h-5 w-32 animate-pulse rounded bg-[#181818]" />
          <div className="grid grid-cols-1 gap-6 border-b border-[#292929]/70 pb-8 md:grid-cols-[200px_1fr] md:gap-8">
            <MediaSkeleton aspectClass="aspect-[3/4] w-36 sm:w-44 md:w-full" />
            <div className="space-y-3 py-2">
              <div className="h-8 w-56 animate-pulse rounded bg-[#181818]" />
              <div className="h-4 w-32 animate-pulse rounded bg-[#181818]" />
              <div className="h-4 w-full max-w-xl animate-pulse rounded bg-[#181818]" />
            </div>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <PostCardSkeleton />
            <PostCardSkeleton />
            <PostCardSkeleton />
          </div>
        </PageContainer>
      </div>
    );
  }

  if (error) {
    return (
      <section className="flex min-h-[70dvh] items-center pt-20 pb-16 md:pt-28">
        <PageContainer>
          <div className="mx-auto max-w-lg">
            <DataErrorState error={error} onRetry={() => void load()} />
          </div>
        </PageContainer>
      </section>
    );
  }

  if (!member || !memories) {
    return (
      <section className="flex min-h-[70dvh] items-center pt-20 pb-16 md:pt-28">
        <PageContainer>
          <div className="mx-auto max-w-lg rounded-md border border-[#292929] bg-[#181818] p-6 sm:p-8">
            <p className="font-mono text-xs text-[#E64C36]">404 · Not Found</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[#F5F3EC]">
              Member not found
            </h1>
            <p className="mt-2 text-sm text-[#A3A3A3]">
              We could not find this gang member profile in the archive.
            </p>
            <div className="mt-6">
              <Button to="/members" variant="primary" size="sm">
                Back to The Gang
              </Button>
            </div>
          </div>
        </PageContainer>
      </section>
    );
  }

  const birthdayText =
    member.showBirthday && member.birthday
      ? formatBirthday(member.birthday)
      : '';
  const initials = getInitials(member.fullName);

  const tabs: Array<{ key: MemberTab; label: string; count: number }> = [
    { key: 'posts', label: 'Tagged Posts', count: memories.posts.length },
    { key: 'photos', label: 'Photos', count: memories.photos.length },
    { key: 'videos', label: 'Videos', count: memories.videos.length },
  ];

  return (
    <div className="pt-20 pb-16 md:pt-24 md:pb-24">
      <PageContainer>
        <div className="mb-6">
          <BackNavigation to="/members" label="Back to The Gang" />
        </div>

        {/* Profile Header */}
        <section
          aria-label="Member profile"
          className="grid grid-cols-1 gap-6 border-b border-[#292929]/70 pb-8 md:grid-cols-[200px_1fr] md:items-center md:gap-8 md:pb-10"
        >
          {/* Compact Editorial Portrait */}
          <div className="w-36 sm:w-44 md:w-full">
            <div className="overflow-hidden rounded-md border border-[#292929] bg-[#181818]">
              {member.avatar ? (
                <MediaContainer
                  src={member.avatar.secureUrl}
                  alt={member.fullName}
                  aspectClass="aspect-[3/4]"
                  width={600}
                  priority
                  focalPoint={member.avatar.focalPoint ?? 'center 25%'}
                />
              ) : (
                <div
                  className={`relative aspect-[3/4] w-full bg-gradient-to-b ${member.placeholderTone}`}
                  role="img"
                  aria-label={`Portrait monogram for ${member.fullName}`}
                >
                  <div
                    className="absolute inset-2.5 border border-[#F5F3EC]/[0.06]"
                    aria-hidden="true"
                  />
                  <span className="absolute top-2.5 left-2.5 font-mono text-[10px] text-[#A3A3A3]/75 tabular-nums">
                    {member.placeholderNumber}
                  </span>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="font-display text-3xl font-bold text-[#F5F3EC]/85">
                      {initials}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Member Details */}
          <div className="min-w-0 space-y-3">
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-4xl">
                {member.fullName}
              </h1>
              {member.nickname ? (
                <p className="mt-0.5 text-sm font-medium text-[#E64C36]">
                  {member.nickname}
                </p>
              ) : null}
            </div>

            {member.shortBio ? (
              <p className="max-w-2xl text-sm leading-relaxed text-[#A3A3A3] sm:text-[15px]">
                {member.shortBio}
              </p>
            ) : null}

            {/* Optional Metadata & Socials */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-[#A3A3A3]">
              <span className="font-mono tabular-nums">
                {memories.posts.length}{' '}
                {memories.posts.length === 1 ? 'memory' : 'memories'}
              </span>

              {birthdayText ? (
                <>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Cake className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{birthdayText}</span>
                  </span>
                </>
              ) : null}

              {member.socialLinks &&
              member.socialLinks.filter((s) => isValidHttpUrl(s.url)).length > 0 ? (
                <>
                  <span aria-hidden="true" className="text-[#525252]">
                    ·
                  </span>
                  <div className="flex items-center gap-3">
                    {member.socialLinks
                      .filter((social) => isValidHttpUrl(social.url))
                      .map((social) => (
                        <a
                          key={social.label}
                          href={social.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#F5F3EC]/85 transition-colors hover:text-[#E64C36]"
                        >
                          <span>{social.label}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </section>

        {/* Member Memories Tabs */}
        <section aria-label="Member memories" className="pt-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Member memory sections"
              className="no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-[#292929] bg-[#181818] p-1"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.key)}
                    className={[
                      'inline-flex min-h-[36px] items-center gap-1.5 rounded px-3 py-1.5 text-xs sm:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      active
                        ? 'bg-[#E64C36] text-[#F5F3EC]'
                        : 'text-[#A3A3A3] hover:text-[#F5F3EC] hover:bg-[#202020]',
                    ].join(' ')}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-[#F5F3EC]/90' : 'text-[#737373]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'posts' ? (
            memories.posts.length === 0 ? (
              <EmptyState
                title="No tagged posts yet"
                description={`Memories featuring ${member.fullName} will appear here once published.`}
                actionLabel="Browse Feed"
                actionTo="/feed"
              />
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {memories.posts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            )
          ) : null}

          {activeTab === 'photos' ? (
            memories.photos.length === 0 ? (
              <EmptyState
                title="No tagged photos yet"
                description={`Photographs featuring ${member.fullName} will appear here automatically.`}
              />
            ) : (
              <MediaGrid items={memories.photos} denseDesktop={false} />
            )
          ) : null}

          {activeTab === 'videos' ? (
            memories.videos.length === 0 ? (
              <EmptyState
                title="No tagged videos yet"
                description={`Videos featuring ${member.fullName} will appear here automatically.`}
              />
            ) : (
              <MediaGrid items={memories.videos} denseDesktop={false} />
            )
          ) : null}
        </section>

        {/* Associated Albums */}
        {memories.albums.length > 0 ? (
          <section
            aria-labelledby="member-albums-heading"
            className="mt-14 border-t border-[#292929]/70 pt-10"
          >
            <SectionHeading
              headingId="member-albums-heading"
              title="Featured in Albums"
              actionLabel="All Albums"
              actionTo="/albums"
              className="mb-6"
            />
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
              {memories.albums.map((album) => (
                <AlbumCard key={album.id} album={album} />
              ))}
            </div>
          </section>
        ) : null}
      </PageContainer>
    </div>
  );
}
