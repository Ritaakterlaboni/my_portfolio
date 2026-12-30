import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getProjectAssetCleanupConfig,
  getProjectAssetCleanupStatus,
  runProjectAssetCleanup,
} from '../services/projectAssetCleanup.js';

const now = () => new Date('2026-12-28T12:00:00.000Z');
const config = { graceHours: 24, batchSize: 20 };
const managedRecordFields = {
  ownerAdminId: '507f1f77bcf86cd799439012',
  folder: 'portfolio/projects',
  resourceType: 'image',
};

function query(value) {
  return {
    sort() { return this; },
    limit() { return this; },
    select() { return this; },
    lean() { return Promise.resolve(value); },
  };
}

function cleanupModel(rows, onUpdate = async () => ({ matchedCount: 1 })) {
  return {
    find(filter) { this.lastFilter = filter; return query(rows); },
    findOneAndUpdate(filter, update) { return query(onUpdate(filter, update)); },
    updateOne(filter, update) { return onUpdate(filter, update); },
  };
}

test('cleanup configuration defaults to 24 hours and a bounded batch and rejects unsafe values', () => {
  assert.deepEqual(getProjectAssetCleanupConfig({}), { graceHours: 24, batchSize: 50 });
  assert.deepEqual(getProjectAssetCleanupConfig({
    PROJECT_UPLOAD_CLEANUP_GRACE_HOURS: '48',
    PROJECT_UPLOAD_CLEANUP_BATCH_SIZE: '25',
  }), { graceHours: 48, batchSize: 25 });
  for (const invalid of ['0', '-1', '1.5', '999999', 'abc']) {
    assert.throws(() => getProjectAssetCleanupConfig({ PROJECT_UPLOAD_CLEANUP_BATCH_SIZE: invalid }));
    assert.throws(() => getProjectAssetCleanupConfig({ PROJECT_UPLOAD_CLEANUP_GRACE_HOURS: invalid }));
  }
  assert.throws(() => getProjectAssetCleanupConfig({ NODE_ENV: 'development' }, { requireEnabled: true }));
  assert.throws(() => getProjectAssetCleanupConfig({ NODE_ENV: 'production' }, { requireEnabled: true }));
});

test('cleanup query uses grace boundaries and never scans Cloudinary directly', async () => {
  const assetModel = cleanupModel([]);
  let providerCalls = 0;
  const summary = await runProjectAssetCleanup({
    config,
    assetModel,
    projectModel: {},
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(assetModel.lastFilter.$or[0].createdAt.$lte.toISOString(), '2026-12-27T12:00:00.000Z');
  assert.equal(summary.examined, 0);
  assert.equal(providerCalls, 0);
});

test('an asset exactly at the grace cutoff can be claimed and cleaned', async () => {
  const cutoff = new Date('2026-12-27T12:00:00.000Z');
  const candidate = {
    ...managedRecordFields,
    _id: 'grace-boundary',
    publicId: 'portfolio/projects/72345678-1234-4234-8234-123456789012',
    state: 'staged',
    createdAt: cutoff,
    cleanupAttempts: 0,
  };
  let claimFilter;
  const assetModel = {
    find() { return query([candidate]); },
    findOneAndUpdate(filter, update) {
      claimFilter = filter;
      return query({ ...candidate, state: 'cleaning', leaseToken: update.$set.leaseToken });
    },
    async updateOne() { return { matchedCount: 1 }; },
  };
  const summary = await runProjectAssetCleanup({
    config,
    assetModel,
    projectModel: { async exists() { return null; } },
    cloudinaryService: { async deleteManagedAsset() { return { deleted: true }; } },
    now,
  });
  assert.equal(claimFilter.createdAt.$lte.toISOString(), cutoff.toISOString());
  assert.equal(summary.deleted, 1);
});

test('existing untracked Cloudinary assets are never swept by the database-record cleanup', async () => {
  let providerCalls = 0;
  const summary = await runProjectAssetCleanup({
    config,
    assetModel: cleanupModel([]),
    projectModel: { async exists() { return null; } },
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(summary.examined, 0);
  assert.equal(providerCalls, 0);
});

test('a concurrent cleanup claim has one winner', async () => {
  const record = {
    ...managedRecordFields,
    _id: 'asset-1',
    publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 0,
    leaseToken: '',
  };
  let state = 'pendingCleanup';
  let providerCalls = 0;
  const assetModel = {
    find() { return query([{ ...record, state }]); },
    async findOneAndUpdate(filter, update) {
      if (filter.state !== state) return null;
      state = update.$set.state;
      return { ...record, state, leaseToken: update.$set.leaseToken };
    },
    async updateOne() { return { matchedCount: 1 }; },
  };
  const dependencies = {
    config,
    assetModel,
    projectModel: { async exists() { return null; } },
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true, assetId: 'a'.repeat(32), version: 7 }; } },
    now,
  };
  const results = await Promise.all([runProjectAssetCleanup(dependencies), runProjectAssetCleanup(dependencies)]);
  assert.equal(providerCalls, 1);
  assert.equal(results.reduce((sum, item) => sum + item.deleted, 0), 1);
  assert.equal(results.reduce((sum, item) => sum + item.skipped, 0), 1);
});

test('MongoDB reference-check failure does not call Cloudinary and leaves cleanup recoverable', async () => {
  const candidate = {
    ...managedRecordFields,
    _id: 'asset-db-failure',
    publicId: 'portfolio/projects/22345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 0,
  };
  let providerCalls = 0;
  let cleanupState = 'pendingCleanup';
  const assetModel = {
    find() { return query([candidate]); },
    async findOneAndUpdate(_filter, update) {
      cleanupState = update.$set.state;
      return { ...candidate, state: 'cleaning', leaseToken: update.$set.leaseToken };
    },
    async updateOne() { return { matchedCount: 1 }; },
  };
  await assert.rejects(runProjectAssetCleanup({
    config,
    assetModel,
    projectModel: { async exists() { throw new Error('database unavailable'); } },
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true }; } },
    now,
  }));
  assert.equal(providerCalls, 0);
  assert.equal(cleanupState, 'cleaning');
});

