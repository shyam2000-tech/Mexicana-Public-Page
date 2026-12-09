import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Film,
  GripVertical,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  MEDIA_VALIDATION_LIMITS,
  validateMediaFile,
} from '../../services/mediaService';
import type { MediaItem } from '../../types';
import { formatBytes, reorderList } from '../../utils/adminHelpers';
import { AdminMediaThumb } from './AdminUiPrimitives';
import { UploadProgress } from './UploadProgress';

export type QueuedMediaStatus = 'existing' | 'pending' | 'uploading' | 'uploaded' | 'error';

export interface PostMediaDraftItem {
  localId: string;
  status: QueuedMediaStatus;
  /** Local file when selected by administrator and not yet uploaded or awaiting retry */
  file?: File;
  /** Temporary browser object URL (revoked on remove/unmount) */
  objectUrl?: string;
  fileName: string;
  fileSize: number;
  resourceType: 'image' | 'video';
  progress: number;
  error?: string;
  /** Verified Cloudinary media metadata (present for existing or uploaded items) */
  uploadedMedia?: MediaItem;
  altText: string;
}

interface MediaUploaderProps {
  items: PostMediaDraftItem[];
  onAddFiles: (files: File[]) => void;
  onRemoveItem: (localId: string) => void;
  onReorderItems: (nextItems: PostMediaDraftItem[]) => void;
  onRetryItem: (localId: string) => void;
  onUpdateAltText: (localId: string, altText: string) => void;
  disabled?: boolean;
  validationNotice?: string | null;
}

const ACCEPT_MEDIA =
  'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

