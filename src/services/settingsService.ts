import type { SiteSettings } from '../types';
import { DEFAULT_SITE_SETTINGS } from './dataDefaults';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

export async function fetchWebsiteSettings(): Promise<SiteSettings> {
  return getOrFetch(
    'settings:website',
    async () => {
      try {
        const response = await fetch('/api/settings', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!response.ok) {
          return DEFAULT_SITE_SETTINGS;
        }
        const data = (await response.json().catch(() => ({}))) as {
          settings?: SiteSettings;
        };
        return data.settings ?? DEFAULT_SITE_SETTINGS;
      } catch {
        return DEFAULT_SITE_SETTINGS;
      }
    },
    60_000
  );
}

export async function fetchAdminWebsiteSettings(): Promise<SiteSettings> {
  const response = await fetch('/api/admin/settings', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = (await response.json().catch(() => ({}))) as {
    settings?: SiteSettings;
    error?: string;
  };
  if (!response.ok || !data.settings) {
    throw new Error(data.error || 'Failed to load website settings.');
  }
  return data.settings;
}

export async function updateWebsiteSettingsAdmin(
  payload: Omit<SiteSettings, 'updatedAt'>
): Promise<SiteSettings> {
  const response = await fetch('/api/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    settings?: SiteSettings;
    error?: string;
  };
  if (!response.ok || !data.settings) {
    throw new Error(data.error || 'Failed to save website settings.');
  }
  invalidateCacheByPrefix('settings:');
  return data.settings;
}
