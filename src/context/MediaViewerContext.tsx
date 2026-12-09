import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { MediaItem } from '../types';
import { getStepIndex } from '../utils/interactive';
import { useVideoPlaybackManager } from './VideoPlaybackContext';

export interface ViewerMediaItem {
  id: string;
  media: MediaItem;
  caption?: string;
  memoryDate?: string;
  location?: string | null;
  postId?: string;
  albumTitle?: string | null;
}

interface MediaViewerState {
  isOpen: boolean;
  items: ViewerMediaItem[];
  currentIndex: number;
}

interface OpenViewerParams {
  items: ViewerMediaItem[];
  initialIndex?: number;
  triggerElement?: HTMLElement | null;
}

interface MediaViewerContextValue {
  isOpen: boolean;
  items: ViewerMediaItem[];
  currentIndex: number;
  openViewer: (params: OpenViewerParams) => void;
  closeViewer: () => void;
  setIndex: (index: number) => void;
  step: (delta: number) => void;
}

const MediaViewerContext = createContext<MediaViewerContextValue | null>(null);

export function MediaViewerProvider({ children }: { children: ReactNode }) {
  const { pauseAllVideos } = useVideoPlaybackManager();
  const triggerRef = useRef<HTMLElement | null>(null);

  const [state, setState] = useState<MediaViewerState>({
    isOpen: false,
    items: [],
    currentIndex: 0,
  });

  const openViewer = useCallback(
    ({ items, initialIndex = 0, triggerElement }: OpenViewerParams) => {
      if (items.length === 0) return;
      pauseAllVideos();
      triggerRef.current =
        triggerElement ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      const safeIndex = Math.min(items.length - 1, Math.max(0, initialIndex));
      setState({
        isOpen: true,
        items,
        currentIndex: safeIndex,
      });
    },
    [pauseAllVideos]
  );

  const closeViewer = useCallback(() => {
    pauseAllVideos();
    setState((prev) => ({
      ...prev,
      isOpen: false,
    }));
    const target = triggerRef.current;
    triggerRef.current = null;
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
      });
    }
  }, [pauseAllVideos]);

  const setIndex = useCallback(
    (index: number) => {
      pauseAllVideos();
      setState((prev) => ({
        ...prev,
        currentIndex: Math.min(prev.items.length - 1, Math.max(0, index)),
      }));
    },
    [pauseAllVideos]
  );

  const step = useCallback(
    (delta: number) => {
      pauseAllVideos();
      setState((prev) => ({
        ...prev,
        currentIndex: getStepIndex(prev.currentIndex, prev.items.length, delta),
      }));
    },
    [pauseAllVideos]
  );

  return (
    <MediaViewerContext.Provider
      value={{
        isOpen: state.isOpen,
        items: state.items,
        currentIndex: state.currentIndex,
        openViewer,
        closeViewer,
        setIndex,
        step,
      }}
    >
      {children}
    </MediaViewerContext.Provider>
  );
}

export function useMediaViewerContext() {
  const ctx = useContext(MediaViewerContext);
  if (!ctx) {
    throw new Error(
      'useMediaViewerContext must be used within MediaViewerProvider'
    );
  }
  return ctx;
}
