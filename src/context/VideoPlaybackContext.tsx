import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';

interface VideoPlaybackContextValue {
  registerPlayer: (id: string, pauseFn: () => void) => () => void;
  notifyPlay: (id: string) => void;
  pauseAllVideos: () => void;
}

const VideoPlaybackContext = createContext<VideoPlaybackContextValue | null>(
  null
);

/**
 * Ensures only one HTML5 video plays at a time across the entire application,
 * and pauses all active videos when the browser tab becomes hidden.
 */
export function VideoPlaybackProvider({ children }: { children: ReactNode }) {
  const playersRef = useRef<Map<string, () => void>>(new Map());
  const activeIdRef = useRef<string | null>(null);

  const registerPlayer = useCallback((id: string, pauseFn: () => void) => {
    playersRef.current.set(id, pauseFn);
    return () => {
      playersRef.current.delete(id);
      if (activeIdRef.current === id) {
        activeIdRef.current = null;
      }
    };
  }, []);

  const notifyPlay = useCallback((id: string) => {
    activeIdRef.current = id;
    for (const [otherId, pauseFn] of playersRef.current.entries()) {
      if (otherId !== id) {
        pauseFn();
      }
    }
  }, []);

  const pauseAllVideos = useCallback(() => {
    activeIdRef.current = null;
    for (const pauseFn of playersRef.current.values()) {
      pauseFn();
    }
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        pauseAllVideos();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [pauseAllVideos]);

  return (
    <VideoPlaybackContext.Provider
      value={{ registerPlayer, notifyPlay, pauseAllVideos }}
    >
      {children}
    </VideoPlaybackContext.Provider>
  );
}

export function useVideoPlaybackManager() {
  const ctx = useContext(VideoPlaybackContext);
  if (!ctx) {
    throw new Error(
      'useVideoPlaybackManager must be used within VideoPlaybackProvider'
    );
  }
  return ctx;
}
