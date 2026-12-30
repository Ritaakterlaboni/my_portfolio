import mongoose from 'mongoose';
import { assertDedicatedTestMongoUri } from './testDatabaseConfig.js';

// Compact UUID form keeps each isolated test database name within Atlas' limit.
const DEDICATED_TEST_DATABASE_PATTERN = /^p3_[a-f\d]{8}[a-f\d]{4}4[a-f\d]{3}[89ab][a-f\d]{3}[a-f\d]{12}$/i;
const SAFE_TEST_COLLECTIONS = new Set([
  'users',
  'messages',
  'projects',
  'projectassets',
  'blogposts',
  'blogassets',
  'skills',
  'analyticscounters',
]);

class SafeCleanupError extends Error {}

export function assertDedicatedTestDatabaseName(databaseName) {
  if (typeof databaseName !== 'string' || !DEDICATED_TEST_DATABASE_PATTERN.test(databaseName)) {
    throw new Error('Refusing cleanup: database name is not a generated UUID-scoped integration test database.');
  }
  return databaseName;
}

function assertDedicatedConnection(connection, databaseName, mongooseInstance) {
  if (
    !connection ||
    connection === mongooseInstance.connection ||
    connection.readyState !== 1 ||
    connection.name !== databaseName ||
    connection.db?.databaseName !== databaseName
  ) {
    throw new SafeCleanupError('Refusing cleanup: dedicated test database connection could not be verified.');
  }
}

async function listSafeTestCollections(connection, databaseName, mongooseInstance) {
  assertDedicatedConnection(connection, databaseName, mongooseInstance);
  const collections = await connection.db.listCollections({}, { nameOnly: false }).toArray();

  if (!Array.isArray(collections) || collections.some((collection) => (
    !collection ||
    typeof collection.name !== 'string' ||
    !SAFE_TEST_COLLECTIONS.has(collection.name) ||
    (collection.type && collection.type !== 'collection')
  ))) {
    throw new SafeCleanupError('Refusing cleanup: the guarded test database contains an unsupported collection.');
  }

  return collections.map((collection) => collection.name);
}

/**
 * Remove documents from known application collections inside only the exact
 * generated UUID-scoped database for the current integration test. Collection
 * and index namespaces remain; no database or collection drop permission is
 * required. This helper intentionally never consults MONGODB_URI.
 */
export async function cleanDedicatedTestDatabase(
  databaseName,
  uri,
  mongooseInstance = mongoose
) {
  assertDedicatedTestDatabaseName(databaseName);
  assertDedicatedTestMongoUri(uri);

  let connection;
  let stage = 'connection';
  try {
    connection = mongooseInstance.createConnection(uri, {
      dbName: databaseName,
      serverSelectionTimeoutMS: 10_000,
    });
    await connection.asPromise();
    assertDedicatedConnection(connection, databaseName, mongooseInstance);

    stage = 'collection enumeration';
    const collectionNames = await listSafeTestCollections(connection, databaseName, mongooseInstance);

    let deletedDocuments = 0;
    stage = 'document removal';
    for (const collectionName of collectionNames) {
      assertDedicatedConnection(connection, databaseName, mongooseInstance);
      const collection = connection.db.collection(collectionName);
      const result = await collection.deleteMany({});
      if (!result?.acknowledged || !Number.isSafeInteger(result.deletedCount) || result.deletedCount < 0) {
        throw new SafeCleanupError('Refusing cleanup: document removal was not acknowledged.');
      }
      deletedDocuments += result.deletedCount;

      assertDedicatedConnection(connection, databaseName, mongooseInstance);
      if (await collection.countDocuments({}) !== 0) {
        throw new SafeCleanupError('Refusing cleanup: test documents remain after cleanup.');
      }
    }

    stage = 'final verification';
    const remainingCollections = await listSafeTestCollections(connection, databaseName, mongooseInstance);
    for (const collectionName of remainingCollections) {
      assertDedicatedConnection(connection, databaseName, mongooseInstance);
      if (await connection.db.collection(collectionName).countDocuments({}) !== 0) {
        throw new SafeCleanupError('Refusing cleanup: test documents remain after cleanup.');
      }
    }

    return { collections: remainingCollections.length, deletedDocuments };
  } catch (error) {
    if (error instanceof SafeCleanupError) throw error;
    throw new Error(`Dedicated test cleanup failed during ${stage}.`);
  } finally {
    if (connection && connection.readyState !== 0) {
      try {
        await connection.close();
      } catch {
        throw new Error('Dedicated test cleanup could not close its isolated database connection.');
      }
    }
  }
}
