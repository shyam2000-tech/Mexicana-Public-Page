'use client';

import type { ReactNode } from 'react';
import { AdminLayout } from './AdminLayout';
import { AdminRouteGuard } from './AdminRouteGuard';

export function AdminProtectedShell({ children }: { children: ReactNode }) {
  return (
    <AdminRouteGuard>
      <AdminLayout>{children}</AdminLayout>
    </AdminRouteGuard>
  );
}
