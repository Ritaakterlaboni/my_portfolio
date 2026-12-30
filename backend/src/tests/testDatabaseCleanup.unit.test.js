import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
  assertDedicatedTestDatabaseName,
  cleanDedicatedTestDatabase,
} from './testDatabaseCleanup.js';

const TEST_URI = 'mongodb://phase-test:synthetic-secret@localhost:27017/portfolio_test';

function createTestDatabaseName() {
  return `p3_${randomUUID().replaceAll('-', '')}`;
}

function fakeMongoose({
  databaseName,
  records = { users: 2, messages: 1 },
  collectionNames = Object.keys(records),
  connectionName = databaseName,
  keepDocumentsAfterDelete = false,
  failDelete = false,
} = {}) {
  const state = {
    createConnectionCalls: [],
    deleteCalls: [],
    closeCalls: 0,
    dropDatabaseCalls: 0,
    records: new Map(Object.entries(records)),
  };

  return {
    state,
    mongoose: {
      connection: {},
      createConnection(uri, options) {
        state.createConnectionCalls.push({ uri, options });
        const connection = {
          readyState: 0,
          name: connectionName,
          db: {
            databaseName: connectionName,
            listCollections(filter, options) {
              assert.deepEqual(filter, {});
              assert.deepEqual(options, { nameOnly: false });
              return {
                async toArray() {
                  return collectionNames.map((name) => ({ name, type: 'collection' }));
                },
              };
            },
            collection(name) {
              return {
                async deleteMany(filter) {
                  assert.deepEqual(filter, {});
                  state.deleteCalls.push({ databaseName: connection.db.databaseName, name, filter });
                  if (failDelete) throw new Error(`Synthetic driver failure: ${TEST_URI}`);
                  const deletedCount = state.records.get(name) ?? 0;
                  if (!keepDocumentsAfterDelete) state.records.set(name, 0);
                  return { acknowledged: true, deletedCount };
                },
                async countDocuments(filter) {
                  assert.deepEqual(filter, {});
                  return state.records.get(name) ?? 0;
                },
              };
            },
          },
          async asPromise() {
            connection.readyState = 1;
            return connection;
          },
          async dropDatabase() {
            state.dropDatabaseCalls += 1;
            throw new Error('dropDatabase must not be called.');
          },
          async close() {
            state.closeCalls += 1;
            connection.readyState = 0;
          },
        };
        return connection;
      },
    },
  };
}

test('accepts generated UUID-scoped database names and rejects other names', () => {
  const valid = createTestDatabaseName();
  assert.equal(assertDedicatedTestDatabaseName(valid), valid);
  assert.throws(() => assertDedicatedTestDatabaseName('portfolio_test'));
  assert.throws(() => assertDedicatedTestDatabaseName(`p3_${'a'.repeat(32)}`));
  assert.throws(() => assertDedicatedTestDatabaseName('p3_not-a-uuid'));
});

test('cleans documents only in the exact generated database without dropDatabase permission', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({ databaseName });

  const result = await cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose);

  assert.deepEqual(result, { collections: 2, deletedDocuments: 3 });
  assert.equal(fake.state.createConnectionCalls.length, 1);
  assert.equal(fake.state.createConnectionCalls[0].uri, TEST_URI);
  assert.equal(fake.state.createConnectionCalls[0].options.dbName, databaseName);
  assert.deepEqual(fake.state.deleteCalls.map(({ name }) => name), ['users', 'messages']);
  assert.ok(fake.state.deleteCalls.every((call) => call.databaseName === databaseName));
  assert.equal(fake.state.dropDatabaseCalls, 0);
  assert.equal(fake.state.closeCalls, 1);
  assert.equal(fake.state.records.get('users'), 0);
  assert.equal(fake.state.records.get('messages'), 0);
});

test('cleanup is idempotent and the second pass verifies an already empty database', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({ databaseName, records: { projects: 1 }, collectionNames: ['projects'] });

  assert.deepEqual(await cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose), {
    collections: 1,
    deletedDocuments: 1,
  });
  assert.deepEqual(await cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose), {
    collections: 1,
    deletedDocuments: 0,
  });
  assert.equal(fake.state.deleteCalls.length, 2);
  assert.equal(fake.state.dropDatabaseCalls, 0);
});

test('refuses production URI targets and mismatched connected database identities', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({ databaseName });

  await assert.rejects(
    cleanDedicatedTestDatabase(databaseName, 'mongodb://phase-test:synthetic-secret@localhost:27017/portfolio', fake.mongoose),
    /explicitly named for testing/
  );
  assert.equal(fake.state.createConnectionCalls.length, 0);

  const mismatched = fakeMongoose({ databaseName, connectionName: 'other_database' });
  await assert.rejects(
    cleanDedicatedTestDatabase(databaseName, TEST_URI, mismatched.mongoose),
    /could not be verified/
  );
  assert.equal(mismatched.state.deleteCalls.length, 0);
  assert.equal(mismatched.state.closeCalls, 1);
});

test('refuses an unexpected collection before deleting any documents', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({
    databaseName,
    records: { users: 2, unexpected: 1 },
    collectionNames: ['users', 'unexpected'],
  });

  await assert.rejects(
    cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose),
    /unsupported collection/
  );
  assert.equal(fake.state.deleteCalls.length, 0);
  assert.equal(fake.state.closeCalls, 1);
});

test('reports cleanup failures without propagating URI details', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({ databaseName, records: { users: 1 }, collectionNames: ['users'], failDelete: true });

  await assert.rejects(
    cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose),
    (error) => {
      assert.match(error.message, /cleanup failed during document removal/);
      assert.equal(error.message.includes(TEST_URI), false);
      assert.equal(error.message.includes('synthetic-secret'), false);
      return true;
    }
  );
  assert.equal(fake.state.closeCalls, 1);
});

test('fails instead of reporting success when any test documents remain', async () => {
  const databaseName = createTestDatabaseName();
  const fake = fakeMongoose({
    databaseName,
    records: { blogposts: 1 },
    collectionNames: ['blogposts'],
    keepDocumentsAfterDelete: true,
  });

  await assert.rejects(
    cleanDedicatedTestDatabase(databaseName, TEST_URI, fake.mongoose),
    /test documents remain after cleanup/
  );
  assert.equal(fake.state.closeCalls, 1);
});
