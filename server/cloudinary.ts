import { v2 as cloudinary } from 'cloudinary';
import { connectToDatabase } from './db.ts';
import {
  containsPublicIdReference,
  getMediaLimitsFromEnv,
  isMexicanaPublicId,
  validateSignUploadRequest,
  type MediaDeliveryType,
  type MediaResourceType,
} from './mediaSecurity.ts';
import { Album, Member, Post, Settings } from './models/index.ts';

export interface CloudinaryConfigState {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  uploadPreset?: string;
  configured: boolean;
}

export function getCloudinaryConfig(): CloudinaryConfigState {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || undefined;
  const configured = Boolean(cloudName && apiKey && apiSecret);

  if (configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  return { cloudName, apiKey, apiSecret, uploadPreset, configured };
}

export async function pingCloudinary(): Promise<{ ok: boolean; status?: string }> {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    throw new Error('Cloudinary credentials are not configured on the server.');
  }
  const result = (await cloudinary.api.ping()) as { status?: string };
  return { ok: result?.status === 'ok', status: result?.status };
}

export function createSignedUploadParams(body: Record<string, unknown>) {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    return {
      ok: false as const,
      status: 503,
      error: 'Cloudinary storage is not configured on the server.',
    };
  }

  const limits = getMediaLimitsFromEnv();
  const validation = validateSignUploadRequest(body, limits);
  if (
    !validation.ok ||
    !validation.folder ||
    !validation.resourceType ||
    !validation.deliveryType ||
    !validation.allowedFormats ||
    !validation.publicId
  ) {
    return {
      ok: false as const,
      status: 400,
      error: validation.error || 'Invalid upload parameters.',
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign: Record<string, string | number> = {
    allowed_formats: validation.allowedFormats,
    public_id: validation.publicId,
    timestamp,
    type: validation.deliveryType,
  };
  if (cloud.uploadPreset) {
    paramsToSign.upload_preset = cloud.uploadPreset;
  }

  const signature = cloudinary.utils.api_sign_request(paramsToSign, cloud.apiSecret);

  return {
    ok: true as const,
    data: {
      cloudName: cloud.cloudName,
      apiKey: cloud.apiKey,
      timestamp,
      signature,
      folder: validation.folder,
      publicId: validation.publicId,
      resourceType: validation.resourceType,
      deliveryType: validation.deliveryType,
      allowedFormats: validation.allowedFormats,
      uploadPreset: cloud.uploadPreset,
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        cloud.cloudName
      )}/${validation.resourceType}/upload`,
    },
  };
}

export async function verifyUploadedCloudinaryAsset(params: {
  publicId: unknown;
  resourceType: unknown;
  deliveryType?: unknown;
  altText?: unknown;
  displayOrder?: unknown;
}) {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    return {
      ok: false as const,
      status: 503,
      error: 'Cloudinary storage is not configured on the server.',
    };
  }

  const deliveryType = (params.deliveryType ?? 'upload') as MediaDeliveryType;
  if (!isMexicanaPublicId(params.publicId)) {
    return { ok: false as const, status: 400, error: 'Invalid MEXICANA asset identifier.' };
  }
  if (params.resourceType !== 'image' && params.resourceType !== 'video') {
    return { ok: false as const, status: 400, error: 'Invalid media resource type.' };
  }
  if (deliveryType !== 'upload' && deliveryType !== 'authenticated') {
    return { ok: false as const, status: 400, error: 'Invalid delivery type.' };
  }

  const publicId = params.publicId;
  const resourceType = params.resourceType as MediaResourceType;
  const altText =
    typeof params.altText === 'string' ? params.altText.trim().slice(0, 300) : '';
  const displayOrder =
    typeof params.displayOrder === 'number' && Number.isFinite(params.displayOrder)
      ? Math.max(0, Math.min(100, Math.round(params.displayOrder)))
      : 0;

  try {
    const resource = (await cloudinary.api.resource(publicId, {
      resource_type: resourceType,
      type: deliveryType,
    })) as Record<string, unknown>;

    const limits = getMediaLimitsFromEnv();
    const bytes = typeof resource.bytes === 'number' ? resource.bytes : 0;
    const maxBytes = resourceType === 'video' ? limits.maxVideoBytes : limits.maxImageBytes;

    if (bytes > maxBytes) {
      await cloudinary.uploader
        .destroy(publicId, {
          resource_type: resourceType,
          type: deliveryType,
          invalidate: true,
        })
        .catch(() => {});
      return {
        ok: false as const,
        status: 400,
        error: 'Uploaded file exceeded configured size limits and was removed.',
      };
    }

    const secureUrl = typeof resource.secure_url === 'string' ? resource.secure_url : '';
    const format =
      typeof resource.format === 'string'
        ? resource.format
        : resourceType === 'video'
        ? 'mp4'
        : 'jpg';

    const thumbnailUrl =
      resourceType === 'video' && deliveryType === 'upload'
        ? cloudinary.url(publicId, {
            resource_type: 'video',
            type: 'upload',
            format: 'jpg',
            secure: true,
            transformation: [
              {
                start_offset: 'auto',
                fetch_format: 'auto',
                quality: 'auto',
                width: 960,
                crop: 'limit',
              },
            ],
          })
        : null;

    return {
      ok: true as const,
      media: {
        id: typeof resource.asset_id === 'string' ? resource.asset_id : publicId,
        publicId,
        assetId: typeof resource.asset_id === 'string' ? resource.asset_id : null,
        secureUrl,
        resourceType,
        deliveryType,
        format,
        width: typeof resource.width === 'number' ? resource.width : 1200,
        height: typeof resource.height === 'number' ? resource.height : 900,
        duration: typeof resource.duration === 'number' ? resource.duration : null,
        bytes,
        thumbnailUrl,
        displayOrder,
        order: displayOrder,
        altText,
      },
    };
  } catch {
    return {
      ok: false as const,
      status: 404,
      error: 'Uploaded asset could not be verified.',
    };
  }
}

/**
 * Checks whether a Cloudinary publicId is referenced in MongoDB `posts` or `settings`.
 * Fails closed (`checkFailed: true`) if database connectivity fails.
 */
export async function isPublicIdReferencedInDatabase(
  publicId: string
): Promise<{ referenced: boolean; checkFailed: boolean }> {
  try {
    await connectToDatabase();
    const [postHit, memberHit, albumHit, settingsHit] = await Promise.all([
      Post.findOne({ 'media.publicId': publicId }).select('_id').lean(),
      Member.findOne({ 'profileImage.publicId': publicId }).select('_id').lean(),
      Album.findOne({ 'coverImage.publicId': publicId }).select('_id').lean(),
      Settings.findOne({
        $or: [
          { 'logo.publicId': publicId },
          { 'heroImages.publicId': publicId },
          { 'statementPhoto.publicId': publicId },
          { 'aboutContent.groupPhoto.publicId': publicId },
        ],
      })
        .select('_id')
        .lean(),
    ]);

    if (postHit || memberHit || albumHit || settingsHit) {
      return { referenced: true, checkFailed: false };
    }

    // Extra deep scan guard on settings doc if present
    const allSettings = await Settings.find({}).lean();
    if (containsPublicIdReference(allSettings, publicId)) {
      return { referenced: true, checkFailed: false };
    }

    return { referenced: false, checkFailed: false };
  } catch {
    return { referenced: true, checkFailed: true };
  }
}

export async function deleteCloudinaryAssetSafely(params: {
  publicId: unknown;
  resourceType: unknown;
  deliveryType?: unknown;
  skipReferenceCheck?: boolean;
}) {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    return {
      ok: false as const,
      status: 503,
      error: 'Cloudinary storage is not configured on the server.',
    };
  }

  const deliveryType = (params.deliveryType ?? 'upload') as MediaDeliveryType;
  if (!isMexicanaPublicId(params.publicId)) {
    return {
      ok: false as const,
      status: 400,
      error: 'Only verified MEXICANA assets under mexicana/ can be deleted.',
    };
  }
  if (params.resourceType !== 'image' && params.resourceType !== 'video') {
    return { ok: false as const, status: 400, error: 'Invalid media resource type.' };
  }
  if (deliveryType !== 'upload' && deliveryType !== 'authenticated') {
    return { ok: false as const, status: 400, error: 'Invalid delivery type.' };
  }

  if (!params.skipReferenceCheck) {
    const refCheck = await isPublicIdReferencedInDatabase(params.publicId);
    if (refCheck.checkFailed) {
      return {
        ok: false as const,
        status: 503,
        error: 'Could not verify media references safely; deletion aborted.',
      };
    }
    if (refCheck.referenced) {
      return {
        ok: false as const,
        status: 409,
        error: 'This media asset is still referenced by existing content and was not deleted.',
      };
    }
  }

  try {
    const result = (await cloudinary.uploader.destroy(params.publicId, {
      resource_type: params.resourceType,
      type: deliveryType,
      invalidate: true,
    })) as { result?: string };

    return {
      ok: true as const,
      deleted: result.result === 'ok' || result.result === 'not found',
      result: result.result ?? 'unknown',
    };
  } catch {
    return {
      ok: false as const,
      status: 502,
      error: 'Failed to delete asset from Cloudinary.',
    };
  }
}

export async function publishCloudinaryAsset(params: {
  publicId: unknown;
  resourceType: unknown;
}) {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    return {
      ok: false as const,
      status: 503,
      error: 'Cloudinary storage is not configured on the server.',
    };
  }

  if (!isMexicanaPublicId(params.publicId)) {
    return { ok: false as const, status: 400, error: 'Invalid MEXICANA asset identifier.' };
  }
  if (params.resourceType !== 'image' && params.resourceType !== 'video') {
    return { ok: false as const, status: 400, error: 'Invalid media resource type.' };
  }

  try {
    const renamed = (await cloudinary.uploader.rename(params.publicId, params.publicId, {
      resource_type: params.resourceType,
      type: 'authenticated',
      to_type: 'upload',
      invalidate: true,
      overwrite: false,
    })) as Record<string, unknown>;

    return {
      ok: true as const,
      published: true,
      secureUrl: typeof renamed.secure_url === 'string' ? renamed.secure_url : null,
      deliveryType: 'upload' as const,
    };
  } catch {
    return {
      ok: false as const,
      status: 502,
      error: 'Could not transition draft media asset to public delivery.',
    };
  }
}

export function signCloudinaryPreviewUrl(params: {
  publicId: unknown;
  resourceType: unknown;
  format?: unknown;
}) {
  const cloud = getCloudinaryConfig();
  if (!cloud.configured) {
    return {
      ok: false as const,
      status: 503,
      error: 'Cloudinary storage is not configured on the server.',
    };
  }

  if (!isMexicanaPublicId(params.publicId)) {
    return { ok: false as const, status: 400, error: 'Invalid MEXICANA asset identifier.' };
  }
  if (params.resourceType !== 'image' && params.resourceType !== 'video') {
    return { ok: false as const, status: 400, error: 'Invalid media resource type.' };
  }

  const format =
    typeof params.format === 'string' && /^[a-z0-9]{2,10}$/i.test(params.format.trim())
      ? params.format.trim().toLowerCase()
      : params.resourceType === 'video'
      ? 'mp4'
      : 'jpg';

  const signedUrl = cloudinary.url(params.publicId, {
    resource_type: params.resourceType,
    type: 'authenticated',
    format,
    secure: true,
    sign_url: true,
    transformation:
      params.resourceType === 'image'
        ? [{ fetch_format: 'auto', quality: 'auto', width: 960, crop: 'limit' }]
        : [{ quality: 'auto', width: 960, crop: 'limit' }],
  });

  const thumbnailUrl =
    params.resourceType === 'video'
      ? cloudinary.url(params.publicId, {
          resource_type: 'video',
          type: 'authenticated',
          format: 'jpg',
          secure: true,
          sign_url: true,
          transformation: [
            { start_offset: 'auto', quality: 'auto', width: 640, crop: 'limit' },
          ],
        })
      : null;

  return { ok: true as const, signedUrl, thumbnailUrl };
}
