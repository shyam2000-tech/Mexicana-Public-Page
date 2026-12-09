import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Loader2, RefreshCw, Save, Send, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import {
  deleteCloudinaryMedia,
  uploadMediaDirectToCloudinary,
} from '../../services/mediaService';
import {
  createPostAdmin,
  ensureMediaPublishedForPost,
  updatePostAdmin,
} from '../../services/postsService';
import type { Album, MediaItem, Member, Post, PublicationStatus } from '../../types';
import {
  dateInputToIso,
  generateDocId,
  isoToDateInput,
  runWithConcurrency,
  validatePostBeforeSubmit,
} from '../../utils/adminHelpers';
import { Button } from '../ui/Button';
import { AdminPreviewModal, type AdminPreviewTarget } from './AdminPreviewModal';
import { FormError } from './AdminUiPrimitives';
import { MediaUploader, type PostMediaDraftItem } from './MediaUploader';
import { AlbumSelector, MemberSelector } from './MemberAndAlbumSelectors';
import {
  UnsavedChangesDialog,
  useUnsavedChangesWarning,
} from './UnsavedChangesDialog';

interface PostFormProps {
  mode: 'create' | 'edit';
  initialPost?: Post | null;
  members: Member[];
  albums: Album[];
  onSaved?: (postId: string, status: PublicationStatus) => void;
}

function createDraftFromExistingMedia(media: MediaItem): PostMediaDraftItem {
  return {
    localId: `existing-${media.id || media.publicId}`,
    status: 'existing',
    fileName: media.publicId.split('/').pop() || media.id,
    fileSize: media.bytes ?? 0,
    resourceType: media.resourceType,
    progress: 100,
    uploadedMedia: media,
    altText: media.altText || '',
  };
}

