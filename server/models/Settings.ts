import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { mediaItemSchema, type IMediaItem } from './mediaSchema.ts';

export interface ISocialLink {
  label: string;
  url: string;
}

export interface IAboutContent {
  intro: string;
  storyTitle: string;
  storyParagraphs: string[];
  closingStatement: string;
  groupPhoto: IMediaItem | null;
}

export interface ISettings extends Document {
  key: 'website';
  siteName: string;
  tagline: string;
  siteDescription: string;
  logo: IMediaItem | null;
  heroImages: IMediaItem[];
  heroTitle: string;
  heroSubtitle: string;
  statementQuote: string;
  statementPhoto: IMediaItem | null;
  gangSubtitle: string;
  footerNote: string;
  aboutContent: IAboutContent;
  socialLinks: ISocialLink[];
  createdAt: Date;
  updatedAt: Date;
}

const socialLinkSchema = new Schema<ISocialLink>(
  {
    label: {
      type: String,
      required: [true, 'Social link label is required.'],
      trim: true,
      minlength: [1, 'Social link label cannot be empty.'],
      maxlength: [40, 'Social link label cannot exceed 40 characters.'],
    },
    url: {
      type: String,
      required: [true, 'Social link URL is required.'],
      trim: true,
      maxlength: [500, 'Social link URL cannot exceed 500 characters.'],
      match: [/^https?:\/\/.+$/i, 'Social link URL must start with http:// or https://.'],
    },
  },
  { _id: false }
);

const aboutContentSchema = new Schema<IAboutContent>(
  {
    intro: {
      type: String,
      trim: true,
      maxlength: [600, 'About intro cannot exceed 600 characters.'],
      default:
        'MEXICANA is our official friendship archive — a place for our photographs, videos, trips, and everyday moments.',
    },
    storyTitle: {
      type: String,
      trim: true,
      maxlength: [120, 'Story title cannot exceed 120 characters.'],
      default: 'Our Story',
    },
    storyParagraphs: {
      type: [String],
      default: [
        'Every photograph, trip, and late-night celebration shared by MEXICANA lives here as a lasting memory.',
      ],
      validate: {
        validator: (paragraphs: unknown) =>
          Array.isArray(paragraphs) &&
          paragraphs.length <= 10 &&
          paragraphs.every((p) => typeof p === 'string' && p.length <= 1000),
        message: 'storyParagraphs must contain at most 10 strings of <= 1000 characters.',
      },
    },
    closingStatement: {
      type: String,
      trim: true,
      maxlength: [300, 'Closing statement cannot exceed 300 characters.'],
      default: 'More Than Friends.',
    },
    groupPhoto: {
      type: mediaItemSchema,
      default: null,
    },
  },
  { _id: false }
);

const settingsSchema = new Schema<ISettings>(
  {
    key: {
      type: String,
      enum: ['website'],
      default: 'website',
      unique: true,
      required: true,
      immutable: true,
    },
    siteName: {
      type: String,
      required: [true, 'Site name is required.'],
      trim: true,
      minlength: [1, 'Site name cannot be empty.'],
      maxlength: [80, 'Site name cannot exceed 80 characters.'],
      default: 'MEXICANA',
    },
    tagline: {
      type: String,
      required: [true, 'Tagline is required.'],
      trim: true,
      minlength: [1, 'Tagline cannot be empty.'],
      maxlength: [160, 'Tagline cannot exceed 160 characters.'],
      default: 'More Than Friends.',
    },
    siteDescription: {
      type: String,
      trim: true,
      maxlength: [240, 'Site description cannot exceed 240 characters.'],
      default: 'Our friendships, trips, celebrations, and unforgettable memories.',
    },
    logo: {
      type: mediaItemSchema,
      default: null,
    },
    heroImages: {
      type: [mediaItemSchema],
      default: [],
      validate: {
        validator: (items: unknown) => Array.isArray(items) && items.length <= 10,
        message: 'heroImages cannot exceed 10 items.',
      },
    },
    heroTitle: {
      type: String,
      trim: true,
      maxlength: [120, 'Hero title cannot exceed 120 characters.'],
      default: 'MEXICANA',
    },
    heroSubtitle: {
      type: String,
      trim: true,
      maxlength: [240, 'Hero subtitle cannot exceed 240 characters.'],
      default: 'Our friendships, trips, celebrations, and unforgettable memories.',
    },
    statementQuote: {
      type: String,
      trim: true,
      maxlength: [240, 'Statement quote cannot exceed 240 characters.'],
      default: 'More than friends. Stories worth keeping.',
    },
    statementPhoto: {
      type: mediaItemSchema,
      default: null,
    },
    gangSubtitle: {
      type: String,
      trim: true,
      maxlength: [180, 'Gang subtitle cannot exceed 180 characters.'],
      default: 'The people behind MEXICANA.',
    },
    footerNote: {
      type: String,
      trim: true,
      maxlength: [240, 'Footer note cannot exceed 240 characters.'],
      default: 'The official digital archive of MEXICANA.',
    },
    aboutContent: {
      type: aboutContentSchema,
      default: () => ({}),
    },
    socialLinks: {
      type: [socialLinkSchema],
      default: [],
      validate: {
        validator: (links: unknown) => Array.isArray(links) && links.length <= 8,
        message: 'A maximum of 8 social links is allowed.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'settings',
  }
);

export const Settings: Model<ISettings> =
  (mongoose.models.Settings as Model<ISettings> | undefined) ||
  mongoose.model<ISettings>('Settings', settingsSchema);
