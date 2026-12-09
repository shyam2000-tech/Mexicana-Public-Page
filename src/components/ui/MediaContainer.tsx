import { useLayoutEffect, useRef, useState } from 'react';
import { buildResponsiveSrcSet, resolveMediaUrl } from '../../utils/media';
import { MediaErrorFallback } from './MediaErrorFallback';

interface MediaContainerProps {
  src: string;
  alt: string;
  aspectClass?: string;
  width?: number;
  sizes?: string;
  priority?: boolean;
  focalPoint?: string;
  hoverZoom?: boolean;
  trimEdge?: boolean;
  className?: string;
  imgClassName?: string;
  onLoadError?: () => void;
}

export function MediaContainer({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  width = 960,
  sizes,
  priority = false,
  focalPoint = 'center center',
  hoverZoom = false,
  trimEdge = false,
  className = '',
  imgClassName = '',
  onLoadError,
}: MediaContainerProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const resolvedSrc = resolveMediaUrl(src, { width });
  const responsiveWidths =
    width >= 1400
      ? [640, 1280, 1920]
      : width >= 800
      ? [400, 800, 1200]
      : [240, 400, 640];
  const srcSet = buildResponsiveSrcSet(src, responsiveWidths);
  const resolvedSizes =
    sizes ??
    (width >= 1400
      ? '100vw'
      : width >= 800
      ? '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 800px'
      : '(max-width: 640px) 50vw, 400px');

  // Immediately reveal cached images on mount/filter-change without sticking at opacity-0
  useLayoutEffect(() => {
    setFailed(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [resolvedSrc, attempt]);

  const handleRetry = () => {
    setFailed(false);
    setLoaded(false);
    setAttempt((prev) => prev + 1);
  };

  return (
    <div
      className={`relative overflow-hidden bg-[#181818] ${aspectClass} ${className}`}
    >
      {!loaded && !failed ? (
        <div
          className="absolute inset-0 animate-pulse bg-[#1A1A1A]"
          aria-hidden="true"
        />
      ) : null}

      {!failed && resolvedSrc ? (
        <img
          ref={imgRef}
          key={`${resolvedSrc}-${attempt}`}
          src={resolvedSrc}
          srcSet={srcSet}
          sizes={srcSet ? resolvedSizes : undefined}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setFailed(true);
            onLoadError?.();
          }}
          style={{ objectPosition: focalPoint }}
          className={[
            'h-full w-full object-cover transition-[transform,opacity] duration-300 ease-out',
            loaded ? 'opacity-100' : 'opacity-0',
            trimEdge ? 'scale-[1.05]' : '',
            hoverZoom
              ? trimEdge
                ? 'group-hover:scale-[1.09]'
                : 'group-hover:scale-[1.04]'
              : '',
            imgClassName,
          ].join(' ')}
        />
      ) : (
        <MediaErrorFallback
          kind="image"
          label="Photograph unavailable"
          onRetry={resolvedSrc ? handleRetry : undefined}
        />
      )}
    </div>
  );
}
