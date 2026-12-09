import { useCallback, useEffect, useState } from 'react';
import { MemberCard } from '../components/cards/MemberCard';
import { DataErrorState } from '../components/ui/DataErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { PageContainer } from '../components/ui/PageContainer';
import { PageHeader } from '../components/ui/PageHeader';
import { MemberCardSkeleton } from '../components/ui/Skeletons';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { classifyDataError } from '../lib/firestoreErrors';
import { fetchActiveMembers } from '../services/membersService';
import type { AppDataError, Member } from '../types';
import { usePageSeo } from '../utils/seo';

export default function MembersPage() {
  const { settings } = useSiteSettings();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<AppDataError | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchActiveMembers();
      setMembers(data);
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
    title: `The Gang — ${settings.brandName}`,
    description:
      settings.gangSubtitle ||
      `Meet the friends behind ${settings.brandName} and browse their shared memories.`,
  });

  return (
    <div className="pb-14 md:pb-20">
      <PageHeader
        title="The Gang"
        subtitle={settings.gangSubtitle}
        meta={
          loading
            ? undefined
            : `${members.length} ${members.length === 1 ? 'member' : 'members'}`
        }
      />

      <div className="pt-6 md:pt-8">
        <PageContainer>
          {loading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
              {Array.from({ length: 8 }).map((_, idx) => (
                <MemberCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <DataErrorState error={error} onRetry={() => void load()} />
          ) : members.length === 0 ? (
            <EmptyState
              title="No members added yet"
              description="Active MEXICANA member profiles will appear here once published."
              actionLabel="Explore Feed"
              actionTo="/feed"
            />
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
              {members.map((member) => (
                <MemberCard key={member.id} member={member} />
              ))}
            </div>
          )}
        </PageContainer>
      </div>
    </div>
  );
}
