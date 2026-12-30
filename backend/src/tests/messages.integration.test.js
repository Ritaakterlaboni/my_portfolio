import { assertIntegrationTestDnsConfigured } from './testDnsSetup.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { assertDedicatedTestDatabaseName, cleanDedicatedTestDatabase } from './testDatabaseCleanup.js';
import { getDedicatedTestMongoUri } from './testDatabaseConfig.js';

assertIntegrationTestDnsConfigured();
const testUri = getDedicatedTestMongoUri();
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';

const app = (await import('../app.js')).default;
const Message = (await import('../models/Message.js')).default;

test('contact message persists in a guarded dedicated MongoDB test database', async () => {
  const testDatabaseName = `p3_${randomUUID().replaceAll('-', '')}`;
  assertDedicatedTestDatabaseName(testDatabaseName);
  const temporaryEmail = `phase5-${randomUUID()}@example.test`;
  let databaseReady = false;
  let server;

  try {
    try {
      await mongoose.connect(testUri, {
        dbName: testDatabaseName,
        serverSelectionTimeoutMS: 10_000,
      });
    } catch (error) {
      const errorName = /^[A-Za-z0-9_]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
      const errorCode = /^[A-Z0-9_]{1,40}$/.test(error?.code ?? '') ? `, code ${error.code}` : '';
      throw new Error(`Dedicated integration test database connection failed (${errorName}${errorCode}).`);
    }
    assert.equal(mongoose.connection.name, testDatabaseName);
    assert.equal(mongoose.connection.db?.databaseName, testDatabaseName);
    databaseReady = true;
    await Message.init();

    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Phase Five Integration Test',
        email: temporaryEmail,
        subject: 'Persistence check',
        message: 'Temporary local integration record.',
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.success, true);

    const saved = await Message.findOne({ email: temporaryEmail }).lean();
    assert.ok(saved);
    assert.equal(saved.name, 'Phase Five Integration Test');
    assert.equal(saved.subject, 'Persistence check');
    assert.equal(saved.message, 'Temporary local integration record.');
    assert.equal(saved.isRead, false);
    assert.ok(saved.createdAt instanceof Date);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    try {
      if (databaseReady) {
        if (
          mongoose.connection.readyState !== 1
          || mongoose.connection.name !== testDatabaseName
          || mongoose.connection.db?.databaseName !== testDatabaseName
        ) {
          throw new Error('Refusing to clean up an unverified local test database.');
        }
        await cleanDedicatedTestDatabase(testDatabaseName, testUri);
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
