import { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { getSignedDraftMediaPreview } from '../../services/mediaService';
import type { Album, Member, Post, SiteSettings } from '../../types';
import { AlbumCard } from '../cards/AlbumCard';
import { MemberCard } from '../cards/MemberCard';
import { FeedPostCard } from '../feed/FeedPostCard';
import { MediaContainer } from '../ui/MediaContainer';

export type AdminPreviewTarget =
  | {
      kind: 'post';
      post: Post;
      membersById: Map<string, Member>;
      albumsById: Map<string, Album>;
    }
  | { kind: 'member'; member: Member }
  | { kind: 'album'; album: Album }
  | { kind: 'hero'; settings: SiteSettings };

interface AdminPreviewModalProps {
  target: AdminPreviewTarget | null;
  onClose: () => void;
}

export function AdminPreviewModal({ target, onClose }: AdminPreviewModalProps) {
  const [resolvedPost, setResolvedPost] = useState<Post | null>(null);

  useEffect(() => {
    if (!target) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [target, onClose]);

  // Sign any authenticated draft media URLs strictly for this protected admin preview
  useEffect(() => {
    if (!target || target.kind !== 'post') {
      setResolvedPost(null);
      return;
    }

    let cancelled = false;
    const basePost = target.post;
    const hasAuthMedia = basePost.media.some(
      (item) => item.deliveryType === 'authenticated' && item.publicId
    );
    if (!hasAuthMedia) {
      setResolvedPost(basePost);
      return;
    }

    setResolvedPost(basePost);
    void Promise.all(
      basePost.media.map(async (item) => {
        if (item.deliveryType !== 'authenticated' || !item.publicId) return item;
        try {
          const signed = await getSignedDraftMediaPreview({
            publicId: item.publicId,
            resourceType: item.resourceType,
            format: item.format,
          });
          return {
            ...item,
            secureUrl: signed.signedUrl,
            thumbnailUrl: signed.thumbnailUrl ?? item.thumbnailUrl,
          };
        } catch {
          return item;
        }
      })
    ).then((signedMedia) => {
      if (!cancelled) {
        setResolvedPost({ ...basePost, media: signedMedia });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [target]);

  if (!target) return null;

  const heading =
    target.kind === 'post'
      ? target.post.status === 'draft'
        ? 'Draft Post Preview (Admin Only)'
        : 'Post Preview'
      : target.kind === 'member'
      ? 'Member Profile Preview'
      : target.kind === 'album'
      ? 'Album Card Preview'
      : 'Homepage Hero Preview';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#141414]">
        <div className="flex items-center justify-between gap-3 border-b border-[#292929] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#F5F3EC]">
            <Eye className="h-4 w-4 text-[#E64C36]" aria-hidden="true" />
            <span>{heading}</span>
            <span className="text-[#8A8A8A]">· Previewing does not publish</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          {target.kind === 'post' && resolvedPost ? (
            <div className="mx-auto max-w-[560px]">
              <FeedPostCard
                post={resolvedPost}
                membersById={target.membersById}
                albumsById={target.albumsById}
              />
            </div>
          ) : null}

          {target.kind === 'member' ? (
            <div className="mx-auto max-w-[260px] pointer-events-none">
              <MemberCard member={target.member} />
              {target.member.shortBio ? (
                <p className="mt-3 text-xs leading-relaxed text-[#A3A3A3]">
                  {target.member.shortBio}
                </p>
              ) : null}
            </div>
          ) : null}

          {target.kind === 'album' ? (
            <div className="mx-auto max-w-[300px] pointer-events-none">
              <AlbumCard album={target.album} showDescription />
            </div>
          ) : null}

          {target.kind === 'hero' ? (
            <div className="relative overflow-hidden rounded-md border border-[#292929] bg-[#101010]">
              {target.settings.heroPhoto ? (
                <MediaContainer
                  src={target.settings.heroPhoto.secureUrl}
                  alt={target.settings.heroTitle || target.settings.brandName}
                  aspectClass="aspect-[16/9]"
                  width={1200}
                />
              ) : (
                <div className="aspect-[16/9] w-full bg-[radial-gradient(circle_at_top_right,_rgba(230,76,54,0.16),_#101010_65%)]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#101010] via-[#101010]/55 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#F5F3EC]">
                  {target.settings.heroTitle || target.settings.brandName}
                </h2>
                <p className="mt-1 font-display text-base font-semibold text-[#F5F3EC]/90">
                  {target.settings.tagline}
                </p>
                {target.settings.heroSupportingText ? (
                  <p className="mt-1.5 max-w-md text-xs text-[#A3A3A3]">
                    {target.settings.heroSupportingText}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