test('referenced assets are committed and preserved without provider deletion', async () => {
  let cleanupClaim;
  let committedUpdate;
  let providerCalls = 0;
  const candidate = {
    ...managedRecordFields,
    _id: 'asset-referenced',
    publicId: 'portfolio/projects/32345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 0,
  };
  const assetModel = {
    find() { return query([candidate]); },
    findOneAndUpdate(_filter, value) { cleanupClaim = value; return query({ ...candidate, state: 'cleaning', leaseToken: value.$set.leaseToken }); },
    async updateOne(_filter, value) { committedUpdate = value; return { matchedCount: 1 }; },
  };
  const summary = await runProjectAssetCleanup({
    config, assetModel,
    projectModel: { async exists() { return { _id: 'still-referenced' }; } },
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(summary.preserved, 1);
  assert.equal(cleanupClaim.$set.state, 'cleaning');
  assert.equal(committedUpdate.$set.state, 'committed');
  assert.equal(providerCalls, 0);
});

test('Cloudinary failures persist pending state with a safe retry code and backoff', async () => {
  let stateUpdate;
  const candidate = {
    ...managedRecordFields,
    _id: 'asset-cloud-failure',
    publicId: 'portfolio/projects/42345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 2,
  };
  const assetModel = {
    find() { return query([candidate]); },
    findOneAndUpdate(_filter, update) { return query({ ...candidate, state: 'cleaning', leaseToken: update.$set.leaseToken }); },
    async updateOne(_filter, update) { stateUpdate = update; return { matchedCount: 1 }; },
  };
  const summary = await runProjectAssetCleanup({
    config, assetModel,
    projectModel: { async exists() { return null; } },
    cloudinaryService: { async deleteManagedAsset() { throw new Error('provider detail must not be stored'); } },
    now,
  });
  assert.equal(summary.pending, 1);
  assert.equal(stateUpdate.$set.state, 'pendingCleanup');
  assert.equal(stateUpdate.$set.cleanupAttempts, 3);
  assert.equal(stateUpdate.$set.lastErrorCode, 'CLOUDINARY_UNAVAILABLE');
  assert.equal(stateUpdate.$set.nextAttemptAt.toISOString(), '2026-12-28T12:04:00.000Z');
});

test('a Cloudinary not-found result is idempotently recorded as cleaned', async () => {
  let update;
  const candidate = {
    ...managedRecordFields,
    _id: 'asset-already-gone',
    publicId: 'portfolio/projects/52345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 1,
  };
  const assetModel = {
    find() { return query([candidate]); },
    findOneAndUpdate(_filter, value) { return query({ ...candidate, state: 'cleaning', leaseToken: value.$set.leaseToken }); },
    async updateOne(_filter, value) { update = value; return { matchedCount: 1 }; },
  };
  const summary = await runProjectAssetCleanup({
    config, assetModel,
    projectModel: { async exists() { return null; } },
    cloudinaryService: { async deleteManagedAsset() { return { deleted: false, alreadyMissing: true }; } },
    now,
  });
  assert.equal(summary.alreadyMissing, 1);
  assert.equal(update.$set.state, 'deleted');
});

test('admin cleanup status contains only safe aggregate counts and ages', async () => {
  const pendingFilter = {
    $or: [
      { state: { $in: ['pendingCleanup', 'cleaning', 'committing'] } },
      { state: 'staged', createdAt: { $lte: new Date('2026-12-27T12:00:00.000Z') } },
    ],
  };
  const status = await getProjectAssetCleanupStatus({
    now,
    assetModel: {
      async countDocuments(filter) { return filter.state === 'deleted' ? 7 : 2; },
      findOne(filter) { assert.deepEqual(filter, pendingFilter); return query({ createdAt: new Date('2026-12-28T10:00:00.000Z') }); },
    },
  });
  assert.deepEqual(status, {
    pendingCleanupCount: 2,
    oldestPendingCleanupAgeMs: 7_200_000,
    successfulCleanupCount: 7,
  });
  assert.equal(Object.hasOwn(status, 'publicId'), false);
  assert.equal(Object.hasOwn(status, 'ownerAdminId'), false);
});

test('cleanup refuses records without a verified admin owner or fixed folder/resource type', async () => {
  const invalid = {
    _id: 'invalid-owner',
    publicId: 'portfolio/projects/62345678-1234-4234-8234-123456789012',
    state: 'pendingCleanup',
    nextAttemptAt: now(),
    cleanupAttempts: 0,
    folder: 'portfolio/projects',
    resourceType: 'image',
  };
  let providerCalls = 0;
  let update;
  const assetModel = {
    find() { return query([invalid]); },
    findOneAndUpdate(_filter, value) { return query({ ...invalid, state: 'cleaning', leaseToken: value.$set.leaseToken }); },
    async updateOne(_filter, value) { update = value; return { matchedCount: 1 }; },
  };
  const summary = await runProjectAssetCleanup({
    config,
    assetModel,
    projectModel: { async exists() { throw new Error('must not reach reference check'); } },
    cloudinaryService: { async deleteManagedAsset() { providerCalls += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(summary.pending, 1);
  assert.equal(providerCalls, 0);
  assert.equal(update.$set.lastErrorCode, 'ASSET_RECORD_INVALID');
});
