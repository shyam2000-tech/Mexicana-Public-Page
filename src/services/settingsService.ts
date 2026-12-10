import type { SiteSettings } from '../types';
import { DEFAULT_SITE_SETTINGS } from './dataDefaults';

const DB_UNAVAILABLE_ERROR =
  'Database connectivity is temporarily unavailable during the MongoDB migration.';

/**
 * Returns neutral MEXICANA defaults until MongoDB integration is completed.
 */
export async function fetchWebsiteSettings(): Promise<SiteSettings> {
  return DEFAULT_SITE_SETTINGS;
}

export async function updateWebsiteSettingsAdmin(
  _payload: Omit<SiteSettings, 'updatedAt'>
): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}
