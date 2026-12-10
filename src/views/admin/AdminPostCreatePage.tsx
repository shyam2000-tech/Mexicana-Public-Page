import { useEffect, useState } from 'react';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminLoadingSkeleton,
  AdminPageHeader,
  FormError,
} from '../../components/admin/AdminUiPrimitives';
import { PostForm } from '../../components/admin/PostForm';
import { fetchAllAlbumsAdmin } from '../../services/albumsService';
import { fetchAllMembersAdmin } from '../../services/membersService';
import type { Album, Member } from '../../types';

export default function AdminPostCreatePage() {
  useAdminPageMeta('Create Post', [
    { label: 'Posts', to: '/admin/posts' },
    { label: 'Create Post' },
  ]);

  const [members, setMembers] = useState<Member[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchAllMembersAdmin(), fetchAllAlbumsAdmin()])
      .then(([m, a]) => {
        if (!active) return;
        setMembers(m);
        setAlbums(a);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load members and albums.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Create Post"
        subtitle="Upload photos or videos, tag the gang, and publish or save as a draft."
      />
      {error ? <FormError message={error} /> : null}
      {loading ? (
        <AdminLoadingSkeleton rows={4} />
      ) : (
        <PostForm mode="create" members={members} albums={albums} />
      )}
    </div>
  );
}
