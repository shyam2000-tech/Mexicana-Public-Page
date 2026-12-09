import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { classifyDataError } from '../../lib/firestoreErrors';
import { fetchActiveMembers } from '../../services/membersService';
import type { AppDataError, Member } from '../../types';
import { MemberCard } from '../cards/MemberCard';
import { DataErrorState } from '../ui/DataErrorState';
import { EmptyState } from '../ui/EmptyState';
import { PageContainer } from '../ui/PageContainer';
import { SectionHeading } from '../ui/SectionHeading';
import { MemberCardSkeleton } from '../ui/Skeletons';

export function GangPreviewSection() {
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

  return (
    <section
      aria-labelledby="the-gang-heading"
      className="border-t border-[#292929]/70 bg-[#141414] py-12 md:py-20"
    >
      <PageContainer>
        <SectionHeading
          headingId="the-gang-heading"
          title="The Gang"
          subtitle={settings.gangSubtitle}
          actionLabel="View All Members"
          actionTo="/members"
          className="mb-6 md:mb-8"
        />

        {loading ? (
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <MemberCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <DataErrorState error={error} onRetry={() => void load()} compact />
        ) : members.length === 0 ? (
          <EmptyState
            title="The Gang roster is coming soon"
            description="Active member profiles will appear here once added to MEXICANA."
            actionLabel="View Members Page"
            actionTo="/members"
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
          >
            {members.map((member) => (
              <MemberCard key={member.id} member={member} />
            ))}
          </motion.div>
        )}
      </PageContainer>
    </section>
  );
}
