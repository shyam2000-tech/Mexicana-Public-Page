import { Schema } from 'mongoose';

export type MediaType = 'image' | 'video';
export type MediaDelivery = 'upload' | 'authenticated';

export interface IMediaItem {
  type: MediaType;
  url: string;
  publicId: string;
  assetId?: string | null;
  resourceType: MediaType;
  deliveryType: MediaDelivery;
  format: string;
  width: number;
  height: number;
  bytes?: number | null;
  duration?: number | null;
  thumbnailUrl?: string | null;
  altText?: string;
  order: number;
  focalPoint?: string | null;
}

function isSafeHttpsUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^https:\/\/.+$/i.test(trimmed) && !trimmed.toLowerCase().startsWith('data:');
}

export const mediaItemSchema = new Schema<IMediaItem>(
  {
    type: {
      type: String,
      enum: ['image', 'video'],
      required: [true, 'Media type ("image" or "video") is required.'],
    },
    url: {
      type: String,
      required: [true, 'Cloudinary secure URL is required.'],
      trim: true,
      maxlength: [1000, 'Media URL cannot exceed 1000 characters.'],
      validate: {
        validator: isSafeHttpsUrl,
        message: 'Media URL must be a valid https:// URL.',
      },
    },
    publicId: {
      type: String,
      required: [true, 'Cloudinary publicId is required.'],
      trim: true,
      maxlength: [300, 'Cloudinary publicId cannot exceed 300 characters.'],
    },
    assetId: {
      type: String,
      trim: true,
      maxlength: [128, 'Cloudinary assetId cannot exceed 128 characters.'],
      default: null,
    },
    resourceType: {
      type: String,
      enum: ['image', 'video'],
      required: [true, 'Cloudinary resourceType ("image" or "video") is required.'],
    },
    deliveryType: {
      type: String,
      enum: ['upload', 'authenticated'],
      default: 'upload',
      required: true,
    },
    format: {
      type: String,
      required: [true, 'Media format is required.'],
      trim: true,
      lowercase: true,
      maxlength: [20, 'Media format cannot exceed 20 characters.'],
    },
    width: {
      type: Number,
      required: [true, 'Media width is required.'],
      min: [1, 'Media width must be at least 1.'],
      max: [20000, 'Media width cannot exceed 20000.'],
    },
    height: {
      type: Number,
      required: [true, 'Media height is required.'],
      min: [1, 'Media height must be at least 1.'],
      max: [20000, 'Media height cannot exceed 20000.'],
    },
    bytes: {
      type: Number,
      min: [0, 'Media bytes cannot be negative.'],
      max: [104857600, 'Media bytes cannot exceed 100 MB.'],
      default: null,
    },
    duration: {
      type: Number,
      min: [0, 'Media duration cannot be negative.'],
      max: [7200, 'Media duration cannot exceed 7200 seconds.'],
      default: null,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      maxlength: [1000, 'Thumbnail URL cannot exceed 1000 characters.'],
      default: null,
      validate: {
        validator: (value: unknown) => value == null || isSafeHttpsUrl(value),
        message: 'Thumbnail URL must be null or a valid https:// URL.',
      },
    },
    altText: {
      type: String,
      trim: true,
      maxlength: [300, 'Alt text cannot exceed 300 characters.'],
      default: '',
    },
    order: {
      type: Number,
      default: 0,
      min: [0, 'Display order cannot be negative.'],
      max: [100, 'Display order cannot exceed 100.'],
    },
    focalPoint: {
      type: String,
      trim: true,
      maxlength: [60, 'Focal point cannot exceed 60 characters.'],
      default: null,
    },
  },
  {
    _id: false,
  }
);

mediaItemSchema.pre('validate', function () {
  if (!this.type && this.resourceType) {
    this.type = this.resourceType;
  }
  if (!this.resourceType && this.type) {
    this.resourceType = this.type;
  }
  if (this.type && this.resourceType && this.type !== this.resourceType) {
    this.invalidate('resourceType', 'resourceType must match media type.');
  }
});
