import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { mediaItemSchema, type IMediaItem } from './mediaSchema.ts';
import type { AlbumCategory, PublicationStatus } from '../../src/types/index.ts';

export interface IAlbum extends Document {
  slug: string;
  title: string;
  category: AlbumCategory;
  description: string | null;
  coverImage: IMediaItem | null;
  coverIsShared: boolean;
  startDate: Date | null;
  endDate: Date | null;
  displayOrder: number;
  isFeatured: boolean;
  status: PublicationStatus;
  createdAt: Date;
  updatedAt: Date;
}

const albumSchema = new Schema<IAlbum>(
  {
    slug: {
      type: String,
      required: [true, 'Album slug is required.'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: [100, 'Album slug cannot exceed 100 characters.'],
    },
    title: {
      type: String,
      required: [true, 'Album title is required.'],
      trim: true,
      minlength: [1, 'Album title cannot be empty.'],
      maxlength: [120, 'Album title cannot exceed 120 characters.'],
    },
    category: {
      type: String,
      enum: [
        'Trips',
        'Birthdays',
        'Weekend Outings',
        'Football',
        'Special Occasions',
        'Random Memories',
      ],
      required: [true, 'Album category is required.'],
      default: 'Random Memories',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters.'],
      default: null,
    },
    coverImage: {
      type: mediaItemSchema,
      default: null,
    },
    coverIsShared: {
      type: Boolean,
      default: false,
      required: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    isFeatured: {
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
  },
  {
    timestamps: true,
    collection: 'albums',
  }
);

albumSchema.index({ status: 1, displayOrder: 1 });
albumSchema.index({ status: 1, isFeatured: 1, displayOrder: 1 });

export const Album: Model<IAlbum> =
  (mongoose.models.Album as Model<IAlbum> | undefined) ||
  mongoose.model<IAlbum>('Album', albumSchema);
