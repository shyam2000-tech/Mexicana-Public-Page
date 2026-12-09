export type MediaResourceType = 'image' | 'video';

export type MediaDeliveryType = 'upload' | 'authenticated';

export type MediaFilter = 'all' | 'image' | 'video';

export type CloudinaryFolderCategory =
  | 'post_image'
  | 'post_video'
  | 'member'
  | 'album'
  | 'branding';

export interface MediaItem {
  id: string;
  publicId: string;
  assetId?: string | null;
  secureUrl: string;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  format: string;
  width: number;
  height: number;
  duration: number | null;
  bytes?: number | null;
  thumbnailUrl: string | null;
  altText: string;
  /** Canonical display order within a post or media collection */
  order: number;
  /** Alias preserved for Firestore document compatibility */
  displayOrder?: number;
  uploadedAt?: string;
  /** Optional CSS object-position framing hint for editorial photography */
  focalPoint?: string;
}

export type PublicationStatus = 'published' | 'draft';

export interface Post {
  id: string;
  caption: string;
  media: MediaItem[];
  hasImages?: boolean;
  hasVideos?: boolean;
  mediaTypes: MediaResourceType[];
  photoCount: number;
  videoCount: number;
  taggedMemberIds: string[];
  albumId: string | null;
  location: string | null;
  memoryDate: string; // ISO date string converted from Firestore Timestamp
  memoryYear: number;
  isFeatured: boolean;
  status: PublicationStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialLink {
  label: string;
  url: string;
}

export interface Member {
  id: string;
  slug: string;
  /** Mapped from Firestore `name` field */
  fullName: string;
  nickname: string;
  /** Mapped from Firestore `description` field */
  shortBio: string;
  birthday: string | null; // MM-DD format when approved for public display
  showBirthday?: boolean;
  socialLinks?: SocialLink[];
  /** Mapped from Firestore `profileImage` field */
  avatar: MediaItem | null;
  /** Editorial fallback index & tone when a member portrait has not been uploaded yet */
  placeholderNumber: string;
  placeholderTone: string;
  isPlaceholderProfile: boolean;
  displayOrder: number;
  isActive?: boolean;
  status: PublicationStatus;
  createdAt: string;
  updatedAt: string;
}

export type AlbumCategory =
  | 'Trips'
  | 'Birthdays'
  | 'Weekend Outings'
  | 'Football'
  | 'Special Occasions'
  | 'Random Memories';

export interface Album {
  id: string;
  slug: string;
  title: string;
  category: AlbumCategory;
  description: string | null;
  /** Mapped from Firestore `coverImage` field */
  coverMedia: MediaItem | null;
  coverIsShared: boolean;
  /** Computed dynamically from associated published posts */
  mediaCount: number;
  photoCount?: number;
  videoCount?: number;
  startDate: string | null;
  endDate: string | null;
  isFeatured: boolean;
  displayOrder: number;
  status: PublicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AboutContent {
  intro: string;
  storyTitle: string;
  storyParagraphs: string[];
  closingStatement: string;
  groupPhoto: MediaItem | null;
  isPlaceholderCopy: boolean;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  logo?: MediaItem | null;
  heroTitle?: string;
  heroSupportingText: string;
  heroPhoto: MediaItem | null;
  statementQuote: string;
  statementPhoto: MediaItem | null;
  gangSubtitle: string;
  footerNote: string;
  aboutContent: AboutContent;
  socialLinks: SocialLink[];
  updatedAt?: string | null;
}

/** Derived gallery entry linking back to its parent post and optional album */
export interface GalleryMediaEntry {
  key: string;
  media: MediaItem;
  postId: string;
  postCaption: string;
  memoryDate: string;
  location: string | null;
  albumId: string | null;
  albumSlug: string | null;
  albumTitle: string | null;
}

export interface TimelineMonthGroup {
  monthKey: string;
  monthLabel: string;
  posts: Post[];
}

export interface TimelineYearGroup {
  year: number;
  months: TimelineMonthGroup[];
}

export type DataErrorKind =
  | 'missing-config'
  | 'offline'
  | 'missing-index'
  | 'permission-denied'
  | 'quota-exceeded'
  | 'not-found'
  | 'unknown';

export interface AppDataError {
  kind: DataErrorKind;
  userMessage: string;
  retryable: boolean;
}

export interface PaginatedResult<T, TCursor = unknown> {
  items: T[];
  nextCursor: TCursor | null;
  hasMore: boolean;
  total?: number;
}
