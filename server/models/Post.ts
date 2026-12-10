import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { mediaItemSchema, type IMediaItem } from './mediaSchema.ts';

export type PostStatus = 'published' | 'draft';

export interface IPost extends Document {
  title: string;
  caption: string;
  media: IMediaItem[];
  taggedMemberIds: string[];
  albumId: string | null;
  location: string | null;
  memoryDate: Date;
  memoryYear: number;
  isFeatured: boolean;
  isPublished: boolean;
  status: PostStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const postSchema = new Schema<IPost>(
  {
    title: {
      type: String,
      trim: true,
      maxlength: [200, 'Post title cannot exceed 200 characters.'],
      default: '',
    },
    caption: {
      type: String,
      trim: true,
      maxlength: [2200, 'Caption cannot exceed 2,200 characters.'],
      default: '',
    },
    media: {
      type: [mediaItemSchema],
      required: [true, 'At least one media item is required.'],
      validate: [
        {
          validator: (items: unknown) => Array.isArray(items) && items.length >= 1,
          message: 'A post must include at least one image or video.',
        },
        {
          validator: (items: unknown) => Array.isArray(items) && items.length <= 10,
          message: 'A single post cannot include more than 10 media items.',
        },
      ],
    },
    taggedMemberIds: {
      type: [String],
      default: [],
      validate: {
        validator: (ids: unknown) => Array.isArray(ids) && ids.length <= 20,
        message: 'A post cannot tag more than 20 members.',
      },
    },
    albumId: {
      type: String,
      trim: true,
      maxlength: [128, 'Album ID cannot exceed 128 characters.'],
      default: null,
    },
    location: {
      type: String,
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters.'],
      default: null,
    },
    memoryDate: {
      type: Date,
      required: [true, 'Memory date is required.'],
      default: Date.now,
    },
    memoryYear: {
      type: Number,
      required: true,
      min: [1900, 'Memory year must be >= 1900.'],
      max: [2100, 'Memory year must be <= 2100.'],
      default: () => new Date().getUTCFullYear(),
    },
    isFeatured: {
      type: Boolean,
      default: false,
      required: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
      required: true,
    },
    status: {
      type: String,
      enum: ['published', 'draft'],
      default: 'draft',
      required: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'posts',
  }
);

postSchema.pre('validate', function () {
  if (this.isModified('status') && !this.isModified('isPublished')) {
    this.isPublished = this.status === 'published';
  } else {
    this.status = this.isPublished ? 'published' : 'draft';
  }

  if (this.isPublished && !this.publishedAt) {
    this.publishedAt = new Date();
  }

  if (this.memoryDate instanceof Date && !Number.isNaN(this.memoryDate.getTime())) {
    this.memoryYear = this.memoryDate.getUTCFullYear();
  }
});

// Public feed & chronological sorting indexes
postSchema.index({ isPublished: 1, publishedAt: -1 });
postSchema.index({ isPublished: 1, memoryDate: -1 });
postSchema.index({ status: 1, isFeatured: 1, publishedAt: -1 });
postSchema.index({ albumId: 1, isPublished: 1, publishedAt: -1 });

export const Post: Model<IPost> =
  (mongoose.models.Post as Model<IPost> | undefined) ||
  mongoose.model<IPost>('Post', postSchema);
