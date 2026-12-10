import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ADMIN_COOKIE_NAME,
  getAdminAuthConfig,
  verifyAdminSessionJwt,
} from '@/server/auth';
import { AdminProtectedShell } from '../../../components/admin/AdminProtectedShell';

export const dynamic = 'force-dynamic';

export default async function ProtectedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const config = getAdminAuthConfig();
  if (!config.configured) {
    redirect('/admin/login');
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value ?? '';
  const session = token
    ? await verifyAdminSessionJwt(token, config.jwtSecret, config.email)
    : null;

  if (!session) {
    redirect('/admin/login');
  }

  return <AdminProtectedShell>{children}</AdminProtectedShell>;
}
