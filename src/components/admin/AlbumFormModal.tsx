import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Link2, Loader2, Unlink, X } from 'lucide-react';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import {
  assignPostToAlbumAdmin,
  createAlbumAdmin,
  updateAlbumAdmin,
} from '../../services/albumsService';
import { deleteCloudinaryMedia } from '../../services/mediaService';
import { useToast } from '../../context/ToastContext';
import type {
  Album,
  AlbumCategory,
  MediaItem,
  Post,
  PublicationStatus,
} from '../../types';
import {
  ALBUM_CATEGORIES,
  dateInputToIso,
  generateDocId,
  generateSlug,
  isoToDateInput,
  validateAlbumFormInput,
} from '../../utils/adminHelpers';
import { Button } from '../ui/Button';
import { AdminPreviewModal, type AdminPreviewTarget } from './AdminPreviewModal';
import { AdminMediaThumb, FormError, StatusIndicator } from './AdminUiPrimitives';
import { SingleImageUploader } from './SingleImageUploader';
import {
  UnsavedChangesDialog,
  useUnsavedChangesWarning,
} from './UnsavedChangesDialog';

interface AlbumFormModalProps {
  open: boolean;
  album: Album | null;
  defaultDisplayOrder: number;
  existingPublishedPhotos: MediaItem[];
  allPosts: Post[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function AlbumFormModal({
  open,
  album,
  defaultDisplayOrder,
  existingPublishedPhotos,
  allPosts,
  onClose,
  onSaved,
}: AlbumFormModalProps) {
  const { showToast } = useToast();
  const isEdit = Boolean(album);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AlbumCategory>('Trips');
  const [description, setDescription] = useState('');
  const [coverMedia, setCoverMedia] = useState<MediaItem | null>(null);
  const [coverIsShared, setCoverIsShared] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(defaultDisplayOrder);
  const [isFeatured, setIsFeatured] = useState(false);
  const [status, setStatus] = useState<PublicationStatus>('published');

  const [saving, setSaving] = useState(false);
  const [assigningPostId, setAssigningPostId] = useState<string | null>(null);
  const [selectedAttachPostId, setSelectedAttachPostId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  const originalCoverRef = useRef<{ media: MediaItem | null; isShared: boolean }>({
    media: null,
    isShared: false,
  });
  const sessionUploadsRef = useRef<MediaItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setTitle(album?.title ?? '');
    setCategory(album?.category ?? 'Trips');
    setDescription(album?.description ?? '');
    setCoverMedia(album?.coverMedia ?? null);
    setCoverIsShared(Boolean(album?.coverIsShared));
    setStartDate(isoToDateInput(album?.startDate));
    setEndDate(isoToDateInput(album?.endDate));
    setDisplayOrder(album?.displayOrder ?? defaultDisplayOrder);
    setIsFeatured(Boolean(album?.isFeatured));
    setStatus(album?.status ?? 'published');
    setSelectedAttachPostId('');
    setError(null);
    setIsDirty(false);
    setConfirmDiscardOpen(false);
    originalCoverRef.current = {
      media: album?.coverMedia ?? null,
      isShared: Boolean(album?.coverIsShared),
    };
    sessionUploadsRef.current = [];
  }, [open, album, defaultDisplayOrder]);

  useUnsavedChangesWarning(open && isDirty);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !previewTarget && !confirmDiscardOpen) {
        if (isDirty) setConfirmDiscardOpen(true);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, saving, previewTarget, confirmDiscardOpen, isDirty, onClose]);

  const cleanupUnusedSessionUploads = async (keptPublicId: string | null) => {
    const unused = sessionUploadsRef.current.filter(
      (item) => item.publicId && item.publicId !== keptPublicId
    );
    for (const item of unused) {
      await deleteCloudinaryMedia({
        publicId: item.publicId,
        resourceType: item.resourceType,
        deliveryType: item.deliveryType,
      }).catch(() => {});
    }
    sessionUploadsRef.current = [];
  };

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    void cleanupUnusedSessionUploads(originalCoverRef.current.media?.publicId ?? null);
    onClose();
  };

  const handleConfirmDiscard = () => {
    setConfirmDiscardOpen(false);
    void cleanupUnusedSessionUploads(originalCoverRef.current.media?.publicId ?? null);
    onClose();
  };

  const associatedPosts = useMemo(
    () => (album ? allPosts.filter((p) => p.albumId === album.id) : []),
    [album, allPosts]
  );

  const attachablePosts = useMemo(
    () => (album ? allPosts.filter((p) => p.albumId !== album.id) : []),
    [album, allPosts]
  );

  const previewAlbum = useMemo<Album>(() => {
    const cleanTitle = title.trim() || 'Album Title';
    return {
      id: album?.id ?? 'preview-album',
      slug: album?.slug ?? generateSlug(cleanTitle, 'album'),
      title: cleanTitle,
      category,
      description: description.trim() || null,
      coverMedia,
      coverIsShared,
      mediaCount: album?.mediaCount ?? 0,
      photoCount: album?.photoCount ?? 0,
      videoCount: album?.videoCount ?? 0,
      startDate: dateInputToIso(startDate),
      endDate: dateInputToIso(endDate),
      isFeatured,
      displayOrder,
      status,
      createdAt: album?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [
    album,
    title,
    category,
    description,
    coverMedia,
    coverIsShared,
    startDate,
    endDate,
    isFeatured,
    displayOrder,
    status,
  ]);

  const handleAssignPost = async (postId: string, nextAlbumId: string | null) => {
    if (!postId || assigningPostId) return;
    setAssigningPostId(postId);
    try {
      await assignPostToAlbumAdmin(postId, nextAlbumId);
      syncPublicWebsiteCache(['posts', 'albums']);
      showToast(
        nextAlbumId ? 'Post linked to this album.' : 'Post detached from album.',
        'success'
      );
      setSelectedAttachPostId('');
      await onSaved();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update post album assignment.',
        'error'
      );
    } finally {
      setAssigningPostId(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);

    const validation = validateAlbumFormInput({
      title,
      description,
      startDate,
      endDate,
      category,
      status,
      coverMedia,
    });
    if (!validation.valid) {
      setError(validation.error || 'Please review the album fields.');
      return;
    }

    setSaving(true);
    try {
      const normalizedOrder = Math.max(0, Math.round(Number(displayOrder) || 0));
      const startIso = dateInputToIso(startDate);
      const endIso = dateInputToIso(endDate);

      if (isEdit && album) {
        await updateAlbumAdmin(album.id, {
          title: title.trim(),
          category,
          description: description.trim() || null,
          coverImage: coverMedia,
          coverIsShared,
          startDate: startIso,
          endDate: endIso,
          displayOrder: normalizedOrder,
          isFeatured,
          status,
        });
      } else {
        const id = generateDocId('album');
        const slug = generateSlug(title, 'album');
        await createAlbumAdmin({
          id,
          slug,
          title: title.trim(),
          category,
          description: description.trim() || null,
          coverImage: coverMedia,
          coverIsShared,
          startDate: startIso,
          endDate: endIso,
          displayOrder: normalizedOrder,
          isFeatured,
          status,
        });
      }

      // Clean up replaced cover ONLY if it was NOT shared and differs from new cover
      const prevCover = originalCoverRef.current;
      if (
        !prevCover.isShared &&
        prevCover.media?.publicId &&
        prevCover.media.publicId.startsWith('mexicana/') &&
        prevCover.media.publicId !== coverMedia?.publicId
      ) {
        await deleteCloudinaryMedia({
          publicId: prevCover.media.publicId,
          resourceType: prevCover.media.resourceType,
          deliveryType: prevCover.media.deliveryType,
        }).catch(() => {});
      }

      await cleanupUnusedSessionUploads(coverMedia?.publicId ?? null);

      syncPublicWebsiteCache('albums');
      showToast(isEdit ? 'Album updated.' : 'Album created.', 'success');
      setIsDirty(false);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save album. Your inputs have been preserved.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="album-modal-title"
      >
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
          onClick={requestClose}
          aria-hidden="true"
        />

        <div className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#181818] shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-[#292929] px-5 py-3.5">
            <div>
              <h2
                id="album-modal-title"
                className="font-display text-base font-bold text-[#F5F3EC]"
              >
                {isEdit ? 'Edit Album' : 'Create Album'}
              </h2>
              <p className="text-[11px] text-[#8A8A8A]">
                Organize MEXICANA trips, birthdays, football nights, and memories into curated collections.
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              aria-label="Close album form"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <SingleImageUploader
                label="Cover Photograph"
                helperText={
                  coverIsShared
                    ? 'Reusing an existing published post photograph (will not be deleted if this album is removed).'
                    : 'Upload a dedicated album cover or pick an existing published photograph.'
                }
                folderCategory="album"
                aspectClass="aspect-[4/3]"
                value={coverMedia}
                existingMediaChoices={existingPublishedPhotos}
                disabled={saving}
                onChange={(next, meta) => {
                  if (meta?.newlyUploaded) {
                    sessionUploadsRef.current.push(meta.newlyUploaded);
                  }
                  setCoverMedia(next);
                  setCoverIsShared(Boolean(meta?.isShared));
                  setIsDirty(true);
                }}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="album-title"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Album Title <span className="text-[#E64C36]">*</span>
                  </label>
                  <input
                    id="album-title"
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    disabled={saving}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Wayanad Monsoon Roadtrip"
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="album-category"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Category
                  </label>
                  <select
                    id="album-category"
                    value={category}
                    disabled={saving}
                    onChange={(e) => {
                      setCategory(e.target.value as AlbumCategory);
                      setIsDirty(true);
                    }}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                  >
                    {ALBUM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="album-description"
                    className="text-xs font-medium text-[#D4D2CC]"
                  >
                    Description <span className="text-[#737373]">(optional)</span>
                  </label>
                  <span className="text-[11px] text-[#737373]">
                    {description.length}/600
                  </span>
                </div>
                <textarea
                  id="album-description"
                  rows={2}
                  maxLength={600}
                  value={description}
                  disabled={saving}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Short context for this memory collection..."
                  className="w-full rounded-md border border-[#292929] bg-[#141414] px-3 py-2 text-xs leading-relaxed text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="album-start-date"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Start Date
                  </label>
                  <input
                    id="album-start-date"
                    type="date"
                    value={startDate}
                    disabled={saving}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setIsDirty(true);
                    }}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="album-end-date"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    End Date
                  </label>
                  <input
                    id="album-end-date"
                    type="date"
                    value={endDate}
                    disabled={saving}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setIsDirty(true);
                    }}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="album-order"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Display Order
                  </label>
                  <input
                    id="album-order"
                    type="number"
                    min={0}
                    max={1000}
                    value={displayOrder}
                    disabled={saving}
                    onChange={(e) => {
                      setDisplayOrder(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-md border border-[#292929] bg-[#141414] p-3.5 sm:grid-cols-2 sm:items-center">
                <div>
                  <label
                    htmlFor="album-status"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Publication Status
                  </label>
                  <select
                    id="album-status"
                    value={status}
                    disabled={saving}
                    onChange={(e) => {
                      setStatus(e.target.value as PublicationStatus);
                      setIsDirty(true);
                    }}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                  >
                    <option value="published">Published (publicly visible)</option>
                    <option value="draft">Draft (admin only)</option>
                  </select>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 pt-2 text-xs text-[#D4D2CC] sm:pt-5">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    disabled={saving}
                    onChange={(e) => {
                      setIsFeatured(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="h-4 w-4 rounded border-[#3A3A3A] bg-[#101010] accent-[#E64C36]"
                  />
                  <span>
                    <span className="font-medium text-[#F5F3EC]">Featured album</span>
                    <span className="ml-1 text-[11px] text-[#8A8A8A]">(shown on Homepage)</span>
                  </span>
                </label>
              </div>

              {isEdit && album ? (
                <div className="space-y-2.5 rounded-md border border-[#292929] bg-[#141414] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F5F3EC]">
                      Associated Posts ({associatedPosts.length})
                    </span>
                    <span className="text-[11px] text-[#8A8A8A]">
                      Detaching never deletes posts
                    </span>
                  </div>

                  {attachablePosts.length > 0 ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={selectedAttachPostId}
                        disabled={Boolean(assigningPostId)}
                        onChange={(e) => setSelectedAttachPostId(e.target.value)}
                        aria-label="Select post to attach to album"
                        className="h-8 flex-1 rounded border border-[#292929] bg-[#101010] px-2.5 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                      >
                        <option value="">Attach an existing post...</option>
                        {attachablePosts.map((post) => (
                          <option key={post.id} value={post.id}>
                            {(post.caption || 'Untitled memory').slice(0, 60)} ({post.status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!selectedAttachPostId || Boolean(assigningPostId)}
                        onClick={() => void handleAssignPost(selectedAttachPostId, album.id)}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded border border-[#333333] bg-[#202020] px-3 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A] disabled:opacity-40"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        <span>Attach</span>
                      </button>
                    </div>
                  ) : null}

                  {associatedPosts.length === 0 ? (
                    <p className="text-[11px] text-[#737373]">
                      No posts linked to this album yet. You can attach posts above or choose this album when creating/editing a post.
                    </p>
                  ) : (
                    <ul className="max-h-40 divide-y divide-[#242424] overflow-y-auto rounded border border-[#242424] bg-[#101010]">
                      {associatedPosts.map((post) => (
                        <li
                          key={post.id}
                          className="flex items-center justify-between gap-2.5 px-2.5 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <AdminMediaThumb
                              media={post.media[0] ?? null}
                              sizeClass="h-8 w-8 shrink-0"
                              alt={post.caption || 'Post media'}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs text-[#F5F3EC]">
                                {post.caption || 'Untitled memory'}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#8A8A8A]">
                                <StatusIndicator status={post.status} />
                                <span>{post.media.length} media</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={assigningPostId === post.id}
                            onClick={() => void handleAssignPost(post.id, null)}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-[#292929] bg-[#181818] px-2 text-[11px] text-[#A3A3A3] transition-colors hover:border-[#E64C36]/40 hover:text-[#E64C36] disabled:opacity-40"
                          >
                            <Unlink className="h-3 w-3" aria-hidden="true" />
                            <span>Detach</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              <FormError message={error} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#292929] bg-[#141414] px-5 py-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPreviewTarget({ kind: 'album', album: previewAlbum })}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview Card</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={requestClose}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-[#292929] bg-[#181818] px-3.5 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : isEdit ? (
                    'Save Changes'
                  ) : (
                    'Create Album'
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <UnsavedChangesDialog
        open={confirmDiscardOpen}
        onStay={() => setConfirmDiscardOpen(false)}
        onLeave={handleConfirmDiscard}
      />
    </>
  );
}