export function PostForm({
  mode,
  initialPost,
  members,
  albums,
  onSaved,
}: PostFormProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const todayIsoDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [caption, setCaption] = useState(initialPost?.caption ?? '');
  const [memoryDate, setMemoryDate] = useState(
    initialPost ? isoToDateInput(initialPost.memoryDate) : todayIsoDate
  );
  const [location, setLocation] = useState(initialPost?.location ?? '');
  const [taggedMemberIds, setTaggedMemberIds] = useState<string[]>(
    initialPost?.taggedMemberIds ?? []
  );
  const [albumId, setAlbumId] = useState<string | null>(initialPost?.albumId ?? null);
  const [isFeatured, setIsFeatured] = useState<boolean>(initialPost?.isFeatured ?? false);

  const [mediaItems, setMediaItems] = useState<PostMediaDraftItem[]>(() =>
    initialPost ? initialPost.media.map(createDraftFromExistingMedia) : []
  );
  const [removedExistingMedia, setRemovedExistingMedia] = useState<MediaItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeAction, setActiveAction] = useState<'draft' | 'publish' | 'save' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [firestoreSaveFailed, setFirestoreSaveFailed] = useState<PublicationStatus | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  // Track newly uploaded assets in this session for safe orphan cleanup if abandoned
  const sessionUploadedRef = useRef<Map<string, MediaItem>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const draftPostIdRef = useRef<string>(initialPost?.id ?? generateDocId('post'));

  useUnsavedChangesWarning(isDirty && !isSubmitting);

  // Revoke any temporary browser object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const membersById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const albumsById = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );

  const handleAddFiles = useCallback((files: File[]) => {
    const newItems: PostMediaDraftItem[] = files.map((file) => {
      const objectUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(objectUrl);
      const isVideo =
        file.type.startsWith('video/') ||
        /\.(mp4|mov|webm)$/i.test(file.name);

      return {
        localId: `file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        status: 'pending',
        file,
        objectUrl,
        fileName: file.name,
        fileSize: file.size,
        resourceType: isVideo ? 'video' : 'image',
        progress: 0,
        altText: '',
      };
    });

    setMediaItems((prev) => [...prev, ...newItems]);
    setIsDirty(true);
    setFormError(null);
    setFirestoreSaveFailed(null);
  }, []);

  const handleRemoveItem = useCallback((localId: string) => {
    setMediaItems((prev) => {
      const target = prev.find((item) => item.localId === localId);
      if (!target) return prev;

      if (target.objectUrl) {
        URL.revokeObjectURL(target.objectUrl);
        objectUrlsRef.current.delete(target.objectUrl);
      }

      if (target.status === 'existing' && target.uploadedMedia) {
        setRemovedExistingMedia((removed) => [...removed, target.uploadedMedia!]);
      } else if (target.status === 'uploaded' && target.uploadedMedia) {
        // Safely attempt orphan cleanup for a newly uploaded item removed before saving
        const asset = target.uploadedMedia;
        sessionUploadedRef.current.delete(asset.publicId);
        void deleteCloudinaryMedia({
          publicId: asset.publicId,
          resourceType: asset.resourceType,
          deliveryType: asset.deliveryType,
        }).catch(() => {});
      }

      return prev.filter((item) => item.localId !== localId);
    });
    setIsDirty(true);
  }, []);

  const handleReorderItems = useCallback((nextItems: PostMediaDraftItem[]) => {
    setMediaItems(nextItems);
    setIsDirty(true);
  }, []);

  const handleUpdateAltText = useCallback((localId: string, altText: string) => {
    setMediaItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, altText } : item))
    );
    setIsDirty(true);
  }, []);

  const uploadSingleQueuedItem = useCallback(
    async (
      item: PostMediaDraftItem,
      targetStatus: PublicationStatus
    ): Promise<{ ok: boolean; media?: MediaItem; error?: string }> => {
      if (!item.file) {
        return item.uploadedMedia
          ? { ok: true, media: item.uploadedMedia }
          : { ok: false, error: 'Missing file reference.' };
      }

      setMediaItems((prev) =>
        prev.map((entry) =>
          entry.localId === item.localId
            ? { ...entry, status: 'uploading', progress: 3, error: undefined }
            : entry
        )
      );

      try {
        const uploaded = await uploadMediaDirectToCloudinary({
          file: item.file,
          folderCategory: item.resourceType === 'video' ? 'post_video' : 'post_image',
          deliveryType: targetStatus === 'draft' ? 'authenticated' : 'upload',
          altText: item.altText,
          onProgress: (progress) => {
            setMediaItems((prev) =>
              prev.map((entry) =>
                entry.localId === item.localId ? { ...entry, progress } : entry
              )
            );
          },
        });

        sessionUploadedRef.current.set(uploaded.publicId, uploaded);

        setMediaItems((prev) =>
          prev.map((entry) =>
            entry.localId === item.localId
              ? {
                  ...entry,
                  status: 'uploaded',
                  progress: 100,
                  error: undefined,
                  uploadedMedia: uploaded,
                }
              : entry
          )
        );

        return { ok: true, media: uploaded };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        setMediaItems((prev) =>
          prev.map((entry) =>
            entry.localId === item.localId
              ? { ...entry, status: 'error', progress: 0, error: message }
              : entry
          )
        );
        return { ok: false, error: message };
      }
    },
    []
  );

  const handleRetrySingleItem = useCallback(
    async (localId: string) => {
      const target = mediaItems.find((item) => item.localId === localId);
      if (!target || isSubmitting) return;
      setFormError(null);
      await uploadSingleQueuedItem(
        target,
        initialPost?.status ?? 'published'
      );
    },
    [initialPost?.status, isSubmitting, mediaItems, uploadSingleQueuedItem]
  );

  const handleSubmit = async (
    targetStatus: PublicationStatus,
    actionKind: 'draft' | 'publish' | 'save'
  ) => {
    if (isSubmitting) return;
    setFormError(null);

    const validation = validatePostBeforeSubmit({
      mediaCount: mediaItems.length,
      memoryDate,
      caption,
      location,
      targetStatus,
    });

    if (!validation.valid) {
      setFormError(validation.error || 'Please review the form fields.');
      return;
    }

    const memoryDateIso = dateInputToIso(memoryDate)!;

    setIsSubmitting(true);
    setActiveAction(actionKind);

    try {
      // Step 1: Upload only pending or failed items (never re-upload existing/uploaded files)
      const itemsNeedingUpload = mediaItems.filter(
        (item) => (item.status === 'pending' || item.status === 'error') && item.file
      );

      const uploadedMap = new Map<string, MediaItem>();
      let failedCount = 0;

      if (itemsNeedingUpload.length > 0) {
        const concurrency = typeof window !== 'undefined' && window.innerWidth < 768 ? 2 : 3;
        const results = await runWithConcurrency(
          itemsNeedingUpload,
          concurrency,
          async (item) => ({
            localId: item.localId,
            result: await uploadSingleQueuedItem(item, targetStatus),
          })
        );

        for (const entry of results) {
          if (entry.result.ok && entry.result.media) {
            uploadedMap.set(entry.localId, entry.result.media);
          } else {
            failedCount += 1;
          }
        }
      }

      if (failedCount > 0) {
        setFormError(
          `${failedCount} media ${
            failedCount === 1 ? 'upload' : 'uploads'
          } failed. Retry the failed ${
            failedCount === 1 ? 'file' : 'files'
          } or remove ${failedCount === 1 ? 'it' : 'them'} before saving.`
        );
        return;
      }

      // Step 2: Assemble ordered verified media list
      let finalMedia: MediaItem[] = [];
      for (let i = 0; i < mediaItems.length; i += 1) {
        const item = mediaItems[i];
        const base = uploadedMap.get(item.localId) ?? item.uploadedMedia;
        if (!base) {
          setFormError('One or more media items are not verified yet.');
          return;
        }
        finalMedia.push({
          ...base,
          altText: item.altText.trim().slice(0, 300),
          order: i,
          displayOrder: i,
        });
      }

      // Step 3: If publishing, ensure any authenticated draft assets are transitioned to public delivery
      if (targetStatus === 'published') {
        finalMedia = await ensureMediaPublishedForPost(finalMedia);
      }

      // Step 4: Save to Cloud Firestore
      try {
        if (mode === 'create') {
          await createPostAdmin({
            id: draftPostIdRef.current,
            caption,
            media: finalMedia,
            taggedMemberIds,
            albumId,
            location: location.trim() || null,
            memoryDate: memoryDateIso,
            isFeatured,
            status: targetStatus,
          });
        } else if (initialPost) {
          await updatePostAdmin(initialPost.id, {
            caption,
            media: finalMedia,
            taggedMemberIds,
            albumId,
            location: location.trim() || null,
            memoryDate: memoryDateIso,
            isFeatured,
            status: targetStatus,
            publishedAt:
              targetStatus === 'published'
                ? initialPost.publishedAt ?? undefined
                : null,
          });
        }
      } catch (dbErr) {
        const dbMessage =
          dbErr instanceof Error
            ? dbErr.message
            : 'Failed to save post to Cloud Firestore.';
        setFirestoreSaveFailed(targetStatus);
        setFormError(
          `Media is uploaded, but saving the post failed: ${dbMessage} Click "Retry Save" — uploaded media will be preserved without re-uploading.`
        );
        return;
      }

      // Step 5: Firestore succeeded — clean up any removed existing media safely
      if (removedExistingMedia.length > 0) {
        const failedCleanups: string[] = [];
        for (const removed of removedExistingMedia) {
          if (removed.publicId && removed.publicId.startsWith('mexicana/')) {
            try {
              await deleteCloudinaryMedia({
                publicId: removed.publicId,
                resourceType: removed.resourceType,
                deliveryType: removed.deliveryType,
              });
            } catch (cleanupErr) {
              const msg =
                cleanupErr instanceof Error ? cleanupErr.message : 'cleanup failed';
              if (!msg.toLowerCase().includes('still referenced')) {
                failedCleanups.push(removed.publicId);
              }
            }
          }
        }
        setRemovedExistingMedia([]);
        if (failedCleanups.length > 0) {
          showToast(
            `Post saved, but ${failedCleanups.length} removed media asset(s) could not be deleted from Cloudinary.`,
            'info',
            4500
          );
        }
      }

      sessionUploadedRef.current.clear();
      setFirestoreSaveFailed(null);
      setIsDirty(false);
      syncPublicWebsiteCache(['posts', 'albums']);

      showToast(
        targetStatus === 'published'
          ? mode === 'create'
            ? 'Post published to MEXICANA.'
            : 'Post updated and published.'
          : 'Draft saved.',
        'success'
      );

      if (onSaved) {
        onSaved(draftPostIdRef.current, targetStatus);
      } else {
        navigate('/admin/posts', { replace: true });
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not complete post submission.'
      );
    } finally {
      setIsSubmitting(false);
      setActiveAction(null);
    }
  };

  const handleOpenPreview = () => {
    const previewMedia: MediaItem[] = mediaItems
      .map((item, idx): MediaItem | null => {
        if (item.uploadedMedia) {
          return {
            ...item.uploadedMedia,
            altText: item.altText || item.uploadedMedia.altText,
            order: idx,
            displayOrder: idx,
          };
        }
        if (item.objectUrl) {
          return {
            id: item.localId,
            publicId: '',
            secureUrl: item.objectUrl,
            resourceType: item.resourceType,
            deliveryType: 'upload',
            format: item.resourceType === 'video' ? 'mp4' : 'jpg',
            width: 1200,
            height: 900,
            duration: null,
            thumbnailUrl: null,
            altText: item.altText || item.fileName,
            order: idx,
            displayOrder: idx,
          };
        }
        return null;
      })
      .filter((m): m is MediaItem => m !== null);

    const previewIso = dateInputToIso(memoryDate) ?? new Date().toISOString();
    const previewPost: Post = {
      id: initialPost?.id ?? draftPostIdRef.current,
      caption: caption.trim(),
      media: previewMedia,
      hasImages: previewMedia.some((m) => m.resourceType === 'image'),
      hasVideos: previewMedia.some((m) => m.resourceType === 'video'),
      mediaTypes: Array.from(new Set(previewMedia.map((m) => m.resourceType))),
      photoCount: previewMedia.filter((m) => m.resourceType === 'image').length,
      videoCount: previewMedia.filter((m) => m.resourceType === 'video').length,
      taggedMemberIds,
      albumId,
      location: location.trim() || null,
      memoryDate: previewIso,
      memoryYear: new Date(previewIso).getUTCFullYear(),
      isFeatured,
      status: initialPost?.status ?? 'draft',
      publishedAt: initialPost?.publishedAt ?? previewIso,
      createdAt: initialPost?.createdAt ?? previewIso,
      updatedAt: new Date().toISOString(),
    };

    setPreviewTarget({
      kind: 'post',
      post: previewPost,
      membersById,
      albumsById,
    });
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setLeaveDialogOpen(true);
    } else {
      navigate('/admin/posts');
    }
  };

  const handleConfirmLeave = async () => {
    // Clean up any newly uploaded assets from this abandoned session
    const orphans = Array.from(sessionUploadedRef.current.values());
    sessionUploadedRef.current.clear();
    for (const asset of orphans) {
      void deleteCloudinaryMedia({
        publicId: asset.publicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
      }).catch(() => {});
    }
    setLeaveDialogOpen(false);
    navigate('/admin/posts');
  };

  return (
    <div className="space-y-6">
      <FormError message={formError} />

      {firestoreSaveFailed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E64C36]/40 bg-[#181818] px-4 py-3 text-xs">
          <span className="text-[#F5F3EC]">
            Your media uploads succeeded. Retry saving the post to Firestore without re-uploading.
          </span>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleSubmit(firestoreSaveFailed, 'save')}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Save</span>
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left main column: Media + Caption */}
        <div className="space-y-6">
          <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
            <h2 className="mb-3 font-display text-sm font-semibold text-[#F5F3EC]">
              Photographs &amp; Videos
            </h2>
            <MediaUploader
              items={mediaItems}
              onAddFiles={handleAddFiles}
              onRemoveItem={handleRemoveItem}
              onReorderItems={handleReorderItems}
              onRetryItem={(id) => void handleRetrySingleItem(id)}
              onUpdateAltText={handleUpdateAltText}
              disabled={isSubmitting}
            />
          </section>

          <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="post-caption"
                className="font-display text-sm font-semibold text-[#F5F3EC]"
              >
                Caption <span className="font-sans text-xs font-normal text-[#8A8A8A]">(Optional)</span>
              </label>
              <span className="font-mono text-[11px] text-[#8A8A8A] tabular-nums">
                {caption.length}/2200
              </span>
            </div>
            <textarea
              id="post-caption"
              rows={4}
              maxLength={2200}
              disabled={isSubmitting}
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Write the story behind this memory..."
              className="w-full resize-y rounded-md border border-[#292929] bg-[#101010] px-3 py-2.5 text-sm leading-relaxed text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none disabled:opacity-60"
            />
          </section>

          <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F5F3EC]">
                Tagged Members{' '}
                <span className="font-sans text-xs font-normal text-[#8A8A8A]">(Optional)</span>
              </h2>
              <span className="font-mono text-[11px] text-[#8A8A8A] tabular-nums">
                {taggedMemberIds.length} selected
              </span>
            </div>
            <MemberSelector
              members={members}
              selectedIds={taggedMemberIds}
              onChange={(ids) => {
                setTaggedMemberIds(ids);
                setIsDirty(true);
              }}
              disabled={isSubmitting}
            />
          </section>
        </div>

        {/* Right details column */}
        <div className="space-y-5">
          <section className="space-y-4 rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
            <h2 className="font-display text-sm font-semibold text-[#F5F3EC]">
              Memory Details
            </h2>

            <div className="space-y-1.5">
              <label
                htmlFor="post-memory-date"
                className="block text-xs font-medium text-[#D4D2CC]"
              >
                Memory Date <span className="text-[#E64C36]">*</span>
              </label>
              <input
                id="post-memory-date"
                type="date"
                required
                disabled={isSubmitting}
                value={memoryDate}
                onChange={(e) => {
                  setMemoryDate(e.target.value);
                  setIsDirty(true);
                }}
                className="h-10 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-sm text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="post-location"
                className="block text-xs font-medium text-[#D4D2CC]"
              >
                Location <span className="text-[#8A8A8A]">(Optional)</span>
              </label>
              <input
                id="post-location"
                type="text"
                maxLength={120}
                disabled={isSubmitting}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="e.g. Munnar, Coastal Highway"
                className="h-10 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-sm text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="post-album-select"
                className="block text-xs font-medium text-[#D4D2CC]"
              >
                Album <span className="text-[#8A8A8A]">(Optional)</span>
              </label>
              <AlbumSelector
                id="post-album-select"
                albums={albums}
                value={albumId}
                onChange={(nextId) => {
                  setAlbumId(nextId);
                  setIsDirty(true);
                }}
                disabled={isSubmitting}
              />
            </div>

            <div className="border-t border-[#292929] pt-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  disabled={isSubmitting}
                  checked={isFeatured}
                  onChange={(e) => {
                    setIsFeatured(e.target.checked);
                    setIsDirty(true);
                  }}
                  className="mt-0.5 h-4 w-4 accent-[#E64C36]"
                />
                <span className="space-y-0.5">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[#F5F3EC]">
                    <Star className="h-3.5 w-3.5 text-[#E64C36]" aria-hidden="true" />
                    Featured Memory
                  </span>
                  <span className="block text-[11px] text-[#8A8A8A]">
                    Highlight this post in featured homepage sections when published.
                  </span>
                </span>
              </label>
            </div>
          </section>

          {/* Action Panel */}
          <section className="space-y-2.5 rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
            {mode === 'create' ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting}
                  onClick={() => void handleSubmit('published', 'publish')}
                  className="w-full"
                >
                  {activeAction === 'publish' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Publish Post</span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isSubmitting}
                  onClick={() => void handleSubmit('draft', 'draft')}
                  className="w-full"
                >
                  {activeAction === 'draft' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving Draft...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Save as Draft</span>
                    </>
                  )}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={isSubmitting}
                  onClick={() =>
                    void handleSubmit(initialPost?.status ?? 'draft', 'save')
                  }
                  className="w-full"
                >
                  {activeAction === 'save' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Save Changes</span>
                    </>
                  )}
                </Button>

                {initialPost?.status === 'draft' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isSubmitting}
                    onClick={() => void handleSubmit('published', 'publish')}
                    className="w-full"
                  >
                    {activeAction === 'publish' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Publishing...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>Publish Draft</span>
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isSubmitting}
                    onClick={() => void handleSubmit('draft', 'draft')}
                    className="w-full"
                  >
                    {activeAction === 'draft' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Unpublishing...</span>
                      </>
                    ) : (
                      <span>Unpublish to Draft</span>
                    )}
                  </Button>
                )}
              </>
            )}

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmitting || mediaItems.length === 0}
                onClick={handleOpenPreview}
                className="flex-1"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSubmitting}
                onClick={handleCancelClick}
                className="flex-1 border border-[#292929]"
              >
                Cancel
              </Button>
            </div>
          </section>
        </div>
      </div>

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <UnsavedChangesDialog
        open={leaveDialogOpen}
        onStay={() => setLeaveDialogOpen(false)}
        onLeave={() => void handleConfirmLeave()}
      />
    </div>
  );
}
