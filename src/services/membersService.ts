import type { Member, SocialLink } from '../types';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

async function parseApiJson<T>(response: Response, fallbackError: string): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
}

export async function fetchActiveMembers(): Promise<Member[]> {
  return getOrFetch(
    'members:active',
    async () => {
      const response = await fetch('/api/members', {
        method: 'GET',
        cache: 'no-store',
      });
      const data = await parseApiJson<{ members: Member[] }>(
        response,
        'Unable to load members.'
      );
      return data.members ?? [];
    },
    60_000
  );
}

export async function fetchMemberByIdOrSlug(idOrSlug: string): Promise<Member | null> {
  const normalized = idOrSlug.trim();
  if (!normalized) return null;

  return getOrFetch(
    `members:id:${normalized}`,
    async () => {
      const response = await fetch(`/api/members/${encodeURIComponent(normalized)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (response.status === 404 || response.status === 400) {
        return null;
      }
      const data = await parseApiJson<{ member: Member }>(
        response,
        'Unable to load member.'
      );
      return data.member ?? null;
    },
    60_000
  );
}

export async function fetchMembersByIds(memberIds: string[]): Promise<Member[]> {
  if (!memberIds || memberIds.length === 0) return [];
  const active = await fetchActiveMembers();
  const idSet = new Set(memberIds);
  return active.filter((member) => idSet.has(member.id));
}

export interface MemberWriteInput {
  id: string;
  slug: string;
  name: string;
  nickname: string;
  description: string;
  profileImage: Member['avatar'];
  birthday: string | null;
  showBirthday: boolean;
  socialLinks: SocialLink[];
  displayOrder: number;
  isActive: boolean;
}

export async function fetchAllMembersAdmin(): Promise<Member[]> {
  const response = await fetch('/api/admin/members', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseApiJson<{ members: Member[] }>(
    response,
    'Unable to load members.'
  );
  return data.members ?? [];
}

export async function createMemberAdmin(input: MemberWriteInput): Promise<void> {
  const response = await fetch('/api/admin/members', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  await parseApiJson<{ member: Member }>(response, 'Failed to add member.');
  invalidateCacheByPrefix('members:');
}

export async function updateMemberAdmin(
  memberId: string,
  updates: Partial<Omit<MemberWriteInput, 'id'>>
): Promise<void> {
  const response = await fetch(`/api/admin/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify(updates),
  });
  await parseApiJson<{ member: Member }>(response, 'Failed to update member.');
  invalidateCacheByPrefix('members:');
}

export async function reorderMembersAdmin(orderedMemberIds: string[]): Promise<void> {
  const response = await fetch('/api/admin/members', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
    body: JSON.stringify({ orderedMemberIds }),
  });
  await parseApiJson<{ ok: boolean }>(response, 'Failed to reorder members.');
  invalidateCacheByPrefix('members:');
}

export async function deleteMemberAdmin(memberId: string): Promise<void> {
  const response = await fetch(`/api/admin/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  await parseApiJson<{ deleted: boolean }>(response, 'Failed to delete member.');
  invalidateCacheByPrefix('members:');
}

export async function deleteMemberWithCleanupAdmin(
  member: Member
): Promise<{ cleanupWarning?: string }> {
  const response = await fetch(`/api/admin/members/${encodeURIComponent(member.id)}`, {
    method: 'DELETE',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await parseApiJson<{ deleted: boolean; cleanupWarning?: string }>(
    response,
    'Failed to delete member.'
  );
  invalidateCacheByPrefix('members:');
  return { cleanupWarning: data.cleanupWarning };
}
