import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from '../lib/firestoreErrors';
import type { Member, SocialLink } from '../types';
import {
  mapMemberDoc,
  SCHEMA_LIMITS,
  serializeMediaForFirestore,
  serializeSocialLinksForFirestore,
} from './firestoreConverters';
import { deleteCloudinaryMedia } from './mediaService';
import { getOrFetch, invalidateCacheByPrefix } from './queryCache';

const MEMBERS_COLLECTION = 'members';
const MAX_MEMBERS_LIMIT = 50;

function isMissingIndexError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('requires an index') || msg.includes('failed-precondition');
}

/**
 * Fetches all active public member profiles ordered by displayOrder.
 * Bounded to 50 documents (MEXICANA has ~12 members).
 */
export async function fetchActiveMembers(): Promise<Member[]> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const firestore = db;

  return getOrFetch(
    'members:active',
    async () => {
      try {
        const q = query(
          collection(firestore, MEMBERS_COLLECTION),
          where('isActive', '==', true),
          orderBy('displayOrder', 'asc'),
          limit(MAX_MEMBERS_LIMIT)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) =>
          mapMemberDoc(d.id, d.data() as Record<string, unknown>)
        );
      } catch (error) {
        // Fallback to single-field indexed query if composite index is still building
        if (isMissingIndexError(error)) {
          console.warn(
            '[MEXICANA] Firestore composite index for members(isActive, displayOrder) is not active yet. Deploy firestore.indexes.json for optimal query performance.'
          );
          try {
            const fallbackQuery = query(
              collection(firestore, MEMBERS_COLLECTION),
              where('isActive', '==', true),
              limit(MAX_MEMBERS_LIMIT)
            );
            const fallbackSnap = await getDocs(fallbackQuery);
            return fallbackSnap.docs
              .map((d) => mapMemberDoc(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => a.displayOrder - b.displayOrder);
          } catch (fallbackError) {
            handleFirestoreError(fallbackError, OperationType.LIST, MEMBERS_COLLECTION);
          }
        }
        handleFirestoreError(error, OperationType.LIST, MEMBERS_COLLECTION);
      }
    },
    90_000
  );
}

/**
 * Fetches a single active member profile by slug or Firestore document ID.
 * Returns null if missing or inactive.
 */
export async function fetchMemberByIdOrSlug(idOrSlug: string): Promise<Member | null> {
  const normalized = idOrSlug.trim();
  if (!normalized) return null;

  if (!db) {
    throw new Error('firebase-not-configured');
  }

  // First check cached active members list (avoids extra Firestore read when navigating from list)
  const activeMembers = await fetchActiveMembers();
  const matched = activeMembers.find(
    (member) => member.slug === normalized || member.id === normalized
  );
  if (matched) return matched;

  // Direct ID lookup fallback if ID matches valid format
  if (!SCHEMA_LIMITS.idPattern.test(normalized)) {
    return null;
  }

  try {
    const snap = await getDoc(doc(db, MEMBERS_COLLECTION, normalized));
    if (!snap.exists()) return null;
    const mapped = mapMemberDoc(snap.id, snap.data() as Record<string, unknown>);
    return mapped.isActive ? mapped : null;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `${MEMBERS_COLLECTION}/${normalized}`);
  }
}

/**
 * Resolves a list of taggedMemberIds against active public member profiles.
 * Gracefully ignores missing or inactive references (deleting a member never breaks posts).
 */
export async function fetchMembersByIds(memberIds: string[]): Promise<Member[]> {
  if (!memberIds || memberIds.length === 0) return [];
  const active = await fetchActiveMembers();
  const idSet = new Set(memberIds);
  return active.filter((member) => idSet.has(member.id));
}

// -----------------------------------------------------------------------------
// Administrator-only mutation helpers (prepared for Step 7; gated by auth + rules)
// -----------------------------------------------------------------------------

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

