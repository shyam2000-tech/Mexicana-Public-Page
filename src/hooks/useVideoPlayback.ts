import { useCallback, useEffect, useId, type RefObject } from 'react';
import { useVideoPlaybackManager } from '../context/VideoPlaybackContext';

interface UseVideoPlaybackOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  containerRef: RefObject<HTMLElement | null>;
  isActive?: boolean;
  onAutoPause?: () => void;
}

/**
 * Coordinates single-active playback across the app and automatically pauses
 * videos when they leave the visible viewport or become inactive in a carousel.
 */
export function useVideoPlayback({
  videoRef,
  containerRef,
  isActive = true,
  onAutoPause,
}: UseVideoPlaybackOptions) {
  const playerId = useId();
  const { registerPlayer, notifyPlay } = useVideoPlaybackManager();

  const pauseSelf = useCallback(() => {
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
      onAutoPause?.();
    }
  }, [videoRef, onAutoPause]);

  // Register with global single-video manager
  useEffect(() => {
    return registerPlayer(playerId, pauseSelf);
  }, [playerId, registerPlayer, pauseSelf]);

  // Pause immediately when carousel slide is no longer active
  useEffect(() => {
    if (!isActive) {
      pauseSelf();
    }
  }, [isActive, pauseSelf]);

  // Pause automatically when leaving the visible viewport
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting) {
          pauseSelf();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef, pauseSelf]);

  const markPlaying = useCallback(() => {
    notifyPlay(playerId);
  }, [notifyPlay, playerId]);

  return {
    playerId,
    markPlaying,
    pauseSelf,
  };
}
