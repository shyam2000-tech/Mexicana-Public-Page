import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_CLOUDINARY_FOLDERS,
  containsPublicIdReference,
  createRateLimiter,
  getMediaLimitsFromEnv,
  isAuthorizedAdminUid,
  isMexicanaPublicId,
  validateSignUploadRequest,
} from './mediaSecurity';

test('isAuthorizedAdminUid enforces exact match and fails closed on empty values', () => {
  assert.equal(isAuthorizedAdminUid('admin-uid-123', 'admin-uid-123'), true);
  assert.equal(isAuthorizedAdminUid('other-uid-456', 'admin-uid-123'), false);
  assert.equal(isAuthorizedAdminUid('', 'admin-uid-123'), false);
  assert.equal(isAuthorizedAdminUid('admin-uid-123', ''), false);
  assert.equal(isAuthorizedAdminUid(null, 'admin-uid-123'), false);
});

test('isMexicanaPublicId permits only safe mexicana/ asset paths and blocks traversal', () => {
  assert.equal(isMexicanaPublicId('mexicana/posts/images/mx_123_abc'), true);
  assert.equal(isMexicanaPublicId('mexicana/members/mx_999'), true);
  assert.equal(isMexicanaPublicId('other-app/posts/photo1'), false);
  assert.equal(isMexicanaPublicId('mexicana/../../etc/passwd'), false);
  assert.equal(isMexicanaPublicId('mexicana//double'), false);
  assert.equal(isMexicanaPublicId(''), false);
});

test('validateSignUploadRequest enforces folder allowlist, resource match, formats, and byte limits', () => {
  const limits = getMediaLimitsFromEnv({});

  const validImage = validateSignUploadRequest(
    {
      folderCategory: 'post_image',
      resourceType: 'image',
      deliveryType: 'upload',
      fileSizeBytes: 2 * 1024 * 1024,
      mimeType: 'image/webp',
      format: 'webp',
    },
    limits
  );
  assert.equal(validImage.ok, true);
  assert.equal(validImage.folder, APPROVED_CLOUDINARY_FOLDERS.post_image);
  assert.ok(validImage.publicId?.startsWith(`${APPROVED_CLOUDINARY_FOLDERS.post_image}/mx_`));
  assert.equal(isMexicanaPublicId(validImage.publicId), true);

  const validLogo = validateSignUploadRequest(
    {
      folderCategory: 'website_logo',
      resourceType: 'image',
      deliveryType: 'upload',
      fileSizeBytes: 50000,
      mimeType: 'image/png',
      format: 'png',
    },
    limits
  );
  assert.equal(validLogo.ok, true);
  assert.equal(validLogo.folder, 'mexicana/website/logo');

  const validHero = validateSignUploadRequest(
    {
      folderCategory: 'website_hero',
      resourceType: 'image',
      deliveryType: 'upload',
      fileSizeBytes: 150000,
      mimeType: 'image/jpeg',
      format: 'jpg',
    },
    limits
  );
  assert.equal(validHero.ok, true);
  assert.equal(validHero.folder, 'mexicana/website/hero');

  // Reject arbitrary folder category
  const badFolder = validateSignUploadRequest(
    {
      folderCategory: 'arbitrary/outside',
      resourceType: 'image',
      fileSizeBytes: 1024,
      mimeType: 'image/jpeg',
      format: 'jpg',
    },
    limits
  );
  assert.equal(badFolder.ok, false);

  // Reject video into image-only folder
  const videoInMemberFolder = validateSignUploadRequest(
    {
      folderCategory: 'member',
      resourceType: 'video',
      fileSizeBytes: 1024 * 1024,
      mimeType: 'video/mp4',
      format: 'mp4',
    },
    limits
  );
  assert.equal(videoInMemberFolder.ok, false);

  // Reject oversized image (> 10 MB)
  const hugeImage = validateSignUploadRequest(
    {
      folderCategory: 'album',
      resourceType: 'image',
      fileSizeBytes: 12 * 1024 * 1024,
      mimeType: 'image/jpeg',
      format: 'jpg',
    },
    limits
  );
  assert.equal(hugeImage.ok, false);

  // Reject unsupported executable/script format
  const badFormat = validateSignUploadRequest(
    {
      folderCategory: 'branding',
      resourceType: 'image',
      fileSizeBytes: 5000,
      mimeType: 'image/svg+xml',
      format: 'svg',
    },
    limits
  );
  assert.equal(badFormat.ok, false);
});

test('containsPublicIdReference detects nested document media references', () => {
  const sampleDocumentResponse = {
    documents: [
      {
        id: 'post-1',
        media: [
          {
            publicId: 'mexicana/posts/images/mx_abc',
          },
        ],
      },
    ],
  };

  assert.equal(
    containsPublicIdReference(sampleDocumentResponse, 'mexicana/posts/images/mx_abc'),
    true
  );
  assert.equal(
    containsPublicIdReference(sampleDocumentResponse, 'mexicana/posts/images/mx_unused'),
    false
  );
});

test('createRateLimiter blocks requests over window threshold and recovers after window', () => {
  const check = createRateLimiter({ maxRequests: 2, windowMs: 1000 });
  assert.equal(check('1.2.3.4', 1000).allowed, true);
  assert.equal(check('1.2.3.4', 1100).allowed, true);
  assert.equal(check('1.2.3.4', 1200).allowed, false);
  // Different IP unaffected
  assert.equal(check('5.6.7.8', 1200).allowed, true);
  // Window expires
  assert.equal(check('1.2.3.4', 2050).allowed, true);
});
