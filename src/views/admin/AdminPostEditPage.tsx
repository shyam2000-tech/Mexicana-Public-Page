import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useParams } from '@/src/lib/router';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminLoadingSkeleton,
  AdminPageHeader,
  FormError,
} from '../../components/admin/AdminUiPrimitives';
import { PostForm } from '../../components/admin/PostForm';
import { Button } from '../../components/ui/Button';
import { fetchAllAlbumsAdmin } from '../../services/albumsService';
import { fetchAllMembersAdmin } from '../../services/membersService';
import { fetchPostByIdAdmin } from '../../services/postsService';
import type { Album, Member, Post } from '../../types';

export default function AdminPostEditPage() {
  const { postId = '' } = useParams();

  useAdminPageMeta('Edit Post', [
    { label: 'Posts', to: '/admin/posts' },
    { label: 'Edit Post' },
  ]);

  const [post, setPost] = useState<Post | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void Promise.all([
      fetchPostByIdAdmin(postId),
      fetchAllMembersAdmin(),
      fetchAllAlbumsAdmin(),
    ])
      .then(([loadedPost, m, a]) => {
        if (!active) return;
        setPost(loadedPost);
        setMembers(m);
        setAlbums(a);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load post details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [postId]);

  return (
    <div>
      <AdminPageHeader
        title="Edit Post"
        subtitle={
          post
            ? post.status === 'published'
              ? 'Published post — edits preserve the original publication date.'
              : 'Draft post — visible only to the administrator until published.'
            : undefined
        }
      />

      {error ? <FormError message={error} /> : null}

      {loading ? (
        <AdminLoadingSkeleton rows={4} />
      ) : !post ? (
        <div className="rounded-md border border-[#292929] bg-[#181818] px-5 py-10 text-center">
          <p className="text-sm font-medium text-[#F5F3EC]">Post not found</p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            This post may have been deleted or the URL identifier is invalid.
          </p>
          <div className="mt-4">
            <Button to="/admin/posts" variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Posts</span>
            </Button>
          </div>
        </div>
      ) : (
        <PostForm mode="edit" initialPost={post} members={members} albums={albums} />
      )}
    </div>
  );
}
