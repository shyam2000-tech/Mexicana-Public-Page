'use client';

import { lazy, Suspense, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ToastContainer } from './ui/ToastContainer';
import { AuthProvider } from '../context/AuthContext';
import { MediaViewerProvider, useMediaViewerContext } from '../context/MediaViewerContext';
import { SiteSettingsProvider } from '../context/SiteSettingsContext';
import { ToastProvider } from '../context/ToastContext';
import { VideoPlaybackProvider } from '../context/VideoPlaybackContext';

const MediaViewer = lazy(() =>
  import('./media/MediaViewer').then((m) => ({ default: m.MediaViewer }))
);

function LazyMediaViewer() {
  const { isOpen } = useMediaViewerContext();
  if (!isOpen) return null;
  return (
    <Suspense fallback={null}>
      <MediaViewer />
    </Suspense>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <SiteSettingsProvider>
            <ToastProvider>
              <VideoPlaybackProvider>
                <MediaViewerProvider>
                  <Suspense fallback={null}>{children}</Suspense>
                  <LazyMediaViewer />
                  <ToastContainer />
                </MediaViewerProvider>
              </VideoPlaybackProvider>
            </ToastProvider>
          </SiteSettingsProvider>
        </AuthProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
