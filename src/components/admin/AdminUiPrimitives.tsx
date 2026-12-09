import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, CircleDashed, Film, Image as ImageIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSignedDraftMediaPreview } from '../../services/mediaService';
import type { MediaItem } from '../../types';
import { getMediaPreviewUrl } from '../../utils/media';

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  countLabel?: string;
  actions?: ReactNode;
}

export function AdminPageHeader({
  title,
  subtitle,
  countLabel,
  actions,
}: AdminPageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[#292929] pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="font-display text-xl font-bold tracking-tight text-[#F5F3EC] sm:text-2xl">
            {title}
          </h1>
          {countLabel ? (
            <span className="font-mono text-xs text-[#8A8A8A] tabular-nums">
              {countLabel}
            </span>
          ) : null}
        </div>
        {subtitle ? (
          <p className="mt-1 text-xs text-[#A3A3A3]">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

interface SummaryCardProps {
  label: string;
  value: number | string;
  to?: string;
  detail?: string;
}

export function SummaryCard({ label, value, to, detail }: SummaryCardProps) {
  const inner = (
    <div className="flex flex-col justify-between rounded-md border border-[#292929] bg-[#181818] p-4 transition-colors hover:border-[#3A3A3A]">
      <span className="text-xs font-medium text-[#A3A3A3]">{label}</span>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-display text-2xl font-bold tracking-tight text-[#F5F3EC] tabular-nums">
          {value}
        </span>
        {detail ? (
          <span className="font-mono text-[11px] text-[#737373] tabular-nums">
            {detail}
          </span>
        ) : null}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block focus-visible:outline-2 focus-visible:outline-[#E64C36]">
        {inner}
      </Link>
    );
  }
  return inner;
}

export type AdminStatusVariant = 'published' | 'draft' | 'active' | 'inactive';

export function StatusIndicator({ status }: { status: AdminStatusVariant }) {
  const isPositive = status === 'published' || status === 'active';
  const label =
    status === 'published'
      ? 'Published'
      : status === 'draft'
      ? 'Draft'
      : status === 'active'
      ? 'Active'
      : 'Inactive';

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
        isPositive ? 'text-[#86EFAC]' : 'text-[#A3A3A3]'
      }`}
    >
      {isPositive ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

export function FormError({ message, id }: { message: string | null | undefined; id?: string }) {
  if (!message) return null;
  return (
    <div
      id={id}
      role="alert"
      className="flex items-start gap-2 rounded-md border border-[#E64C36]/40 bg-[#E64C36]/10 px-3 py-2 text-xs leading-relaxed text-[#F5F3EC]"
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E64C36]" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function AdminLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 w-full animate-pulse rounded-md border border-[#292929]/70 bg-[#181818]"
        />
      ))}
    </div>
  );
}

const signedPreviewCache = new Map<string, { signedUrl: string; thumbnailUrl: string | null }>();

/**
 * Renders a compact thumbnail for either public (`upload`) or confidential draft
 * (`authenticated`) Cloudinary media items inside the administrator panel.
 */
export function AdminMediaThumb({
  media,
  sizeClass = 'h-12 w-12',
  alt = '',
}: {
  media: MediaItem | null | undefined;
  sizeClass?: string;
  alt?: string;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!media) {
      setResolvedUrl('');
      return;
    }

    if (media.deliveryType !== 'authenticated') {
      setResolvedUrl(getMediaPreviewUrl(media, 320));
      return;
    }

    const cacheKey = `${media.publicId}:${media.resourceType}`;
    const cached = signedPreviewCache.get(cacheKey);
    if (cached) {
      setResolvedUrl(
        media.resourceType === 'video' ? cached.thumbnailUrl || '' : cached.signedUrl
      );
      return;
    }

    let cancelled = false;
    void getSignedDraftMediaPreview({
      publicId: media.publicId,
      resourceType: media.resourceType,
      format: media.format,
    })
      .then((res) => {
        signedPreviewCache.set(cacheKey, res);
        if (!cancelled) {
          setResolvedUrl(
            media.resourceType === 'video' ? res.thumbnailUrl || '' : res.signedUrl
          );
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [media]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded border border-[#292929] bg-[#141414] ${sizeClass}`}
    >
      {media && resolvedUrl && !failed ? (
        <img
          src={resolvedUrl}
          alt={alt || media.altText || 'Media thumbnail'}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[#525252]">
          {media?.resourceType === 'video' ? (
            <Film className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
      )}
      {media?.resourceType === 'video' ? (
        <span
          aria-label="Video"
          className="absolute right-1 bottom-1 rounded bg-black/75 p-0.5 text-[#F5F3EC]"
        >
          <Film className="h-2.5 w-2.5" aria-hidden="true" />
        </span>
      ) : null}
    </div>
  );
}
