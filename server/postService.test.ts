import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { mapPostDocumentToPost, validatePostPayload } from './postService.ts';

const validImage = {
  id: 'asset_1',
  publicId: 'mexicana/posts/images/mx_123_abc',
  assetId: 'asset_1',
  secureUrl: 'https://res.cloudinary.com/dqpews9xk/image/upload/v1/mexicana/posts/images/mx_123_abc.jpg',
  resourceType: 'image',
  deliveryType: 'upload',
  format: 'jpg',
  width: 1200,
  height: 900,
  bytes: 102400,
  duration: null,
  thumbnailUrl: null,
  altText: 'Sunset',
  order: 0,
};

const validVideo = {
  id: 'asset_2',
  publicId: 'mexicana/posts/videos/mx_456_def',
  assetId: 'asset_2',
  secureUrl: 'https://res.cloudinary.com/dqpews9xk/video/upload/v1/mexicana/posts/videos/mx_456_def.mp4',
  resourceType: 'video',
  deliveryType: 'upload',
  format: 'mp4',
  width: 1920,
  height: 1080,
  bytes: 4096000,
  duration: 12.4,
  thumbnailUrl: 'https://res.cloudinary.com/dqpews9xk/video/upload/v1/mexicana/posts/videos/mx_456_def.jpg',
  altText: 'Clip',
  order: 1,
};

test('validatePostPayload accepts mixed image + video posts and enforces Cloudinary ownership', () => {
  const okResult = validatePostPayload(
    {
      caption: 'Trip memories',
      media: [validImage, validVideo],
      memoryDate: '2026-10-12T12:00:00.000Z',
      status: 'published',
      isFeatured: true,
    },
    { isPatch: false, cloudName: 'dqpews9xk' }
  );
  assert.equal(okResult.ok, true);
  if (okResult.ok) {
    assert.equal(okResult.data.media?.length, 2);
    assert.equal(okResult.data.isPublished, true);
    assert.equal(okResult.data.memoryYear, 2026);
  }

  // Reject foreign Cloudinary URL
  const foreignUrl = validatePostPayload(
    {
      caption: 'Evil URL',
      media: [
        {
          ...validImage,
          secureUrl: 'https://res.cloudinary.com/othercloud/image/upload/v1/mexicana/posts/images/mx_123_abc.jpg',
        },
      ],
      memoryDate: '2026-10-12T12:00:00.000Z',
    },
    { isPatch: false, cloudName: 'dqpews9xk' }
  );
  assert.equal(foreignUrl.ok, false);

  // Reject non-mexicana publicId
  const foreignId = validatePostPayload(
    {
      caption: 'Evil ID',
      media: [{ ...validImage, publicId: 'otherapp/photo' }],
      memoryDate: '2026-10-12T12:00:00.000Z',
    },
    { isPatch: false, cloudName: 'dqpews9xk' }
  );
  assert.equal(foreignId.ok, false);
});

test('mapPostDocumentToPost computes photoCount, videoCount, and mediaTypes accurately', () => {
  const id = new mongoose.Types.ObjectId();
  const mapped = mapPostDocumentToPost({
    _id: id,
    caption: 'Mixed post',
    media: [
      {
        type: 'image',
        url: validImage.secureUrl,
        publicId: validImage.publicId,
        assetId: validImage.assetId,
        resourceType: 'image',
        deliveryType: 'upload',
        format: 'jpg',
        width: 1200,
        height: 900,
        bytes: 102400,
        duration: null,
        thumbnailUrl: null,
        altText: 'Sunset',
        order: 0,
      },
      {
        type: 'video',
        url: validVideo.secureUrl,
        publicId: validVideo.publicId,
        assetId: validVideo.assetId,
        resourceType: 'video',
        deliveryType: 'upload',
        format: 'mp4',
        width: 1920,
        height: 1080,
        bytes: 4096000,
        duration: 12.4,
        thumbnailUrl: validVideo.thumbnailUrl,
        altText: 'Clip',
        order: 1,
      },
    ],
    isPublished: true,
    status: 'published',
    memoryDate: new Date('2026-10-12T12:00:00.000Z'),
    memoryYear: 2026,
    createdAt: new Date('2026-10-12T12:00:00.000Z'),
    updatedAt: new Date('2026-10-12T12:00:00.000Z'),
  });

  assert.equal(mapped.id, String(id));
  assert.equal(mapped.photoCount, 1);
  assert.equal(mapped.videoCount, 1);
  assert.equal(mapped.hasImages, true);
  assert.equal(mapped.hasVideos, true);
  assert.deepEqual(mapped.mediaTypes, ['image', 'video']);
});
