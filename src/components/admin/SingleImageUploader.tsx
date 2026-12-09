import { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import {
  uploadMediaDirectToCloudinary,
  validateMediaFile,
} from '../../services/mediaService';
import type { CloudinaryFolderCategory, MediaItem } from '../../types';
import { AdminMediaThumb, FormError } from './AdminUiPrimitives';
import { UploadProgress } from './UploadProgress';

interface SingleImageUploaderProps {
  label: string;
  helperText?: string;
  folderCategory: Exclude<CloudinaryFolderCategory, 'post_video'>;
  value: MediaItem | null;
  onChange: (next: MediaItem | null, meta?: { isShared?: boolean; newlyUploaded?: MediaItem }) => void;
  aspectClass?: string;
  disabled?: boolean;
  /** Optional pool of existing published media items (e.g. for Album cover selection) */
  existingMediaChoices?: MediaItem[];
}

export function SingleImageUploader({
  label,
  helperText,
  folderCategory,
  value,
  onChange,
  aspectClass = 'aspect-[16/10]',
  disabled = false,
  existingMediaChoices,
}: SingleImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleFileChange = async (file: File | null) => {
    if (!file || disabled || uploading) return;
    setError(null);

    const validation = validateMediaFile(file);
    if (!validation.valid || validation.resourceType !== 'image') {
      setError(validation.error || 'Please select a JPEG, PNG, or WebP photograph.');
      return;
    }

    setUploading(true);
    setProgress(5);
    try {
      const uploaded = await uploadMediaDirectToCloudinary({
        file,
        folderCategory,
        deliveryType: 'upload',
        onProgress: setProgress,
      });
      onChange(uploaded, { isShared: false, newlyUploaded: uploaded });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#D4D2CC]">{label}</span>
        {value ? (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => onChange(null, { isShared: false })}
            className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] transition-colors hover:text-[#E64C36] disabled:opacity-50"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span>Remove</span>
          </button>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || uploading}
        onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
        className="sr-only"
      />

      <div className="flex flex-col gap-3 rounded-md border border-[#292929] bg-[#141414] p-3 sm:flex-row sm:items-center">
        <div
          className={`w-full overflow-hidden rounded border border-[#292929] bg-[#101010] sm:w-36 sm:shrink-0 ${aspectClass}`}
        >
          {value ? (
            <AdminMediaThumb
              media={value}
              sizeClass="h-full w-full border-0 rounded-none"
              alt={label}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#525252]">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          {uploading ? (
            <UploadProgress percent={progress} label="Uploading photograph..." />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#333333] bg-[#202020] px-3 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A] disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{value ? 'Replace Photo' : 'Upload Photo'}</span>
                </button>

                {existingMediaChoices && existingMediaChoices.length > 0 ? (
                  <button
                    type="button"
                    disabled={disabled || uploading}
                    onClick={() => setPickerOpen((prev) => !prev)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
                  >
                    <span>
                      {pickerOpen ? 'Hide Published Photos' : 'Choose Existing Photo'}
                    </span>
                  </button>
                ) : null}
              </div>

              {helperText ? (
                <p className="text-[11px] leading-relaxed text-[#8A8A8A]">
                  {helperText}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {pickerOpen && existingMediaChoices && existingMediaChoices.length > 0 ? (
        <div className="rounded-md border border-[#292929] bg-[#141414] p-3">
          <p className="mb-2 text-[11px] text-[#A3A3A3]">
            Select an existing published photograph (reuses Cloudinary asset without duplication):
          </p>
          <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {existingMediaChoices.map((choice) => {
              const selected = value?.publicId === choice.publicId;
              return (
                <button
                  key={choice.publicId || choice.id}
                  type="button"
                  onClick={() => {
                    onChange(choice, { isShared: true });
                    setPickerOpen(false);
                  }}
                  className={`relative aspect-square overflow-hidden rounded border transition-colors ${
                    selected
                      ? 'border-[#E64C36] ring-1 ring-[#E64C36]'
                      : 'border-[#292929] hover:border-[#525252]'
                  }`}
                >
                  <AdminMediaThumb
                    media={choice}
                    sizeClass="h-full w-full border-0 rounded-none"
                    alt={choice.altText || 'Published photo option'}
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <FormError message={error} />
    </div>
  );
}
