import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { validateAuthConfig } from '../config/auth.js';
import { getNodeEnv } from '../config/environment.js';
import { getAllowedOrigins } from '../config/origins.js';
import { getAuthRateLimitKey } from '../middleware/authRateLimiters.js';
import {
  assertDedicatedTestMongoUri,
  getDedicatedTestMongoUri,
} from './testDatabaseConfig.js';
import {
  assertDedicatedTestDatabaseName,
  cleanDedicatedTestDatabase,
} from './testDatabaseCleanup.js';

test('auth configuration and database-independent guards', async (t) => {
  await t.test('validates auth secrets and production cookie settings', () => {
    const accessSecret = randomBytes(48).toString('base64url');
    const refreshSecret = randomBytes(48).toString('base64url');
    const valid = {
      JWT_ACCESS_SECRET: accessSecret,
      JWT_REFRESH_SECRET: refreshSecret,
      ACCESS_TOKEN_EXPIRES_IN: '15m',
      REFRESH_TOKEN_EXPIRES_IN: '7d',
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
    };

    assert.doesNotThrow(() => validateAuthConfig(valid));
    assert.throws(() => validateAuthConfig({ ...valid, JWT_ACCESS_SECRET: 'short' }));
    assert.throws(() => validateAuthConfig({ ...valid, JWT_REFRESH_SECRET: accessSecret }));
    assert.throws(() => validateAuthConfig({ ...valid, COOKIE_SECURE: 'false' }));
  });

  await t.test('rejects invalid NODE_ENV values instead of using development defaults', () => {
    for (const value of ['Production', 'Development', 'prod', '']) {
      assert.throws(() => getNodeEnv({ NODE_ENV: value }));
      assert.throws(() => validateAuthConfig({ NODE_ENV: value }));
      assert.throws(() => getAllowedOrigins({ NODE_ENV: value, CLIENT_URL: 'https://portfolio.example' }));
    }
    assert.equal(getNodeEnv({ NODE_ENV: 'development' }), 'development');
    assert.equal(getNodeEnv({ NODE_ENV: 'test' }), 'test');
    assert.equal(getNodeEnv({ NODE_ENV: 'production' }), 'production');
  });

  await t.test('normalizes configured production origins and excludes unknown origins', () => {
    const allowed = getAllowedOrigins({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://portfolio.example.vercel.app/,https://admin.example.vercel.app',
    });
    assert.deepEqual([...allowed].sort(), [
      'https://admin.example.vercel.app',
      'https://portfolio.example.vercel.app',
    ]);
    assert.equal(allowed.has('http://localhost:3000'), false);
    assert.equal(allowed.has('https://untrusted.example'), false);
  });

  await t.test('accepts dedicated SRV and standard seed-list test URIs', () => {
    const srvUri = 'mongodb+srv://test-user:test-password@cluster.example.test/portfolio_test?retryWrites=true&w=majority';
    const atlasStyleSrvUri = 'mongodb+srv://synthetic-user:synthetic%40password@cluster123.region987.mongodb.net/portfolio_test?appName=Example';
    const seedListUri = 'mongodb://test-user:test-password@seed-a.example.test:27017,seed-b.example.test:27017,seed-c.example.test:27017/portfolio_test?tls=true&authSource=admin&replicaSet=atlas-test';

    assert.equal(getDedicatedTestMongoUri({ MONGODB_TEST_URI: srvUri }) === srvUri, true);
    assert.equal(assertDedicatedTestMongoUri(srvUri), 'portfolio_test');
    assert.equal(assertDedicatedTestMongoUri(atlasStyleSrvUri), 'portfolio_test');
    assert.equal(getDedicatedTestMongoUri({ MONGODB_TEST_URI: seedListUri }) === seedListUri, true);
    assert.equal(assertDedicatedTestMongoUri(seedListUri), 'portfolio_test');
    assert.equal(assertDedicatedTestMongoUri('mongodb://localhost:27017/portfolio_test'), 'portfolio_test');
  });

  await t.test('rejects SRV IP literals while accepting an SRV DNS hostname', () => {
    for (const uri of [
      'mongodb+srv://127.0.0.1/portfolio_test',
      'mongodb+srv://[2001:db8::1]/portfolio_test',
    ]) {
      assert.throws(() => assertDedicatedTestMongoUri(uri));
    }
    assert.equal(
      assertDedicatedTestMongoUri('mongodb+srv://cluster.example.test/portfolio_test'),
      'portfolio_test'
    );
  });

  await t.test('validates query option syntax without rejecting encoded values', () => {
    for (const query of [
      'tls',
      '=true',
      'tls=true&&authSource=admin',
      'tls=true&',
      'tls=',
      'tls=%zz',
    ]) {
      assert.throws(() => assertDedicatedTestMongoUri(`mongodb://seed.example.test/portfolio_test?${query}`));
    }

    assert.equal(
      assertDedicatedTestMongoUri('mongodb://seed.example.test/portfolio_test?tls=true&authSource=admin&appName=portfolio%20test'),
      'portfolio_test'
    );
  });

  await t.test('validation errors do not expose URI fixtures or synthetic credentials', () => {
    const syntheticCredentials = 'synthetic-user:synthetic-password';
    const uri = `mongodb+srv://${syntheticCredentials}@127.0.0.1/portfolio_test`;
    let error;
    try {
      assertDedicatedTestMongoUri(uri);
    } catch (caught) {
      error = caught;
    }

    assert.ok(error instanceof Error);
    assert.equal(error.message.includes(syntheticCredentials), false);
    assert.equal(error.message.includes(uri), false);
  });

  await t.test('rejects production database names, malformed URIs, and unsafe hosts', () => {
    for (const uri of [
      'mongodb+srv://cluster.example.test/my_portfolio',
      'mongodb://seed-a.example.test:27017,seed-b.example.test:27017/production',
      'mongodb:///portfolio_test',
      'mongodb+srv://cluster.example.test:27017/portfolio_test',
      'mongodb+srv://seed-a.example.test,seed-b.example.test/portfolio_test',
      'mongodb://seed-a.example.test:invalid,seed-b.example.test:27017/portfolio_test',
      'mongodb://bad_host.example.test:27017,seed-b.example.test:27017/portfolio_test',
      'mongodb://seed-a.example.test:27017,,seed-b.example.test:27017/portfolio_test',
      'mongodb://seed-a.example.test:27017/portfolio_test/other',
      'mongodb://seed-a.example.test:27017/portfolio_test#fragment',
      'mongodb://seed-a.example.test:27017/portfolio_test?bad=%zz',
      'https://example.test/portfolio_test',
    ]) {
      assert.throws(() => assertDedicatedTestMongoUri(uri));
    }
  });

  await t.test('requires MONGODB_TEST_URI and never falls back to MONGODB_URI', () => {
    const uri = 'mongodb://localhost:27017/portfolio_test';
    assert.throws(() => getDedicatedTestMongoUri({}), /MONGODB_TEST_URI is required/);
    assert.throws(
      () => getDedicatedTestMongoUri({ MONGODB_URI: uri }),
      /MONGODB_TEST_URI is required/
    );
    assert.throws(
      () => getDedicatedTestMongoUri({ MONGODB_TEST_URI: '   ', MONGODB_URI: uri }),
      /MONGODB_TEST_URI is required/
    );
  });

  await t.test('cleanup refuses a non-test URI before opening a connection', async () => {
    const databaseName = `p3_${randomUUID().replaceAll('-', '')}`;
    assert.equal(assertDedicatedTestDatabaseName(databaseName), databaseName);
    assert.throws(() => assertDedicatedTestDatabaseName(`p3_${'a'.repeat(32)}`));
    let createConnectionCalled = false;
    const fakeMongoose = {
      connection: {},
      createConnection() {
        createConnectionCalled = true;
        throw new Error('Unexpected connection attempt.');
      },
    };

    await assert.rejects(
      cleanDedicatedTestDatabase(databaseName, 'mongodb://localhost:27017/my_portfolio', fakeMongoose),
      /explicitly named for testing/
    );
    assert.equal(createConnectionCalled, false);
  });

  await t.test('cleanup scopes a standard seed-list URI to the generated p3 UUID database', async () => {
    const databaseName = `p3_${randomUUID().replaceAll('-', '')}`;
    const seedListUri = 'mongodb://test-user:test-password@seed-a.example.test:27017,seed-b.example.test:27017/portfolio_test?tls=true&authSource=admin';
    assert.equal(assertDedicatedTestDatabaseName(databaseName), databaseName);

    let observedOptions;
    const documentCounts = new Map([['users', 2], ['messages', 1]]);
    let dropDatabaseCalled = false;
    const connection = {
      readyState: 1,
      name: databaseName,
      db: {
        databaseName,
        listCollections() {
          return { toArray: async () => [...documentCounts.keys()].map((name) => ({ name, type: 'collection' })) };
        },
        collection(name) {
          return {
            async deleteMany(filter) {
              assert.deepEqual(filter, {});
              const deletedCount = documentCounts.get(name) ?? 0;
              documentCounts.set(name, 0);
              return { acknowledged: true, deletedCount };
            },
            async countDocuments() { return documentCounts.get(name) ?? 0; },
          };
        },
      },
      async asPromise() {},
      async dropDatabase() { dropDatabaseCalled = true; throw new Error('not permitted'); },
      async close() { connection.readyState = 0; },
    };
    const fakeMongoose = {
      connection: {},
      createConnection(uri, options) {
        assert.equal(uri === seedListUri, true);
        observedOptions = options;
        return connection;
      },
    };

    assert.deepEqual(await cleanDedicatedTestDatabase(databaseName, seedListUri, fakeMongoose), {
      collections: 2,
      deletedDocuments: 3,
    });
    assert.equal(observedOptions.dbName, databaseName);
    assert.equal(dropDatabaseCalled, false);
    assert.equal(documentCounts.get('users'), 0);
    assert.equal(documentCounts.get('messages'), 0);
    assert.equal(connection.readyState, 0);
  });

  await t.test('uses the socket peer address rather than forwarded headers in development', () => {
    const request = {
      socket: { remoteAddress: '10.0.0.8' },
      get: () => '203.0.113.40',
    };
    assert.equal(
      getAuthRateLimitKey(request, 'development'),
      getAuthRateLimitKey({ socket: { remoteAddress: '10.0.0.8' } }, 'test')
    );
  });
});
