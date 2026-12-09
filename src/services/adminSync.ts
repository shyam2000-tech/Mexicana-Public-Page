import { invalidateCacheByPrefix } from './queryCache';

export type CacheScope = 'posts' | 'members' | 'albums' | 'settings' | 'all';

/**
 * Invalidates relevant in-memory public query caches after an administrator mutation
 * so navigating back to the public website immediately fetches fresh Firestore data.
 */
export function syncPublicWebsiteCache(scopes: CacheScope | CacheScope[]): void {
  const list = Array.isArray(scopes) ? scopes : [scopes];
  for (const scope of list) {
    if (scope === 'all') {
      invalidateCacheByPrefix('posts:');
      invalidateCacheByPrefix('members:');
      invalidateCacheByPrefix('albums:');
      invalidateCacheByPrefix('settings:');
      return;
    }
    invalidateCacheByPrefix(`${scope}:`);
  }
}
