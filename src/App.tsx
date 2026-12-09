import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminRouteGuard } from './components/admin/AdminRouteGuard';
import { PublicLayout } from './components/layout/PublicLayout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { PageContainer } from './components/ui/PageContainer';
import { PostCardSkeleton } from './components/ui/Skeletons';
import { ToastContainer } from './components/ui/ToastContainer';
import { AuthProvider } from './context/AuthContext';
import { MediaViewerProvider, useMediaViewerContext } from './context/MediaViewerContext';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { ToastProvider } from './context/ToastContext';
import { VideoPlaybackProvider } from './context/VideoPlaybackContext';
import HomePage from './pages/HomePage';

const FeedPage = lazy(() => import('./pages/FeedPage'));
const PostDetailPage = lazy(() => import('./pages/PostDetailPage'));
const GalleryPage = lazy(() => import('./pages/GalleryPage'));
const MembersPage = lazy(() => import('./pages/MembersPage'));
const MemberProfilePage = lazy(() => import('./pages/MemberProfilePage'));
const AlbumsPage = lazy(() => import('./pages/AlbumsPage'));
const AlbumDetailPage = lazy(() => import('./pages/AlbumDetailPage'));
const MemoriesPage = lazy(() => import('./pages/MemoriesPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminPostsPage = lazy(() => import('./pages/admin/AdminPostsPage'));
const AdminPostCreatePage = lazy(() => import('./pages/admin/AdminPostCreatePage'));
const AdminPostEditPage = lazy(() => import('./pages/admin/AdminPostEditPage'));
const AdminMembersPage = lazy(() => import('./pages/admin/AdminMembersPage'));
const AdminAlbumsPage = lazy(() => import('./pages/admin/AdminAlbumsPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const MediaViewer = lazy(() =>
  import('./components/media/MediaViewer').then((m) => ({ default: m.MediaViewer }))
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

function RouteFallback() {
  return (
    <PageContainer className="py-24">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <PostCardSkeleton />
        <PostCardSkeleton />
        <PostCardSkeleton />
      </div>
    </PageContainer>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <SiteSettingsProvider>
            <ToastProvider>
              <VideoPlaybackProvider>
                <MediaViewerProvider>
                  <BrowserRouter>
                    <Suspense fallback={<RouteFallback />}>
                      <Routes>
                        <Route
                          path="/"
                          element={
                            <PublicLayout>
                              <HomePage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/feed"
                          element={
                            <PublicLayout>
                              <FeedPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/feed/:postId"
                          element={
                            <PublicLayout>
                              <PostDetailPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/post/:postId"
                          element={<Navigate to="/feed" replace />}
                        />
                        <Route
                          path="/gallery"
                          element={
                            <PublicLayout>
                              <GalleryPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/members"
                          element={
                            <PublicLayout>
                              <MembersPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/members/:memberId"
                          element={
                            <PublicLayout>
                              <MemberProfilePage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/albums"
                          element={
                            <PublicLayout>
                              <AlbumsPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/albums/:albumId"
                          element={
                            <PublicLayout>
                              <AlbumDetailPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/memories"
                          element={
                            <PublicLayout>
                              <MemoriesPage />
                            </PublicLayout>
                          }
                        />
                        <Route
                          path="/about"
                          element={
                            <PublicLayout>
                              <AboutPage />
                            </PublicLayout>
                          }
                        />

                        {/* Dedicated minimal administrator login */}
                        <Route path="/admin/login" element={<AdminLoginPage />} />

                        {/* Protected single-administrator routes */}
                        <Route element={<AdminRouteGuard />}>
                          <Route element={<AdminLayout />}>
                            <Route path="/admin" element={<AdminDashboardPage />} />
                            <Route path="/admin/posts" element={<AdminPostsPage />} />
                            <Route
                              path="/admin/posts/create"
                              element={<AdminPostCreatePage />}
                            />
                            <Route
                              path="/admin/posts/:postId/edit"
                              element={<AdminPostEditPage />}
                            />
                            <Route path="/admin/members" element={<AdminMembersPage />} />
                            <Route path="/admin/albums" element={<AdminAlbumsPage />} />
                            <Route
                              path="/admin/settings"
                              element={<AdminSettingsPage />}
                            />
                          </Route>
                        </Route>

                        <Route
                          path="*"
                          element={
                            <PublicLayout>
                              <NotFoundPage />
                            </PublicLayout>
                          }
                        />
                      </Routes>
                    </Suspense>

                    <LazyMediaViewer />
                    <ToastContainer />
                  </BrowserRouter>
                </MediaViewerProvider>
              </VideoPlaybackProvider>
            </ToastProvider>
          </SiteSettingsProvider>
        </AuthProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
