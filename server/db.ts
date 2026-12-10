import mongoose from 'mongoose';

const TARGET_DB_NAME = 'mexicana_db';

interface MongoConnectionCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  loggedSuccess: boolean;
}

const globalForMongo = globalThis as typeof globalThis & {
  __mexicanaMongoCache?: MongoConnectionCache;
};

const cache: MongoConnectionCache =
  globalForMongo.__mexicanaMongoCache ??
  (globalForMongo.__mexicanaMongoCache = {
    conn: null,
    promise: null,
    loggedSuccess: false,
  });

/**
 * Validates that MONGODB_URI is configured and uses a supported MongoDB scheme.
 * Never returns or logs credentials in error messages.
 */
export function validateMongoUri(rawUri: string | undefined): string {
  const uri = rawUri?.trim() ?? '';
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured in the server environment.'
    );
  }
  if (!uri.startsWith('mongodb+srv://') && !uri.startsWith('mongodb://')) {
    throw new Error(
      'MONGODB_URI must start with "mongodb+srv://" or "mongodb://".'
    );
  }
  return uri;
}

/**
 * Sanitizes Mongoose/MongoDB error messages to ensure connection strings or
 * credentials are never leaked in logs.
 */
function sanitizeMongoErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/mongodb(\+srv)?:\/\/[^\s@]+@/gi, 'mongodb$1://***:***@');
}

/**
 * Establishes or reuses a single centralized MongoDB Atlas connection via Mongoose.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    const uri = validateMongoUri(process.env.MONGODB_URI);

    cache.promise = mongoose
      .connect(uri, {
        dbName: TARGET_DB_NAME,
        maxPoolSize: 10,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        connectTimeoutMS: 10000,
      })
      .then((instance) => {
        cache.conn = instance;
        if (!cache.loggedSuccess) {
          cache.loggedSuccess = true;
          const connectedDb = instance.connection.db?.databaseName || TARGET_DB_NAME;
          console.log('MongoDB Atlas connected successfully');
          console.log(`Database: ${connectedDb}`);
        }
        return instance;
      })
      .catch((error: unknown) => {
        cache.promise = null;
        cache.conn = null;
        throw new Error(
          `MongoDB Atlas connection failed: ${sanitizeMongoErrorMessage(error)}`
        );
      });
  }

  return cache.promise;
}

/**
 * Executes an administrative database ping to verify live connectivity and authentication.
 */
export async function pingDatabase(): Promise<{ ok: boolean; database: string }> {
  const instance = await connectToDatabase();
  const db = instance.connection.db;
  if (!db) {
    throw new Error('MongoDB database handle is unavailable after connect.');
  }
  const result = await db.admin().ping();
  return {
    ok: result?.ok === 1,
    database: db.databaseName,
  };
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDatabase(): Promise<void> {
  cache.promise = null;
  cache.conn = null;
  cache.loggedSuccess = false;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
