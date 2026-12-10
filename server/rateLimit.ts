import crypto from 'node:crypto';
import { connectToDatabase } from './db.ts';

const RATE_LIMIT_COLLECTION = 'login_rate_limits';
const MAX_LOGIN_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

let ttlIndexEnsured = false;

function hashClientKey(rawIp: string): string {
  return crypto.createHash('sha256').update(rawIp).digest('hex');
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimitDoc {
  key: string;
  count: number;
  expiresAt: Date;
}

/**
 * Persistent MongoDB-backed login rate limiter suitable for serverless
 * deployments (Vercel) where in-memory maps do not persist across invocations.
 */
export async function checkLoginRateLimit(
  clientIp: string
): Promise<RateLimitCheckResult> {
  try {
    const conn = await connectToDatabase();
    const db = conn.connection.db;
    if (!db) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const col = db.collection<RateLimitDoc>(RATE_LIMIT_COLLECTION);

    if (!ttlIndexEnsured) {
      await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});
      ttlIndexEnsured = true;
    }

    const key = `login:${hashClientKey(clientIp || 'unknown')}`;
    const now = new Date();
    const existing = await col.findOne({ key });

    if (existing && existing.expiresAt > now) {
      if (existing.count >= MAX_LOGIN_ATTEMPTS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 1000)
        );
        return { allowed: false, retryAfterSeconds };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export async function recordFailedLoginAttempt(clientIp: string): Promise<void> {
  try {
    const conn = await connectToDatabase();
    const db = conn.connection.db;
    if (!db) return;

    const col = db.collection<RateLimitDoc>(RATE_LIMIT_COLLECTION);
    const key = `login:${hashClientKey(clientIp || 'unknown')}`;
    const now = new Date();
    const nextExpiry = new Date(now.getTime() + WINDOW_MS);

    const existing = await col.findOne({ key });
    if (!existing || existing.expiresAt <= now) {
      await col.replaceOne(
        { key },
        { key, count: 1, expiresAt: nextExpiry },
        { upsert: true }
      );
      return;
    }

    await col.updateOne({ key }, { $inc: { count: 1 } });
  } catch {
    // Non-blocking fallback if database is temporarily unreachable
  }
}

export async function clearLoginRateLimit(clientIp: string): Promise<void> {
  try {
    const conn = await connectToDatabase();
    const db = conn.connection.db;
    if (!db) return;
    const key = `login:${hashClientKey(clientIp || 'unknown')}`;
    await db.collection<RateLimitDoc>(RATE_LIMIT_COLLECTION).deleteOne({ key });
  } catch {
    // Ignore cleanup errors
  }
}