export async function createMemberAdmin(input: MemberWriteInput): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${MEMBERS_COLLECTION}/${input.id}`;
  const showBirthday = Boolean(input.showBirthday);
  try {
    await setDoc(doc(db, MEMBERS_COLLECTION, input.id), {
      slug: input.slug.trim().slice(0, SCHEMA_LIMITS.slugMaxLength),
      name: input.name.trim().slice(0, SCHEMA_LIMITS.memberNameMaxLength),
      nickname: input.nickname.trim().slice(0, SCHEMA_LIMITS.memberNicknameMaxLength),
      description: input.description.trim().slice(0, SCHEMA_LIMITS.memberDescriptionMaxLength),
      profileImage: serializeMediaForFirestore(input.profileImage, 0),
      birthday: showBirthday ? input.birthday : null,
      showBirthday,
      socialLinks: serializeSocialLinksForFirestore(
        input.socialLinks,
        SCHEMA_LIMITS.memberMaxSocialLinks
      ),
      displayOrder: Math.max(0, Math.round(input.displayOrder)),
      isActive: Boolean(input.isActive),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Store hidden birthday exclusively in admin-only private/details subcollection
    if (!showBirthday && input.birthday) {
      await setDoc(doc(db, MEMBERS_COLLECTION, input.id, 'private', 'details'), {
        birthday: input.birthday,
        updatedAt: serverTimestamp(),
      });
    }

    invalidateCacheByPrefix('members:');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberAdmin(
  memberId: string,
  updates: Partial<Omit<MemberWriteInput, 'id'>>
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${MEMBERS_COLLECTION}/${memberId}`;
  const sanitizedUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.slug === 'string') {
    sanitizedUpdates.slug = updates.slug.trim().slice(0, SCHEMA_LIMITS.slugMaxLength);
  }
  if (typeof updates.name === 'string') {
    sanitizedUpdates.name = updates.name.trim().slice(0, SCHEMA_LIMITS.memberNameMaxLength);
  }
  if (typeof updates.nickname === 'string') {
    sanitizedUpdates.nickname = updates.nickname.trim().slice(0, SCHEMA_LIMITS.memberNicknameMaxLength);
  }
  if (typeof updates.description === 'string') {
    sanitizedUpdates.description = updates.description.trim().slice(0, SCHEMA_LIMITS.memberDescriptionMaxLength);
  }
  if ('profileImage' in updates) {
    sanitizedUpdates.profileImage = serializeMediaForFirestore(updates.profileImage, 0);
  }
  if ('birthday' in updates) {
    sanitizedUpdates.birthday = updates.showBirthday === false ? null : updates.birthday ?? null;
  }
  if (typeof updates.showBirthday === 'boolean') {
    sanitizedUpdates.showBirthday = updates.showBirthday;
    if (!updates.showBirthday) {
      sanitizedUpdates.birthday = null;
    }
  }
  if (updates.socialLinks) {
    sanitizedUpdates.socialLinks = serializeSocialLinksForFirestore(
      updates.socialLinks,
      SCHEMA_LIMITS.memberMaxSocialLinks
    );
  }
  if (typeof updates.displayOrder === 'number') {
    sanitizedUpdates.displayOrder = Math.max(0, Math.round(updates.displayOrder));
  }
  if (typeof updates.isActive === 'boolean') {
    sanitizedUpdates.isActive = updates.isActive;
  }
  try {
    await updateDoc(doc(db, MEMBERS_COLLECTION, memberId), sanitizedUpdates);

    // Sync private birthday subcollection when showBirthday or birthday was updated
    if ('showBirthday' in updates || 'birthday' in updates) {
      const privateRef = doc(db, MEMBERS_COLLECTION, memberId, 'private', 'details');
      if (updates.showBirthday === false && updates.birthday) {
        await setDoc(privateRef, {
          birthday: updates.birthday,
          updatedAt: serverTimestamp(),
        });
      } else if (updates.showBirthday === true || updates.birthday === null) {
        await deleteDoc(privateRef).catch(() => {});
      }
    }

    invalidateCacheByPrefix('members:');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Fetches all members (active and inactive) for the administrator panel,
 * including any hidden birthdays stored in members/{id}/private/details.
 */
export async function fetchAllMembersAdmin(): Promise<Member[]> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const firestore = db;
  try {
    const q = query(
      collection(firestore, MEMBERS_COLLECTION),
      orderBy('displayOrder', 'asc'),
      limit(MAX_MEMBERS_LIMIT)
    );
    const snap = await getDocs(q);
    const members = snap.docs.map((d) =>
      mapMemberDoc(d.id, d.data() as Record<string, unknown>)
    );

    // Hydrate private birthdays for members whose showBirthday is false
    const hydrated = await Promise.all(
      members.map(async (member) => {
        if (member.showBirthday || member.birthday) return member;
        try {
          const privSnap = await getDoc(
            doc(firestore, MEMBERS_COLLECTION, member.id, 'private', 'details')
          );
          if (privSnap.exists()) {
            const rawPriv = privSnap.data() as Record<string, unknown>;
            if (typeof rawPriv.birthday === 'string') {
              return { ...member, birthday: rawPriv.birthday };
            }
          }
        } catch {
          // Ignore missing private details
        }
        return member;
      })
    );

    return hydrated;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MEMBERS_COLLECTION);
  }
}

/**
 * Persists a new member display order atomically via Firestore batch write.
 */
export async function reorderMembersAdmin(orderedMemberIds: string[]): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const batch = writeBatch(db);
  orderedMemberIds.forEach((memberId, index) => {
    batch.update(doc(db!, MEMBERS_COLLECTION, memberId), {
      displayOrder: index + 1,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
    invalidateCacheByPrefix('members:');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, MEMBERS_COLLECTION);
  }
}

/**
 * Deletes only the member document (and private details); never cascades deletion
 * to posts where the member was tagged. Cleans up avatar in Cloudinary if unreferenced.
 */
export async function deleteMemberAdmin(memberId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Administrator sign-in is required.');
  }
  const path = `${MEMBERS_COLLECTION}/${memberId}`;
  try {
    await deleteDoc(doc(db, MEMBERS_COLLECTION, memberId, 'private', 'details')).catch(() => {});
    await deleteDoc(doc(db, MEMBERS_COLLECTION, memberId));
    invalidateCacheByPrefix('members:');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMemberWithCleanupAdmin(
  member: Member
): Promise<{ deletedMember: boolean; cleanupWarning?: string }> {
  await deleteMemberAdmin(member.id);

  if (member.avatar?.publicId && member.avatar.publicId.startsWith('mexicana/')) {
    try {
      await deleteCloudinaryMedia({
        publicId: member.avatar.publicId,
        resourceType: member.avatar.resourceType,
        deliveryType: member.avatar.deliveryType,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Profile image cleanup failed.';
      if (!msg.toLowerCase().includes('still referenced')) {
        return { deletedMember: true, cleanupWarning: msg };
      }
    }
  }

  return { deletedMember: true };
}
