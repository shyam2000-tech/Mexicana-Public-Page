import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { useVideoPlaybackManager } from '../../context/VideoPlaybackContext';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import { DesktopNav } from './DesktopNav';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHeader } from './MobileHeader';

interface PublicLayoutProps {
  children: ReactNode;
}

const scrollPositions = new Map<string, number>();

export function PublicLayout({ children }: PublicLayoutProps) {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const { pauseAllVideos } = useVideoPlaybackManager();
  const { isOpen: viewerOpen, closeViewer } = useMediaViewer();

  const routeKey = `${pathname}${search}`;
  const currentKeyRef = useRef(routeKey);

  // Track active scroll position continuously for clean POP back-navigation restoration
  useEffect(() => {
    currentKeyRef.current = routeKey;
    let rafId = 0;

    const onScroll = () => {
      if (document.body.style.position === 'fixed') return;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        scrollPositions.set(currentKeyRef.current, window.scrollY);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [routeKey]);

  // Pause active playback, close open lightbox, and manage scroll restoration on route change
  useEffect(() => {
    pauseAllVideos();
    if (viewerOpen) {
      closeViewer();
    }

    if (navigationType === 'POP') {
      const savedY = scrollPositions.get(routeKey);
      if (savedY !== undefined && savedY > 0) {
        const raf = window.requestAnimationFrame(() => {
          window.scrollTo({ top: savedY, behavior: 'instant' as ScrollBehavior });
        });
        return () => window.cancelAnimationFrame(raf);
      }
      return;
    }

    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [routeKey, navigationType, pauseAllVideos]);

  return (
    <div className="flex min-h-dvh flex-col bg-[#101010] text-[#F5F3EC]">
      <DesktopNav />
      <MobileHeader />
      <main className="flex-1">{children}</main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