export function MediaUploader({
  items,
  onAddFiles,
  onRemoveItem,
  onReorderItems,
  onRetryItem,
  onUpdateAltText,
  disabled = false,
  validationNotice,
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const remainingSlots = Math.max(
    0,
    MEDIA_VALIDATION_LIMITS.maxMediaPerPost - items.length
  );

  const handleSelectedFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    setLocalError(null);

    const incoming = Array.from(fileList);
    if (remainingSlots === 0) {
      setLocalError(
        `Maximum ${MEDIA_VALIDATION_LIMITS.maxMediaPerPost} media files per post reached.`
      );
      return;
    }

    const accepted: File[] = [];
    const errors: string[] = [];

    for (const file of incoming) {
      if (accepted.length >= remainingSlots) {
        errors.push(
          `Only ${MEDIA_VALIDATION_LIMITS.maxMediaPerPost} media items are allowed per post.`
        );
        break;
      }
      const check = validateMediaFile(file);
      if (!check.valid) {
        errors.push(`${file.name}: ${check.error}`);
      } else {
        accepted.push(file);
      }
    }

    if (errors.length > 0) {
      setLocalError(errors.slice(0, 2).join(' '));
    }

    if (accepted.length > 0) {
      onAddFiles(accepted);
    }

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDropZoneDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFiles(false);
    if (disabled) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      handleSelectedFiles(event.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-3">
      {/* Dropzone & native mobile gallery picker */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={handleDropZoneDrop}
        className={`rounded-md border border-dashed px-4 py-6 text-center transition-colors ${
          isDraggingFiles
            ? 'border-[#E64C36] bg-[#E64C36]/5'
            : 'border-[#333333] bg-[#141414] hover:border-[#4A4A4A]'
        } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          id="post-media-file-input"
          type="file"
          multiple
          accept={ACCEPT_MEDIA}
          disabled={disabled || remainingSlots === 0}
          onChange={(e) => handleSelectedFiles(e.target.files)}
          className="sr-only"
        />

        <div className="mx-auto flex max-w-md flex-col items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#292929] bg-[#181818] text-[#A3A3A3]">
            <Upload className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-[#F5F3EC]">
            Drag photographs or videos here
          </p>
          <p className="text-xs text-[#8A8A8A]">
            JPEG, PNG, WebP (up to 10 MB) · MP4, MOV, WebM (up to 50 MB) ·{' '}
            <span className="font-mono tabular-nums">
              {items.length}/{MEDIA_VALIDATION_LIMITS.maxMediaPerPost}
            </span>
          </p>
          <div className="pt-1">
            <button
              type="button"
              disabled={disabled || remainingSlots === 0}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-[#333333] bg-[#202020] px-4 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#4A4A4A] hover:bg-[#262626] focus-visible:outline-2 focus-visible:outline-[#E64C36] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browse Files</span>
            </button>
          </div>
        </div>
      </div>

      {localError || validationNotice ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#E64C36]/40 bg-[#E64C36]/10 px-3 py-2 text-xs text-[#F5F3EC]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E64C36]" aria-hidden="true" />
          <span>{localError || validationNotice}</span>
        </div>
      ) : null}

      {/* Reorderable preview cards */}
      {items.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8A8A8A]">
            <span>
              First item becomes the default thumbnail. Drag or use arrows to reorder.
            </span>
            <span className="font-mono tabular-nums">
              {items.length} {items.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => {
              const isCover = index === 0;
              return (
                <div
                  key={item.localId}
                  draggable={!disabled && items.length > 1}
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => {
                    if (dragIndex !== null && dragIndex !== index) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== index) {
                      onReorderItems(reorderList(items, dragIndex, index));
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`flex flex-col rounded-md border bg-[#181818] p-2.5 transition-colors ${
                    item.status === 'error'
                      ? 'border-[#E64C36]/60'
                      : dragIndex === index
                      ? 'border-[#E64C36]'
                      : 'border-[#292929]'
                  }`}
                >
                  {/* Visual preview */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded bg-[#101010]">
                    {item.uploadedMedia ? (
                      <AdminMediaThumb
                        media={item.uploadedMedia}
                        sizeClass="h-full w-full border-0 rounded-none"
                        alt={item.altText || item.fileName}
                      />
                    ) : item.objectUrl ? (
                      item.resourceType === 'video' ? (
                        <video
                          src={item.objectUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.objectUrl}
                          alt={item.altText || item.fileName}
                          className="h-full w-full object-cover"
                        />
                      )
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#525252]">
                        <Film className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}

                    {/* Top position & drag handle */}
                    <div className="absolute inset-x-1.5 top-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-[#F5F3EC] tabular-nums">
                        {items.length > 1 ? (
                          <GripVertical className="h-3 w-3 text-[#A3A3A3]" aria-hidden="true" />
                        ) : null}
                        {isCover ? '01 · Cover' : String(index + 1).padStart(2, '0')}
                      </span>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemoveItem(item.localId)}
                        aria-label={`Remove ${item.fileName}`}
                        className="flex h-7 w-7 items-center justify-center rounded bg-black/75 text-[#D4D2CC] transition-colors hover:bg-[#E64C36] hover:text-[#F5F3EC] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* File metadata & status */}
                  <div className="mt-2.5 flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#F5F3EC]" title={item.fileName}>
                        {item.fileName}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#8A8A8A] tabular-nums">
                        {formatBytes(item.fileSize)}
                      </span>
                    </div>

                    {item.status === 'uploading' ? (
                      <UploadProgress percent={item.progress} label="Uploading to Cloudinary..." />
                    ) : item.status === 'uploaded' ? (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#86EFAC]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Uploaded &amp; verified</span>
                      </div>
                    ) : item.status === 'existing' ? (
                      <div className="text-[11px] text-[#8A8A8A]">
                        Saved in Cloudinary ({item.uploadedMedia?.deliveryType === 'authenticated' ? 'Draft' : 'Public'})
                      </div>
                    ) : item.status === 'error' ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-[#E64C36]">{item.error || 'Upload failed.'}</p>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onRetryItem(item.localId)}
                          className="inline-flex h-8 items-center gap-1.5 rounded border border-[#E64C36]/40 bg-[#E64C36]/10 px-2.5 text-[11px] font-medium text-[#F5F3EC] hover:bg-[#E64C36]/20"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Retry Upload</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#A3A3A3]">Ready to upload</div>
                    )}

                    {/* Optional short alt text */}
                    <input
                      type="text"
                      maxLength={300}
                      disabled={disabled}
                      value={item.altText}
                      onChange={(e) => onUpdateAltText(item.localId, e.target.value)}
                      placeholder="Optional description (alt text)"
                      aria-label={`Alt text for ${item.fileName}`}
                      className="h-8 w-full rounded border border-[#292929] bg-[#101010] px-2 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  {/* Accessible reorder controls */}
                  {items.length > 1 ? (
                    <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-[#262626] pt-2">
                      <button
                        type="button"
                        disabled={disabled || index === 0}
                        onClick={() => onReorderItems(reorderList(items, index, index - 1))}
                        aria-label={`Move ${item.fileName} earlier`}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded border border-[#292929] bg-[#141414] text-[11px] text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                        <span>Earlier</span>
                      </button>
                      <button
                        type="button"
                        disabled={disabled || index === items.length - 1}
                        onClick={() => onReorderItems(reorderList(items, index, index + 1))}
                        aria-label={`Move ${item.fileName} later`}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded border border-[#292929] bg-[#141414] text-[11px] text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <span>Later</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
