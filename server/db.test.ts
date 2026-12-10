import test from 'node:test';
import assert from 'node:assert/strict';
import { isDatabaseConnected, validateMongoUri } from './db.ts';

test('validateMongoUri rejects missing or malformed URIs without leaking credentials', () => {
  assert.throws(() => validateMongoUri(undefined), /MONGODB_URI is not configured/);
  assert.throws(() => validateMongoUri('   '), /MONGODB_URI is not configured/);
  assert.throws(
    () => validateMongoUri('https://user:secret@example.com/db'),
    /must start with "mongodb\+srv:\/\/" or "mongodb:\/\/"/
  );
  assert.equal(
    validateMongoUri('  mongodb+srv://user:pass@cluster0.example.mongodb.net/mexicana_db  '),
    'mongodb+srv://user:pass@cluster0.example.mongodb.net/mexicana_db'
  );
});

test('isDatabaseConnected returns false before connection is initialized', () => {
  assert.equal(isDatabaseConnected(), false);
});
