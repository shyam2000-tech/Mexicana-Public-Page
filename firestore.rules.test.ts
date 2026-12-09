import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadRules(): string {
  return fs.readFileSync(RULES_PATH, 'utf8');
}

function loadBlueprint() {
  return JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8'));
}

test('Firestore rules exist, use rules_version 2, and begin with default-deny catch-all', () => {
  const rules = loadRules();
  assert.match(rules, /rules_version\s*=\s*'2';/);
  const catchAllIndex = rules.indexOf('match /{document=**}');
  const postsIndex = rules.indexOf('match /posts/{postId}');
  assert.ok(catchAllIndex > -1, 'Global catch-all match block must exist');
  assert.ok(catchAllIndex < postsIndex, 'Global catch-all must appear before collection blocks');
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1, #2, #3, #4: Write access requires single-admin UID + isAdmin == true backed by non-writable /admins/{uid}', () => {
  const rules = loadRules();
  assert.match(rules, /function isSignedIn\(\)\s*\{\s*return request\.auth != null;/);
  assert.ok(rules.includes('exists(/databases/$(database)/documents/admins/$(request.auth.uid))'));
  assert.ok(rules.includes('adminDoc().data.uid == request.auth.uid'));
  assert.ok(rules.includes('adminDoc().data.isAdmin == true'));
  assert.match(rules, /match \/admins\/\{adminId\}\s*\{[\s\S]*allow list, create, update, delete: if false;/);
});

test('Dirty Dozen #5, #6, #7, #8: Public reads strictly enforce published/active/website boundaries and member birthday privacy', () => {
  const rules = loadRules();
  // Posts: published only for public get and list
  assert.match(rules, /match \/posts\/\{postId\}[\s\S]*allow get: if isValidId\(postId\) && \(\(resource != null && existing\(\)\.status == 'published'\) \|\| isAdmin\(\)\);/);
  assert.match(rules, /match \/posts\/\{postId\}[\s\S]*allow list: if existing\(\)\.status == 'published' \|\| isAdmin\(\);/);
  // Members: isActive == true only for public get and list + hidden birthday privacy guard
  assert.match(rules, /match \/members\/\{memberId\}[\s\S]*allow get: if isValidId\(memberId\) && \(\(resource != null && existing\(\)\.isActive == true\) \|\| isAdmin\(\)\);/);
  assert.match(rules, /match \/members\/\{memberId\}[\s\S]*allow list: if existing\(\)\.isActive == true \|\| isAdmin\(\);/);
  assert.ok(rules.includes('data.showBirthday == true || data.birthday == null'));
  assert.ok(rules.includes('match /private/{privateDocId}'));
  // Albums: published only for public get and list
  assert.match(rules, /match \/albums\/\{albumId\}[\s\S]*allow get: if isValidId\(albumId\) && \(\(resource != null && existing\(\)\.status == 'published'\) \|\| isAdmin\(\)\);/);
  assert.match(rules, /match \/albums\/\{albumId\}[\s\S]*allow list: if existing\(\)\.status == 'published' \|\| isAdmin\(\);/);
  // Settings: only settings/website is publicly readable; list is admin-only
  assert.match(rules, /match \/settings\/\{settingId\}[\s\S]*allow get: if isValidId\(settingId\) && \(settingId == 'website' \|\| isAdmin\(\)\);/);
  assert.match(rules, /match \/settings\/\{settingId\}[\s\S]*allow list: if isAdmin\(\);/);
});

test('Dirty Dozen #9, #10: Validation blueprints enforce hasAll + hasOnly, affectedKeys, and full-element bounded array validation', () => {
  const rules = loadRules();
  const blueprint = loadBlueprint();

  // Caption maxLength synchronicity with blueprint
  const captionMax = blueprint.entities.Post.properties.caption.maxLength;
  assert.ok(rules.includes(`data.caption.size() <= ${captionMax}`), 'Post caption maxLength must match blueprint');

  // Member name/description maxLength synchronicity
  const memberNameMax = blueprint.entities.Member.properties.name.maxLength;
  const memberDescMax = blueprint.entities.Member.properties.description.maxLength;
  assert.ok(rules.includes(`data.name.size() <= ${memberNameMax}`), 'Member name maxLength must match blueprint');
  assert.ok(rules.includes(`data.description.size() <= ${memberDescMax}`), 'Member description maxLength must match blueprint');

  // Album title/description maxLength synchronicity
  const albumTitleMax = blueprint.entities.Album.properties.title.maxLength;
  assert.ok(rules.includes(`data.title.size() <= ${albumTitleMax}`), 'Album title maxLength must match blueprint');

  // Full-element bounded array validators and strict affectedKeys gates on update
  assert.ok(rules.includes('isValidPostMediaAt(arr, 9, requirePublicDelivery)'));
  assert.ok(rules.includes('isValidIdAt(ids, 19)'));
  assert.ok(rules.includes('isValidSocialLinkAt(links, 7)'));
  assert.ok(rules.includes('isValidParagraphAt(paragraphs, 9)'));
  assert.ok(rules.includes('incoming().diff(existing()).affectedKeys().hasOnly('));
});

test('Dirty Dozen #11, #12: Temporal integrity, createdAt immutability, ID hardening, and album existence check', () => {
  const rules = loadRules();
  assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes('exists(/databases/$(database)/documents/albums/$(incoming().albumId))'));
});

test('Every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const rules = loadRules();
  const blueprint = loadBlueprint();
  const collections = Object.keys(blueprint.firestore || {});
  assert.ok(collections.length >= 5, 'Expected admins, posts, members, albums, and settings collections');
  for (const colPath of collections) {
    assert.ok(
      rules.includes(`match ${colPath}`),
      `Missing match block in firestore.rules for blueprint path ${colPath}`
    );
  }
});
