import { auth } from '../lib/firebase';
import type {
  CloudinaryFolderCategory,
  MediaDeliveryType,
  MediaItem,
  MediaResourceType,
} from '../types';

export const MEDIA_VALIDATION_LIMITS = {
  maxImageBytes: 10 * 1024 * 1024, // 10 MB
  maxVideoBytes: 50 * 1024 * 1024, // 50 MB
  maxMediaPerPost: 10,
  allowedImageMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  allowedVideoMimeTypes: ['video/mp4', 'video/quicktime', 'video/webm'] as const,
  allowedImageFormats: ['jpg', 'jpeg', 'png', 'webp'] as const,
  allowedVideoFormats: ['mp4', 'mov', 'webm'] as const,
};

export interface MediaValidationResult {
  valid: boolean;
  resourceType?: MediaResourceType;
  format?: string;
  error?: string;
}

/**
 * Validates file type, extension, and byte limits on the client before requesting
 * a server-signed Cloudinary upload. Server-side validation enforces identical limits.
 */
export function validateMediaFile(
  file: { name: string; type: string; size: number },
  limits = MEDIA_VALIDATION_LIMITS
): MediaValidationResult {
  const mime = (file.type || '').toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  const isImage =
    (limits.allowedImageMimeTypes as readonly string[]).includes(mime) ||
    (!mime && (limits.allowedImageFormats as readonly string[]).includes(ext));

  const isVideo =
    (limits.allowedVideoMimeTypes as readonly string[]).includes(mime) ||
    (!mime && (limits.allowedVideoFormats as readonly string[]).includes(ext));

  if (!isImage && !isVideo) {
    return {
      valid: false,
      error:
        'Unsupported file format. Please upload JPEG, PNG, WebP images or MP4, MOV, WebM videos.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }

  if (isImage) {
    if (file.size > limits.maxImageBytes) {
      const mb = Math.round(limits.maxImageBytes / (1024 * 1024));
      return {
        valid: false,
        error: `Image exceeds the ${mb} MB size limit.`,
      };
    }
    return {
      valid: true,
      resourceType: 'image',
      format: ext || (mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'),
    };
  }

  if (file.size > limits.maxVideoBytes) {
    const mb = Math.round(limits.maxVideoBytes / (1024 * 1024));
    return {
      valid: false,
      error: `Video exceeds the ${mb} MB size limit.`,
    };
  }

  return {
    valid: true,
    resourceType: 'video',
    format: ext || (mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4'),
  };
}

export interface SignedUploadResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  allowedFormats: string;
  uploadUrl: string;
  uploadPreset?: string;
}

async function getAdminIdToken(forceRefresh = false): Promise<string> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return user.getIdToken(forceRefresh);
}

async function fetchAuthorizedMediaApi(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<Response> {
  const send = async (forceRefresh: boolean) => {
    const idToken = await getAdminIdToken(forceRefresh);
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  };

  let response = await send(false);
  if (response.status === 401) {
    response = await send(true);
  }
  return response;
}

/**
 * Step 3–7 of signed upload workflow: requests a short-lived Cloudinary upload signature
 * from the backend after verifying the admin's Firebase ID token.
 */
export async function requestUploadSignature(params: {
  folderCategory: CloudinaryFolderCategory;
  resourceType: MediaResourceType;
  deliveryType?: MediaDeliveryType;
  fileSizeBytes: number;
  mimeType: string;
  format: string;
}): Promise<SignedUploadResponse> {
  const response = await fetchAuthorizedMediaApi('/api/media/sign-upload', params);

  const body = (await response.json().catch(() => ({}))) as Partial<SignedUploadResponse> & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error || 'Failed to obtain signed upload parameters.');
  }
  return body as SignedUploadResponse;
}

/**
 * Uploads FormData directly to Cloudinary using XMLHttpRequest so individual
 * file upload progress (0–100%) is reported accurately in real time.
 */
function uploadFormDataWithProgress(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ public_id?: string; error?: { message?: string } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);

    const onAbort = () => {
      xhr.abort();
      reject(new Error('Upload cancelled.'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.max(0, Math.min(99, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      cleanup();
      let parsed: { public_id?: string; error?: { message?: string } } = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as {
          public_id?: string;
          error?: { message?: string };
        };
      } catch {
        // Ignore invalid JSON
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve(parsed);
      } else {
        reject(
          new Error(parsed.error?.message || 'Direct upload to Cloudinary failed.')
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Network error during upload to Cloudinary.'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new Error('Upload cancelled.'));
    };

    xhr.send(formData);
  });
}

/**
 * Step 8–10 of signed upload workflow: uploads directly from client to Cloudinary
 * (bypassing application server bandwidth) with real progress tracking and
 * verifies uploaded asset metadata with the backend.
 */
export async function uploadMediaDirectToCloudinary(options: {
  file: File;
  folderCategory: CloudinaryFolderCategory;
  deliveryType?: MediaDeliveryType;
  altText?: string;
  order?: number;
  maxRetries?: number;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<MediaItem> {
  const validation = validateMediaFile(options.file);
  if (!validation.valid || !validation.resourceType || !validation.format) {
    throw new Error(validation.error || 'Invalid media file.');
  }

  const maxRetries = Math.max(0, Math.min(2, options.maxRetries ?? 1));
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      if (options.signal?.aborted) {
        throw new Error('Upload cancelled.');
      }

      options.onProgress?.(2);

      const signed = await requestUploadSignature({
        folderCategory: options.folderCategory,
        resourceType: validation.resourceType,
        deliveryType: options.deliveryType ?? 'upload',
        fileSizeBytes: options.file.size,
        mimeType: options.file.type,
        format: validation.format,
      });

      const formData = new FormData();
      formData.append('file', options.file);
      formData.append('api_key', signed.apiKey);
      formData.append('timestamp', String(signed.timestamp));
      formData.append('signature', signed.signature);
      formData.append('public_id', signed.publicId);
      formData.append('allowed_formats', signed.allowedFormats);
      formData.append('type', signed.deliveryType);
      if (signed.uploadPreset) {
        formData.append('upload_preset', signed.uploadPreset);
      }

      const uploadedRaw = await uploadFormDataWithProgress(
        signed.uploadUrl,
        formData,
        (pct) => {
          // Map XHR upload progress to 5–92% so 93–100% represents server verification
          const scaled = Math.min(92, Math.max(5, Math.round(5 + pct * 0.87)));
          options.onProgress?.(scaled);
        },
        options.signal
      );

      const fullPublicId = uploadedRaw.public_id || signed.publicId;

      const verified = await verifyUploadedMedia({
        publicId: fullPublicId,
        resourceType: signed.resourceType,
        deliveryType: signed.deliveryType,
        altText: options.altText ?? '',
        displayOrder: options.order ?? 0,
      });

      options.onProgress?.(100);
      return verified;
    } catch (err) {
      lastError = err;
      if (options.signal?.aborted) break;
      if (attempt === maxRetries) break;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Media upload failed after retries.');
}

/**
 * Transitions an authenticated draft Cloudinary asset to public `upload` delivery
 * when a draft post is published.
 */
export async function publishDraftCloudinaryAsset(params: {
  publicId: string;
  resourceType: MediaResourceType;
}): Promise<{ published: boolean; secureUrl: string | null; deliveryType: 'upload' }> {
  const response = await fetchAuthorizedMediaApi('/api/media/publish-asset', params);
  const body = (await response.json().catch(() => ({}))) as {
    published?: boolean;
    secureUrl?: string | null;
    error?: string;
  };
  if (!response.ok || !body.published) {
    throw new Error(body.error || 'Could not publish draft media asset.');
  }
  return {
    published: true,
    secureUrl: body.secureUrl ?? null,
    deliveryType: 'upload',
  };
}

/**
 * Requests a short-lived signed delivery URL from the server so the administrator
 * can preview confidential `authenticated` draft media safely inside the admin panel.
 */
export async function getSignedDraftMediaPreview(params: {
  publicId: string;
  resourceType: MediaResourceType;
  format?: string;
}): Promise<{ signedUrl: string; thumbnailUrl: string | null }> {
  const response = await fetchAuthorizedMediaApi('/api/media/sign-preview', params);
  const body = (await response.json().catch(() => ({}))) as {
    signedUrl?: string;
    thumbnailUrl?: string | null;
    error?: string;
  };
  if (!response.ok || !body.signedUrl) {
    throw new Error(body.error || 'Could not generate preview URL.');
  }
  return {
    signedUrl: body.signedUrl,
    thumbnailUrl: body.thumbnailUrl ?? null,
  };
}

/**
 * Verifies an uploaded asset directly with Cloudinary via the server before saving to Firestore.
 */
export async function verifyUploadedMedia(params: {
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  altText?: string;
  displayOrder?: number;
}): Promise<MediaItem> {
  const response = await fetchAuthorizedMediaApi('/api/media/verify-upload', params);

  const body = (await response.json().catch(() => ({}))) as {
    media?: MediaItem;
    error?: string;
  };
  if (!response.ok || !body.media) {
    throw new Error(body.error || 'Could not verify uploaded media asset.');
  }
  return body.media;
}

/**
 * Requests safe server-side deletion of a MEXICANA Cloudinary asset.
 * Server refuses deletion if the asset is still referenced in Firestore or outside mexicana/.
 */
export async function deleteCloudinaryMedia(params: {
  publicId: string;
  resourceType: MediaResourceType;
  deliveryType?: MediaDeliveryType;
}): Promise<{ deleted: boolean; result?: string }> {
  const response = await fetchAuthorizedMediaApi('/api/media/delete', {
    publicId: params.publicId,
    resourceType: params.resourceType,
    deliveryType: params.deliveryType ?? 'upload',
  });

  const body = (await response.json().catch(() => ({}))) as {
    deleted?: boolean;
    result?: string;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error || 'Failed to delete media asset.');
  }
  return { deleted: Boolean(body.deleted), result: body.result };
}

/**
 * Safe media replacement workflow (Section 15):
 * 1. Upload & verify new asset first.
 * 2. Persist updated Firestore reference via caller-supplied commit callback.
 * 3. Only after Firestore succeeds, attempt deletion of the old unused asset.
 * 4. If Firestore commit fails, attempt cleanup of the newly uploaded orphan asset.
 */
export async function replaceCloudinaryMedia(options: {
  file: File;
  folderCategory: CloudinaryFolderCategory;
  previousMedia: MediaItem | null;
  commitReference: (nextMedia: MediaItem) => Promise<void>;
  deliveryType?: MediaDeliveryType;
  altText?: string;
}): Promise<{ media: MediaItem; oldAssetCleanupWarning?: string }> {
  const nextMedia = await uploadMediaDirectToCloudinary({
    file: options.file,
    folderCategory: options.folderCategory,
    deliveryType: options.deliveryType ?? 'upload',
    altText: options.altText,
  });

  try {
    await options.commitReference(nextMedia);
  } catch (commitError) {
    // Cleanup newly uploaded orphan if Firestore update failed
    try {
      await deleteCloudinaryMedia({
        publicId: nextMedia.publicId,
        resourceType: nextMedia.resourceType,
        deliveryType: nextMedia.deliveryType,
      });
    } catch {
      // Orphan logged server-side for manual cleanup without masking primary commit error
    }
    throw commitError;
  }

  if (options.previousMedia?.publicId) {
    try {
      await deleteCloudinaryMedia({
        publicId: options.previousMedia.publicId,
        resourceType: options.previousMedia.resourceType,
        deliveryType: options.previousMedia.deliveryType,
      });
    } catch (cleanupErr) {
      return {
        media: nextMedia,
        oldAssetCleanupWarning:
          cleanupErr instanceof Error
            ? cleanupErr.message
            : 'Replacement saved, but previous asset could not be deleted automatically.',
      };
    }
  }

  return { media: nextMedia };
}
