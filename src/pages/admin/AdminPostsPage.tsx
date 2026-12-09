import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminPreviewModal,
  type AdminPreviewTarget,
} from '../../components/admin/AdminPreviewModal';
import {
  AdminLoadingSkeleton,
  AdminMediaThumb,
  AdminPageHeader,
  FormError,
  StatusIndicator,
} from '../../components/admin/AdminUiPrimitives';
import { ConfirmationDialog } from '../../components/admin/ConfirmationDialog';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import { fetchAllAlbumsAdmin } from '../../services/albumsService';
import { fetchAllMembersAdmin } from '../../services/membersService';
import {
  deletePostWithCleanupAdmin,
  fetchAllPostsAdmin,
  publishPostQuickAdmin,
  retryCloudinaryCleanupsAdmin,
  unpublishPostAdmin,
  type CleanupFailure,
} from '../../services/postsService';
import type { Album, Member, Post, PublicationStatus } from '../../types';
import { filterAndSortAdminPosts } from '../../utils/adminHelpers';
import { formatMemoryDate } from '../../utils/media';

const PAGE_SIZE = 12;

export default function AdminPostsPage() {
  useAdminPageMeta('Posts');

  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const initialStatusParam = searchParams.get('status');
  const [posts, setPosts] = useState<Post[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PublicationStatus>(
    initialStatusParam === 'published' || initialStatusParam === 'draft'
      ? initialStatusParam
      : 'all'
  );
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');
  const [albumFilter, setAlbumFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'memoryDate' | 'publishedAt'>('updatedAt');
  const [page, setPage] = useState(1);

  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failedCleanups, setFailedCleanups] = useState<CleanupFailure[]>([]);
  const [retryingCleanup, setRetryingCleanup] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allPosts, allAlbums, allMembers] = await Promise.all([
        fetchAllPostsAdmin(),
        fetchAllAlbumsAdmin(),
        fetchAllMembersAdmin(),
      ]);
      setPosts(allPosts);
      setAlbums(allAlbums);
      setMembers(allMembers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load posts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const albumsById = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );
  const membersById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const filteredPosts = useMemo(
    () =>
      filterAndSortAdminPosts(posts, {
        search,
        status: statusFilter,
        mediaType: mediaFilter,
        albumId: albumFilter,
        sortBy,
        sortDir: 'desc',
      }),
    [posts, search, statusFilter, mediaFilter, albumFilter, sortBy]
  );

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagePosts = filteredPosts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, mediaFilter, albumFilter, sortBy]);

  const handleTogglePublish = async (post: Post) => {
    if (busyPostId) return;
    setBusyPostId(post.id);
    try {
      if (post.status === 'draft') {
        await publishPostQuickAdmin(post);
        syncPublicWebsiteCache(['posts', 'albums']);
        showToast('Post published.', 'success');
      } else {
        await unpublishPostAdmin(post.id);
        syncPublicWebsiteCache(['posts', 'albums']);
        showToast('Post moved to drafts.', 'info');
      }
      await loadData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update publication status.',
        'error'
      );
    } finally {
      setBusyPostId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deletePostWithCleanupAdmin(deleteTarget);
      syncPublicWebsiteCache(['posts', 'albums']);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);

      if (result.failedCleanups.length > 0) {
        setFailedCleanups((prev) => [...prev, ...result.failedCleanups]);
        showToast(
          `Post deleted from Firestore, but ${result.failedCleanups.length} Cloudinary asset(s) need cleanup retry.`,
          'error',
          4800
        );
      } else {
        showToast('Post and unused media deleted.', 'success');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete post.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleRetryCleanups = async () => {
    if (retryingCleanup || failedCleanups.length === 0) return;
    setRetryingCleanup(true);
    try {
      const { remainingFailures, resolvedCount } =
        await retryCloudinaryCleanupsAdmin(failedCleanups);
      setFailedCleanups(remainingFailures);
      if (remainingFailures.length === 0) {
        showToast(`Cleaned up ${resolvedCount} Cloudinary asset(s).`, 'success');
      } else {
        showToast(
          `${remainingFailures.length} asset(s) still failed cleanup. Please try again later.`,
          'error'
        );
      }
    } finally {
      setRetryingCleanup(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Posts"
        countLabel={`${posts.length} ${posts.length === 1 ? 'post' : 'posts'}`}
        actions={
          <Button to="/admin/posts/create" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Post</span>
          </Button>
        }
      />

      {failedCleanups.length > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E64C36]/45 bg-[#E64C36]/10 px-4 py-3 text-xs text-[#F5F3EC]"
        >
          <span>
            {failedCleanups.length} Cloudinary media asset(s) from deleted posts could not be removed automatically.
          </span>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={retryingCleanup}
            onClick={() => void handleRetryCleanups()}
          >
            {retryingCleanup ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Retry Cleanup</span>
          </Button>
        </div>
      ) : null}

      {/* Search & Filters */}
      <div className="space-y-3 rounded-md border border-[#292929] bg-[#181818] p-3.5">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#737373]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search posts by caption or location..."
              aria-label="Search posts by caption"
              className="h-10 w-full rounded-md border border-[#292929] bg-[#101010] pr-3 pl-9 text-sm text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by album"
              value={albumFilter}
              onChange={(e) => setAlbumFilter(e.target.value)}
              className="h-10 rounded-md border border-[#292929] bg-[#101010] px-2.5 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
            >
              <option value="all">All Albums</option>
              <option value="unassigned">No Album</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort posts by date"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'updatedAt' | 'memoryDate' | 'publishedAt')
              }
              className="h-10 rounded-md border border-[#292929] bg-[#101010] px-2.5 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
            >
              <option value="updatedAt">Sort: Last Updated</option>
              <option value="memoryDate">Sort: Memory Date</option>
              <option value="publishedAt">Sort: Published Date</option>
            </select>
          </div>
        </div>

        {/* Status & Media filter tabs */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#262626] pt-2.5">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Status filter">
            {(
              [
                { value: 'all', label: 'All Posts' },
                { value: 'published', label: 'Published' },
                { value: 'draft', label: 'Drafts' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === opt.value
                    ? 'bg-[#E64C36] text-[#F5F3EC]'
                    : 'bg-[#101010] text-[#A3A3A3] hover:text-[#F5F3EC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="hidden h-4 w-px bg-[#292929] sm:inline-block" aria-hidden="true" />

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Media type filter">
            {(
              [
                { value: 'all', label: 'All Media' },
                { value: 'image', label: 'Photos' },
                { value: 'video', label: 'Videos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setMediaFilter(opt.value)}
                className={`h-8 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mediaFilter === opt.value
                    ? 'bg-[#292929] text-[#F5F3EC]'
                    : 'bg-[#101010] text-[#A3A3A3] hover:text-[#F5F3EC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <div className="space-y-3">
          <FormError message={error} />
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : null}

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-md border border-[#292929] bg-[#181818] px-5 py-12 text-center">
          <p className="text-sm font-medium text-[#F5F3EC]">
            {posts.length === 0 ? 'No posts yet' : 'No matching posts found'}
          </p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            {posts.length === 0
              ? 'Create your first MEXICANA post to share photos or videos.'
              : 'Try adjusting your search or filter selections.'}
          </p>
          {posts.length === 0 ? (
            <div className="mt-4">
              <Button to="/admin/posts/create" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Create Post</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Compact Table */}
          <div className="hidden overflow-hidden rounded-md border border-[#292929] bg-[#181818] md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#292929] bg-[#141414] text-[11px] font-medium text-[#8A8A8A]">
                  <th className="px-3.5 py-2.5">Post</th>
                  <th className="px-3 py-2.5">Media</th>
                  <th className="px-3 py-2.5">Album</th>
                  <th className="px-3 py-2.5">Memory Date</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Updated</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626] text-xs">
                {pagePosts.map((post) => {
                  const album = post.albumId ? albumsById.get(post.albumId) : null;
                  const isBusy = busyPostId === post.id;
                  return (
                    <tr key={post.id} className="transition-colors hover:bg-[#1E1E1E]">
                      <td className="max-w-[280px] px-3.5 py-2.5">
                        <div className="flex items-center gap-3">
                          <AdminMediaThumb media={post.media[0]} sizeClass="h-11 w-11" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#F5F3EC]">
                              {post.caption || 'Untitled memory'}
                            </p>
                            {post.location ? (
                              <p className="truncate text-[11px] text-[#8A8A8A]">
                                {post.location}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[#A3A3A3] tabular-nums whitespace-nowrap">
                        {post.photoCount > 0 ? `${post.photoCount}P` : ''}
                        {post.photoCount > 0 && post.videoCount > 0 ? ' · ' : ''}
                        {post.videoCount > 0 ? `${post.videoCount}V` : ''}
                        {post.media.length === 0 ? '0' : ''}
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-2.5 text-[#A3A3A3]">
                        {album ? album.title : '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[#A3A3A3] tabular-nums whitespace-nowrap">
                        {formatMemoryDate(post.memoryDate)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusIndicator status={post.status} />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[#8A8A8A] tabular-nums whitespace-nowrap">
                        {formatMemoryDate(post.updatedAt)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {post.status === 'published' ? (
                            <Link
                              to={`/feed/${post.id}`}
                              title="View public post"
                              aria-label="View public post"
                              className="flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#262626] hover:text-[#F5F3EC]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              title="Preview draft (Admin only)"
                              aria-label="Preview draft"
                              onClick={() =>
                                setPreviewTarget({
                                  kind: 'post',
                                  post,
                                  membersById,
                                  albumsById,
                                })
                              }
                              className="flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#262626] hover:text-[#F5F3EC]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          <Link
                            to={`/admin/posts/${post.id}/edit`}
                            title="Edit post"
                            aria-label="Edit post"
                            className="flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#262626] hover:text-[#F5F3EC]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            disabled={isBusy}
                            title={post.status === 'draft' ? 'Publish post' : 'Unpublish post'}
                            aria-label={post.status === 'draft' ? 'Publish post' : 'Unpublish post'}
                            onClick={() => void handleTogglePublish(post)}
                            className="flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#262626] hover:text-[#F5F3EC] disabled:opacity-40"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : post.status === 'draft' ? (
                              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            title="Delete post"
                            aria-label="Delete post"
                            onClick={() => setDeleteTarget(post)}
                            className="flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] transition-colors hover:bg-[#262626] hover:text-[#E64C36] disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Card List */}
          <div className="space-y-3 md:hidden">
            {pagePosts.map((post) => {
              const album = post.albumId ? albumsById.get(post.albumId) : null;
              const isBusy = busyPostId === post.id;
              return (
                <article
                  key={post.id}
                  className="rounded-md border border-[#292929] bg-[#181818] p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <AdminMediaThumb media={post.media[0]} sizeClass="h-14 w-14" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-[#F5F3EC]">
                        {post.caption || 'Untitled memory'}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#8A8A8A]">
                        <StatusIndicator status={post.status} />
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatMemoryDate(post.memoryDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {post.media.length} media
                        </span>
                        {album ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{album.title}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#262626] pt-2.5">
                    <Link
                      to={`/admin/posts/${post.id}/edit`}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded border border-[#292929] bg-[#141414] px-2.5 text-xs font-medium text-[#F5F3EC]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Link>

                    {post.status === 'published' ? (
                      <Link
                        to={`/feed/${post.id}`}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded border border-[#292929] bg-[#141414] px-3 text-xs text-[#D4D2CC]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            kind: 'post',
                            post,
                            membersById,
                            albumsById,
                          })
                        }
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded border border-[#292929] bg-[#141414] px-3 text-xs text-[#D4D2CC]"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Preview</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublish(post)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded border border-[#292929] bg-[#141414] px-3 text-xs text-[#D4D2CC] disabled:opacity-40"
                    >
                      <span>{post.status === 'draft' ? 'Publish' : 'Unpublish'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label="Delete post"
                      onClick={() => setDeleteTarget(post)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#A3A3A3] hover:text-[#E64C36] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-xs text-[#A3A3A3]">
              <span className="font-mono tabular-nums">
                Page {safePage} of {totalPages} ({filteredPosts.length} shown)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete post permanently?"
        description="This will remove the post from MEXICANA and attempt to permanently delete any unreferenced photographs or videos from Cloudinary. Shared media referenced elsewhere will be preserved."
        confirmLabel="Delete Post"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}
