import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { mediaItemSchema, type IMediaItem } from './mediaSchema.ts';

export interface IMemberSocialLink {
  label: string;
  url: string;
}

export interface IMember extends Document {
  slug: string;
  name: string;
  nickname: string;
  description: string;
  profileImage: IMediaItem | null;
  birthday: string | null;
  showBirthday: boolean;
  socialLinks: IMemberSocialLink[];
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const memberSocialLinkSchema = new Schema<IMemberSocialLink>(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 40,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
      match: [/^https?:\/\/.+$/i, 'Social link URL must start with http:// or https://.'],
    },
  },
  { _id: false }
);

const memberSchema = new Schema<IMember>(
  {
    slug: {
      type: String,
      required: [true, 'Member slug is required.'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: [100, 'Member slug cannot exceed 100 characters.'],
    },
    name: {
      type: String,
      required: [true, 'Full name is required.'],
      trim: true,
      minlength: [1, 'Full name cannot be empty.'],
      maxlength: [120, 'Full name cannot exceed 120 characters.'],
    },
    nickname: {
      type: String,
      trim: true,
      maxlength: [80, 'Nickname cannot exceed 80 characters.'],
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters.'],
      default: '',
    },
    profileImage: {
      type: mediaItemSchema,
      default: null,
    },
    birthday: {
      type: String,
      trim: true,
      default: null,
      validate: {
        validator: (val: unknown) =>
          val == null || /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(String(val)),
        message: 'Birthday must use MM-DD format.',
      },
    },
    showBirthday: {
      type: Boolean,
      default: false,
      required: true,
    },
    socialLinks: {
      type: [memberSocialLinkSchema],
      default: [],
      validate: {
        validator: (links: unknown) => Array.isArray(links) && links.length <= 6,
        message: 'A maximum of 6 social links is allowed per member.',
      },
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'members',
  }
);

memberSchema.index({ isActive: 1, displayOrder: 1 });

export const Member: Model<IMember> =
  (mongoose.models.Member as Model<IMember> | undefined) ||
  mongoose.model<IMember>('Member', memberSchema);
