import 'dotenv/config';
import { disconnectDatabase } from './db.ts';
import { initializeDatabaseCollections } from './models/index.ts';

async function main() {
  try {
    const result = await initializeDatabaseCollections();
    console.log('Collections initialized:', JSON.stringify(result));
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error(
    '[MEXICANA] Database initialization failed:',
    err instanceof Error ? err.message : 'Unknown error'
  );
  process.exit(1);
});
