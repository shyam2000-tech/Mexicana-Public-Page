import type { Member, SocialLink } from '../types';

const DB_UNAVAILABLE_ERROR =
  'Database connectivity is temporarily unavailable during the MongoDB migration.';

export async function fetchActiveMembers(): Promise<Member[]> {
  return [];
}

export async function fetchMemberByIdOrSlug(_idOrSlug: string): Promise<Member | null> {
  return null;
}

export async function fetchMembersByIds(_memberIds: string[]): Promise<Member[]> {
  return [];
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

export async function createMemberAdmin(_input: MemberWriteInput): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function updateMemberAdmin(
  _memberId: string,
  _updates: Partial<Omit<MemberWriteInput, 'id'>>
): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function fetchAllMembersAdmin(): Promise<Member[]> {
  return [];
}

export async function reorderMembersAdmin(_orderedMemberIds: string[]): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function deleteMemberAdmin(_memberId: string): Promise<void> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}

export async function deleteMemberWithCleanupAdmin(
  _member: Member
): Promise<{ cleanupWarning?: string }> {
  throw new Error(DB_UNAVAILABLE_ERROR);
}
