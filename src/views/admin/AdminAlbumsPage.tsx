import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from '@/src/lib/router';
import {
  Calendar,
  Edit3,
  Eye,
  FolderOpen,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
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
import { AlbumFormModal } from '../../components/admin/AlbumFormModal';
import { ConfirmationDialog } from '../../components/admin/ConfirmationDialog';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import {
  deleteAlbumSafelyAdmin,
  enrichAlbumsWithPosts,
  fetchAllAlbumsAdmin,
} from '../../services/albumsService';
import { fetchAllPostsAdmin } from '../../services/postsService';
import type { Album, MediaItem, Post } from '../../types';
import { formatDateRange } from '../../utils/media';

export default function AdminAlbumsPage() {
  useAdminPageMeta('Albums', [
    { label: 'Dashboard', to: '/admin' },
    { label: 'Albums' },
  ]);

  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [albums, setAlbums] = useState<Album[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<Album | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Album | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allAlbums, allPosts] = await Promise.all([
        fetchAllAlbumsAdmin(),
        fetchAllPostsAdmin(),
      ]);
      setAlbums(allAlbums);
      setPosts(allPosts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load albums.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Respect Dashboard quick action `/admin/albums?action=create`
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      setEditingAlbum(null);
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const enrichedAlbums = useMemo(() => {
    const publishedPosts = posts.filter((p) => p.status === 'published');
    return enrichAlbumsWithPosts(albums, publishedPosts);
  }, [albums, posts]);

  const postCountByAlbum = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      if (!post.albumId) continue;
      counts.set(post.albumId, (counts.get(post.albumId) ?? 0) + 1);
    }
    return counts;
  }, [posts]);

  // Existing published public image media only (never expose private draft media as a public album cover)
  const existingPublishedPhotos = useMemo<MediaItem[]>(() => {
    const seen = new Set<string>();
    const choices: MediaItem[] = [];
    for (const post of posts) {
      if (post.status !== 'published') continue;
      for (const item of post.media) {
        if (
          item.resourceType === 'image' &&
          item.deliveryType === 'upload' &&
          item.secureUrl &&
          !seen.has(item.publicId || item.secureUrl)
        ) {
          seen.add(item.publicId || item.secureUrl);
          choices.push(item);
        }
      }
    }
    return choices.slice(0, 60);
  }, [posts]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const associatedIds = posts
        .filter((p) => p.albumId === deleteTarget.id)
        .map((p) => p.id);
      const result = await deleteAlbumSafelyAdmin(deleteTarget, associatedIds);
      syncPublicWebsiteCache(['albums', 'posts']);
      setAlbums((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setPosts((prev) =>
        prev.map((p) => (p.albumId === deleteTarget.id ? { ...p, albumId: null } : p))
      );

      if (result.cleanupWarning) {
        showToast(
          `Album deleted (${result.detachedPostCount} posts detached), but cover cleanup reported: ${result.cleanupWarning}`,
          'info'
        );
      } else {
        showToast(
          result.detachedPostCount > 0
            ? `Album deleted and ${result.detachedPostCount} associated ${result.detachedPostCount === 1 ? 'post was' : 'posts were'} safely detached.`
            : 'Album deleted.',
          'success'
        );
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete album.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const publishedCount = enrichedAlbums.filter((a) => a.status === 'published').length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Albums"
        countLabel={`${enrichedAlbums.length} total`}
        subtitle={`${publishedCount} published. Deleting an album detaches its posts without removing memories.`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingAlbum(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create Album</span>
            </Button>
          </div>
        }
      />

      <FormError message={error} />

      {loading ? (
        <AdminLoadingSkeleton rows={5} />
      ) : enrichedAlbums.length === 0 ? (
        <div className="rounded-md border border-[#292929] bg-[#181818] px-5 py-12 text-center">
          <FolderOpen className="mx-auto h-7 w-7 text-[#525252]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#F5F3EC]">
            No albums created yet
          </p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            Create albums to group MEXICANA roadtrips, birthdays, and weekend outings.
          </p>
          <div className="mt-4">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingAlbum(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create First Album</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-[#292929] bg-[#181818]">
          <div className="hidden grid-cols-[1fr_130px_110px_110px_180px] items-center gap-3 border-b border-[#292929] bg-[#141414] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-[#8A8A8A] md:grid">
            <span>Album</span>
            <span>Category</span>
            <span>Counts</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>

          <ul className="divide-y divide-[#242424]">
            {enrichedAlbums.map((album) => {
              const linkedPosts = postCountByAlbum.get(album.id) ?? 0;
              const dateRange = formatDateRange(album.startDate, album.endDate);
              return (
                <li
                  key={album.id}
                  className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-[#1E1E1E] md:grid md:grid-cols-[1fr_130px_110px_110px_180px] md:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AdminMediaThumb
                      media={album.coverMedia}
                      sizeClass="h-12 w-16 shrink-0"
                      alt={album.title}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[#F5F3EC]">
                          {album.title}
                        </span>
                        {album.isFeatured ? (
                          <Star
                            className="h-3.5 w-3.5 shrink-0 fill-[#E64C36] text-[#E64C36]"
                            aria-label="Featured album"
                          />
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#8A8A8A]">
                        {dateRange ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                            {dateRange}
                          </span>
                        ) : null}
                        <span className="md:hidden">{album.category}</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden text-xs text-[#D4D2CC] md:block">
                    {album.category}
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#A3A3A3] md:block">
                    <div className="space-y-0.5">
                      <p className="tabular-nums text-[#F5F3EC]">
                        {linkedPosts} {linkedPosts === 1 ? 'post' : 'posts'}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#8A8A8A]">
                        {album.mediaCount} published media
                      </p>
                    </div>
                    <div className="md:hidden">
                      <StatusIndicator status={album.status} />
                    </div>
                  </div>

                  <div className="hidden md:block">
                    <StatusIndicator status={album.status} />
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewTarget({ kind: 'album', album })}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#141414] px-2.5 text-xs text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sm:hidden lg:inline">Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAlbum(album);
                        setModalOpen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#202020] px-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(album)}
                      aria-label={`Delete ${album.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#8A8A8A] transition-colors hover:border-[#E64C36]/40 hover:text-[#E64C36]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <AlbumFormModal
        open={modalOpen}
        album={editingAlbum}
        defaultDisplayOrder={enrichedAlbums.length + 1}
        existingPublishedPhotos={existingPublishedPhotos}
        allPosts={posts}
        onClose={() => setModalOpen(false)}
        onSaved={loadData}
      />

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? 'album'}"?`}
        description={
          deleteTarget && (postCountByAlbum.get(deleteTarget.id) ?? 0) > 0
            ? `This album has ${postCountByAlbum.get(deleteTarget.id)} associated post(s). Deleting the album will detach those posts safely without deleting any posts or media.`
            : 'This removes the album collection. Shared cover photographs used by posts will not be deleted.'
        }
        confirmLabel="Delete Album"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
