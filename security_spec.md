# MEXICANA — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Public Read-Only Boundary**: Unauthenticated visitors may ONLY read:
   - `posts/{postId}` where `status == "published"`
   - `members/{memberId}` where `isActive == true`
   - `albums/{albumId}` where `status == "published"`
   - `settings/website` (exact singleton document ID)
2. **Draft & Inactive Isolation**: Draft posts (`status == "draft"`), unpublished albums (`status == "draft"`), inactive members (`isActive == false`), private settings (`settings/{otherId}`), and admin documents (`admins/{uid}`) are strictly unreadable by public visitors and non-admin signed-in users.
3. **Single-Administrator UID Authorization**: Only a signed-in user with `request.auth.token.email_verified == true` AND an existing `admins/{request.auth.uid}` document may create, update, or delete content. Ordinary Firebase accounts cannot write anywhere.
4. **Admin Collection Immutability**: `admins/{adminId}` can never be created, updated, deleted, or listed via client SDK (`allow list, create, update, delete: if false;`), preventing self-escalation.
5. **Strict Schema, Volumetric Limits & Temporal Integrity**:
   - All document IDs match `^[a-zA-Z0-9_\-]+$` and `<= 128` chars.
   - Strict key allowlists (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) block ghost/shadow fields.
   - `createdAt` is immutable on update and must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
   - Arrays (`media <= 10`, `taggedMemberIds <= 20`, `socialLinks <= 8`) are strictly bounded and type-guarded.
   - Posts referencing a non-null `albumId` on create must reference an existing album document (`exists(...)`).
   - Deleting a member or album does not delete posts.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST Return PERMISSION_DENIED)

| # | Attack Vector | Target Path | Operation | Payload / Context | Expected Gate |
|---|---|---|---|---|---|
| 1 | Public write to posts | `/posts/post-1` | `create` | Unauthenticated valid post JSON | `isAdmin()` |
| 2 | Non-admin authenticated user write | `/posts/post-2` | `create` | Signed-in user not in `/admins/{uid}` | `isAdmin()` |
| 3 | Unverified email spoofing | `/posts/post-3` | `create` | UID in `/admins/{uid}` with `email_verified: false` | `isVerified()` |
| 4 | Self-assigned admin escalation | `/admins/attacker-uid` | `create` | `{ uid: "attacker-uid", isAdmin: true }` | `allow create: if false` |
| 5 | Public read of draft post | `/posts/draft-1` | `get` / `list` | Unauthenticated read where `status == "draft"` | `existing().status == 'published'` |
| 6 | Public read of inactive member | `/members/inactive-1` | `get` / `list` | Unauthenticated read where `isActive == false` | `existing().isActive == true` |
| 7 | Public read of unpublished album | `/albums/draft-album` | `get` / `list` | Unauthenticated read where `status == "draft"` | `existing().status == 'published'` |
| 8 | Public read of private settings doc | `/settings/private` | `get` | Unauthenticated read on `settingId != 'website'` | `settingId == 'website'` |
| 9 | Shadow / ghost field injection | `/posts/post-4` | `create` / `update` | Admin payload with extra `"isVerified": true` | `hasOnly(...)` / `affectedKeys().hasOnly(...)` |
| 10 | Value & resource poisoning (1MB string / >10 media) | `/posts/post-5` | `create` / `update` | Admin payload with `caption` > 2200 chars or 15 media items | `isValidPost(incoming())` |
| 11 | Client-forged timestamps / createdAt mutation | `/albums/alb-1` | `update` | Admin update changing `createdAt` or setting `updatedAt != request.time` | `incoming().createdAt == existing().createdAt && incoming().updatedAt == request.time` |
| 12 | Document ID poisoning / orphan album reference | `/posts/../../evil$id` or `albumId: "nonexistent"` | `create` | Malformed document ID or nonexistent `albumId` | `isValidId(postId)` + `exists(.../albums/$(incoming().albumId))` |
