import type { SiteSettings } from '../types';

export const SCHEMA_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugMaxLength: 100,
  slugPattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  postCaptionMaxLength: 2200,
  postLocationMaxLength: 120,
  postMaxMedia: 10,
  postMaxTaggedMembers: 20,
  memberNameMaxLength: 120,
  memberNicknameMaxLength: 80,
  memberDescriptionMaxLength: 600,
  memberMaxSocialLinks: 6,
  birthdayPattern: /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/,
  albumTitleMaxLength: 120,
  albumDescriptionMaxLength: 600,
  settingsMaxSocialLinks: 8,
} as const;

/**
 * Neutral default settings used when website settings have not yet been loaded
 * from the database. Contains zero fictional stories or placeholder photos.
 */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'MEXICANA',
  tagline: 'More Than Friends.',
  logo: null,
  heroTitle: 'MEXICANA',
  heroSupportingText: 'Our friendships, trips, celebrations, and unforgettable memories.',
  heroPhoto: null,
  statementQuote: 'More than friends. Stories worth keeping.',
  statementPhoto: null,
  gangSubtitle: 'The people behind MEXICANA.',
  footerNote: 'The official digital archive of MEXICANA.',
  aboutContent: {
    intro:
      'MEXICANA is our official friendship archive — a place for our photographs, videos, trips, and everyday moments.',
    storyTitle: 'Our Story',
    storyParagraphs: [
      'Every photograph, trip, and late-night celebration shared by MEXICANA lives here as a lasting memory.',
    ],
    closingStatement: 'More Than Friends.',
    groupPhoto: null,
    isPlaceholderCopy: false,
  },
  socialLinks: [],
  updatedAt: null,
};
