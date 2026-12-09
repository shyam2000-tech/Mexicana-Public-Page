import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useVideoPlayback } from '../../hooks/useVideoPlayback';
import type { MediaItem } from '../../types';
import { resolveVideoUrl } from '../../utils/interactive';
import { formatDuration, getMediaPreviewUrl } from '../../utils/media';
import { MediaErrorFallback } from '../ui/MediaErrorFallback';

interface VideoPlayerProps {
  item: MediaItem;
  alt: string;
  aspectClass?: string;
  isActive?: boolean;
  fit?: 'cover' | 'contain';
  onOpenFullscreen?: () => void;
  className?: string;
}

interface WebKitVideoElement extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
}

export function VideoPlayer({
  item,
  alt,
  aspectClass = 'aspect-[16/9]',
  isActive = true,
  fit = 'cover',
  onOpenFullscreen,
  className = '',
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { showToast } = useToast();

  const [hasInteracted, setHasInteracted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(item.duration ?? 0);
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const posterUrl = getMediaPreviewUrl(item, 960);
  const videoMaxWidth =
    typeof window !== 'undefined' && window.innerWidth < 768 ? 720 : 1280;
  const videoUrl = resolveVideoUrl(item.secureUrl, { maxWidth: videoMaxWidth });

  const handleAutoPause = useCallback(() => {
    setIsPlaying(false);
    setIsBuffering(false);
  }, []);

  const { markPlaying } = useVideoPlayback({
    videoRef,
    containerRef,
    isActive,
    onAutoPause: handleAutoPause,
  });

  useEffect(() => {
    setHasError(false);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(item.duration ?? 0);
    setHasInteracted(false);
  }, [videoUrl, item.duration]);

  const startPlayback = useCallback(async () => {
    setHasError(false);
    if (!hasInteracted) {
      setHasInteracted(true);
      setIsBuffering(true);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    try {
      if (video.paused) {
        markPlaying();
        setIsBuffering(true);
        await video.play();
        setIsPlaying(true);
        setIsBuffering(false);
      } else {
        video.pause();
        setIsPlaying(false);
      }
    } catch {
      setIsBuffering(false);
      setIsPlaying(false);
      setHasError(true);
      showToast('Unable to play this video right now', 'error');
    }
  }, [hasInteracted, markPlaying, showToast]);

  // Trigger initial playback immediately after mounting the <video> element on first click
  useEffect(() => {
    if (!hasInteracted || hasError) return;
    const video = videoRef.current;
    if (!video || !isActive) return;

    let cancelled = false;
    markPlaying();
    video
      .play()
      .then(() => {
        if (!cancelled) {
          setIsPlaying(true);
          setIsBuffering(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsBuffering(false);
          setIsPlaying(false);
          setHasError(true);
          showToast('Unable to play this video right now', 'error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hasInteracted, attempt, hasError, isActive, markPlaying, showToast]);

  const toggleMute = () => {
    const video = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (video) {
      video.muted = nextMuted;
    }
  };

  const handleSeek = (nextTime: number) => {
    const video = videoRef.current;
    setCurrentTime(nextTime);
    if (video && Number.isFinite(nextTime)) {
      video.currentTime = nextTime;
    }
  };

  const handleNativeFullscreen = () => {
    if (onOpenFullscreen) {
      onOpenFullscreen();
      return;
    }
    const video = videoRef.current as WebKitVideoElement | null;
    if (!video) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (video.requestFullscreen) {
      video.requestFullscreen().catch(() => {});
    } else if (video.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
    }
  };

  const handleRetry = () => {
    setHasError(false);
    setHasInteracted(true);
    setIsBuffering(true);
    setAttempt((prev) => prev + 1);
  };

  const safeDuration = duration > 0 ? duration : item.duration ?? 0;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden bg-[#121212] ${aspectClass} ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {hasError ? (
        <MediaErrorFallback
          kind="video"
          label="Video playback unavailable"
          onRetry={handleRetry}
        />
      ) : !hasInteracted ? (
        /* Poster-only state before interaction — downloads zero video bytes */
        <button
          type="button"
          onClick={startPlayback}
          aria-label={`Play video: ${alt}`}
          className="group relative block h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E64C36]"
        >
          <img
            src={posterUrl}
            alt={alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            style={{ objectPosition: item.focalPoint ?? 'center center' }}
            className={`h-full w-full ${
              fit === 'contain' ? 'object-contain' : 'object-cover'
            } transition-transform duration-500 ease-out group-hover:scale-[1.02]`}
          />
          <div
            className="absolute inset-0 flex items-center justify-center bg-[#101010]/20 transition-colors group-hover:bg-[#101010]/30"
            aria-hidden="true"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F5F3EC]/30 bg-[#101010]/80 text-[#F5F3EC] backdrop-blur-xs transition-transform duration-150 group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-[#F5F3EC]" />
            </span>
          </div>
          {safeDuration > 0 ? (
            <span
              className="pointer-events-none absolute right-2.5 bottom-2.5 rounded bg-[#101010]/80 px-2 py-0.5 font-mono text-[11px] font-medium text-[#F5F3EC] backdrop-blur-xs tabular-nums"
              aria-hidden="true"
            >
              {formatDuration(safeDuration)}
            </span>
          ) : null}
        </button>
      ) : (
        /* Active native HTML5 video with lightweight accessible controls */
        <div className="relative h-full w-full bg-[#0A0A0A]">
          <video
            key={`${videoUrl}-${attempt}`}
            ref={videoRef}
            src={videoUrl}
            poster={posterUrl}
            playsInline
            preload="metadata"
            muted={isMuted}
            onClick={startPlayback}
            onLoadedMetadata={(e) => {
              const vid = e.currentTarget;
              if (Number.isFinite(vid.duration) && vid.duration > 0) {
                setDuration(vid.duration);
              }
            }}
            onTimeUpdate={(e) => {
              setCurrentTime(e.currentTarget.currentTime);
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => {
              setIsPlaying(true);
              setIsBuffering(false);
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            onError={() => {
              setIsBuffering(false);
              setIsPlaying(false);
              setHasError(true);
              showToast('Unable to play this video right now', 'error');
            }}
            className={`h-full w-full cursor-pointer ${
              fit === 'contain' ? 'object-contain' : 'object-cover'
            }`}
          />

          {isBuffering ? (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#101010]/35"
              aria-label="Loading video"
            >
              <Loader2 className="h-7 w-7 animate-spin text-[#F5F3EC]" />
            </div>
          ) : !isPlaying ? (
            <button
              type="button"
              onClick={startPlayback}
              aria-label="Resume video"
              className="absolute inset-0 flex items-center justify-center bg-[#101010]/20 cursor-pointer"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F5F3EC]/30 bg-[#101010]/80 text-[#F5F3EC] backdrop-blur-xs">
                <Play className="ml-0.5 h-5 w-5 fill-[#F5F3EC]" />
              </span>
            </button>
          ) : null}

          {/* Lightweight unified video control bar */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0A0A0A]/90 via-[#0A0A0A]/55 to-transparent px-3 pt-6 pb-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startPlayback}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#F5F3EC] transition-colors hover:bg-[#F5F3EC]/15 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-[#F5F3EC]" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-[#F5F3EC]" aria-hidden="true" />
                )}
              </button>

              <span className="shrink-0 font-mono text-[11px] text-[#F5F3EC]/90 tabular-nums">
                {formatDuration(currentTime)}
              </span>

              <input
                type="range"
                min={0}
                max={safeDuration > 0 ? safeDuration : 1}
                step={0.1}
                value={Math.min(currentTime, safeDuration > 0 ? safeDuration : 1)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Seek video timeline"
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#F5F3EC]/25 accent-[#E64C36]"
              />

              <span className="shrink-0 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
                {formatDuration(safeDuration)}
              </span>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#F5F3EC] transition-colors hover:bg-[#F5F3EC]/15 cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNativeFullscreen}
                aria-label="Open full-screen playback"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#F5F3EC] transition-colors hover:bg-[#F5F3EC]/15 cursor-pointer"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
