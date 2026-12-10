import { connectToDatabase } from '../db.ts';
import { Post, type IPost, type PostStatus } from './Post.ts';
import { Settings, type IAboutContent, type ISettings, type ISocialLink } from './Settings.ts';
import { mediaItemSchema, type IMediaItem, type MediaDelivery, type MediaType } from './mediaSchema.ts';

export {
  Post,
  Settings,
  mediaItemSchema,
  type IPost,
  type PostStatus,
  type ISettings,
  type IAboutContent,
  type ISocialLink,
  type IMediaItem,
  type MediaDelivery,
  type MediaType,
};

const REQUIRED_COLLECTIONS = ['posts', 'settings'] as const;

export interface InitCollectionsResult {
  database: string;
  createdCollections: string[];
  existingCollections: string[];
  indexedModels: string[];
  droppedEmptyAdminsCollection: boolean;
}

/**
 * Safely and idempotently initializes `posts` and `settings` collections
 * and their Mongoose indexes in `mexicana_db`.
 * If an empty `admins` collection exists from the earlier phase, removes it safely.
 */
export async function initializeDatabaseCollections(): Promise<InitCollectionsResult> {
  const conn = await connectToDatabase();
  const db = conn.connection.db;
  if (!db) {
    throw new Error('MongoDB database handle is unavailable.');
  }

  const existingList = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existingList.map((c) => c.name));

  let droppedEmptyAdminsCollection = false;
  if (existingNames.has('admins')) {
    const adminCount = await db.collection('admins').countDocuments();
    if (adminCount === 0) {
      await db.dropCollection('admins');
      droppedEmptyAdminsCollection = true;
    } else {
      console.warn(
        `[MEXICANA] Notice: "admins" collection contains ${adminCount} record(s) and was preserved.`
      );
    }
  }

  const createdCollections: string[] = [];
  const existingCollections: string[] = [];

  for (const name of REQUIRED_COLLECTIONS) {
    if (existingNames.has(name)) {
      existingCollections.push(name);
    } else {
      await db.createCollection(name);
      createdCollections.push(name);
    }
  }

  await Promise.all([Post.createIndexes(), Settings.createIndexes()]);

  return {
    database: db.databaseName,
    createdCollections,
    existingCollections,
    indexedModels: ['Post', 'Settings'],
    droppedEmptyAdminsCollection,
  };
}
