import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../firebase-applet-config.json';

interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

function readEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> })
    .env;
  const val = env?.[key];
  return typeof val === 'string' ? val.trim() : '';
}

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes('remixed-') ||
    lower.includes('your_') ||
    lower.includes('my_firebase') ||
    lower === 'placeholder'
  );
}

/**
 * Resolves Firebase client configuration.
 * Prefers explicit VITE_FIREBASE_* environment variables when provided,
 * falling back to the AI Studio provisioned firebase-applet-config.json.
 */
function resolveFirebaseConfig(): FirebaseClientConfig | null {
  const envApiKey = readEnv('VITE_FIREBASE_API_KEY');
  const envAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
  const envProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');
  const envAppId = readEnv('VITE_FIREBASE_APP_ID');
  const envDatabaseId = readEnv('VITE_FIREBASE_DATABASE_ID');
  const envStorageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET');
  const envMessagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');

  const rawApplet = appletFirebaseConfig as Partial<FirebaseClientConfig>;

  const isCustomProjectOverride =
    Boolean(envProjectId) &&
    Boolean(rawApplet.projectId) &&
    envProjectId !== rawApplet.projectId;

  const apiKey = envApiKey || rawApplet.apiKey || '';
  const authDomain = envAuthDomain || rawApplet.authDomain || '';
  const projectId = envProjectId || rawApplet.projectId || '';
  const appId = envAppId || rawApplet.appId || '';
  const firestoreDatabaseId =
    envDatabaseId ||
    (isCustomProjectOverride ? '(default)' : rawApplet.firestoreDatabaseId) ||
    '(default)';
  const storageBucket =
    envStorageBucket || (isCustomProjectOverride ? undefined : rawApplet.storageBucket);
  const messagingSenderId =
    envMessagingSenderId ||
    (isCustomProjectOverride ? undefined : rawApplet.messagingSenderId);

  if (
    isPlaceholderValue(apiKey) ||
    isPlaceholderValue(authDomain) ||
    isPlaceholderValue(projectId) ||
    isPlaceholderValue(appId)
  ) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    firestoreDatabaseId,
  };
}

const isDevEnv = Boolean(
  (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV
);

const resolvedConfig = resolveFirebaseConfig();

export const isFirebaseConfigured: boolean = resolvedConfig !== null;
export const firebaseProjectId: string | null = resolvedConfig?.projectId ?? null;
export const firestoreDatabaseId: string | null =
  resolvedConfig?.firestoreDatabaseId ?? null;

function createFirestoreInstance(
  firebaseApp: FirebaseApp,
  databaseId?: string
): Firestore {
  const useNamedDb = Boolean(databaseId && databaseId !== '(default)');
  try {
    return useNamedDb
      ? initializeFirestore(
          firebaseApp,
          { experimentalAutoDetectLongPolling: true },
          databaseId
        )
      : initializeFirestore(firebaseApp, {
          experimentalAutoDetectLongPolling: true,
        });
  } catch {
    return useNamedDb
      ? getFirestore(firebaseApp, databaseId!)
      : getFirestore(firebaseApp);
  }
}

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (resolvedConfig) {
  appInstance = getApps().length > 0 ? getApp() : initializeApp(resolvedConfig);
  dbInstance = createFirestoreInstance(appInstance, resolvedConfig.firestoreDatabaseId);
  authInstance = getAuth(appInstance);
} else if (isDevEnv) {
  console.warn(
    '[MEXICANA] Firebase client configuration is missing or incomplete. Set VITE_FIREBASE_* variables or provision firebase-applet-config.json.'
  );
}

export const app: FirebaseApp | null = appInstance;
export const db: Firestore | null = dbInstance;
export const auth: Auth | null = authInstance;

let connectionTested = false;

/**
 * Validates initial Firestore server connectivity once at application boot.
 * Probes the publicly readable settings/website document so startup never emits
 * spurious permission-denied requests.
 */
export async function testConnection(): Promise<boolean> {
  if (!dbInstance) return false;
  if (connectionTested) return true;
  connectionTested = true;

  try {
    await getDocFromServer(doc(dbInstance, 'settings', 'website'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes('the client is offline')
    ) {
      console.warn(
        `[MEXICANA] Firestore database "${firestoreDatabaseId || '(default)'}" in project "${firebaseProjectId || 'unknown'}" could not be reached. Verify the Firestore database exists in Firebase Console and matches VITE_FIREBASE_DATABASE_ID.`
      );
      return false;
    }
    return true;
  }
}

if (typeof window !== 'undefined' && dbInstance) {
  void testConnection();
}
