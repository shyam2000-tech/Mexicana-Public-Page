import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  FolderPlus,
  Pencil,
  Plus,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminLoadingSkeleton,
  AdminMediaThumb,
  AdminPageHeader,
  FormError,
  StatusIndicator,
  SummaryCard,
} from '../../components/admin/AdminUiPrimitives';
import { Button } from '../../components/ui/Button';
import {
  fetchDashboardSummaryAdmin,
  type AdminDashboardSummary,
} from '../../services/postsService';
import { formatMemoryDate } from '../../utils/media';

export default function AdminDashboardPage() {
  useAdminPageMeta('Dashboard');

  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardSummaryAdmin();
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard counts from Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dashboard"
        subtitle="Manage posts, members, albums, and website content."
        actions={
          <>
            <Button to="/admin/posts/create" variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create Post</span>
            </Button>
          </>
        }
      />

      {error ? (
        <div className="space-y-3">
          <FormError message={error} />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadDashboard()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {/* Summary Counts */}
      {loading && !summary ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-md border border-[#292929] bg-[#181818]"
            />
          ))}
        </div>
      ) : summary ? (
        <section aria-label="Content summary">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <SummaryCard label="Total Posts" value={summary.totalPosts} to="/admin/posts" />
            <SummaryCard
              label="Published Posts"
              value={summary.publishedPosts}
              to="/admin/posts?status=published"
            />
            <SummaryCard
              label="Draft Posts"
              value={summary.draftPosts}
              to="/admin/posts?status=draft"
            />
            <SummaryCard label="Total Members" value={summary.totalMembers} to="/admin/members" />
            <SummaryCard label="Total Albums" value={summary.totalAlbums} to="/admin/albums" />
          </div>
        </section>
      ) : null}

      {/* Quick Actions */}
      <section aria-label="Quick actions">
        <h2 className="mb-3 font-display text-sm font-semibold text-[#F5F3EC]">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Link
            to="/admin/posts/create"
            className="flex min-h-[44px] items-center gap-2.5 rounded-md border border-[#292929] bg-[#181818] px-3.5 py-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020]"
          >
            <Plus className="h-4 w-4 shrink-0 text-[#E64C36]" aria-hidden="true" />
            <span>Create Post</span>
          </Link>
          <Link
            to="/admin/members?action=add"
            className="flex min-h-[44px] items-center gap-2.5 rounded-md border border-[#292929] bg-[#181818] px-3.5 py-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020]"
          >
            <UserPlus className="h-4 w-4 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
            <span>Add Member</span>
          </Link>
          <Link
            to="/admin/albums?action=create"
            className="flex min-h-[44px] items-center gap-2.5 rounded-md border border-[#292929] bg-[#181818] px-3.5 py-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020]"
          >
            <FolderPlus className="h-4 w-4 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
            <span>Create Album</span>
          </Link>
          <Link
            to="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-md border border-[#292929] bg-[#181818] px-3.5 py-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020]"
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
            <span>View Website</span>
          </Link>
        </div>
      </section>

      {/* Recent Posts */}
      <section aria-label="Recent posts">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#F5F3EC]">
            Recent Posts
          </h2>
          <Link
            to="/admin/posts"
            className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] transition-colors hover:text-[#F5F3EC]"
          >
            <span>All Posts</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading && !summary ? (
          <AdminLoadingSkeleton rows={4} />
        ) : summary && summary.recentPosts.length > 0 ? (
          <div className="divide-y divide-[#292929] rounded-md border border-[#292929] bg-[#181818]">
            {summary.recentPosts.map((post) => (
              <div
                key={post.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-[#1E1E1E]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AdminMediaThumb media={post.media[0]} sizeClass="h-11 w-11" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F5F3EC]">
                      {post.caption || 'Untitled memory'}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#8A8A8A]">
                      <StatusIndicator status={post.status} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatMemoryDate(post.updatedAt || post.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {post.media.length} {post.media.length === 1 ? 'media' : 'media'}
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  to={`/admin/posts/${post.id}/edit`}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#292929] bg-[#141414] px-3 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#A3A3A3]" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-[#292929] bg-[#181818] px-5 py-10 text-center">
            <p className="text-sm font-medium text-[#F5F3EC]">No posts created yet</p>
            <p className="mt-1 text-xs text-[#8A8A8A]">
              Upload your first MEXICANA photograph or video to begin building the archive.
            </p>
            <div className="mt-4">
              <Button to="/admin/posts/create" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create First Post</span>
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
