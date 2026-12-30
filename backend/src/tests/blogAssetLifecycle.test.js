import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  getBlogAssetCleanupStatus,
  hashBlogUploadProof,
  markBlogAssetsCommitted,
  persistStagedBlogAsset,
  queueRemovedBlogAssets,
  reserveBlogAssetForMutation,
  runBlogAssetCleanup,
} from '../services/blogAssetLifecycle.js';
import { getBlogAssetCleanupConfig } from '../services/blogAssetCleanup.js';

const adminId = '507f1f77bcf86cd799439011';
const publicId = 'portfolio/blog-covers/12345678-1234-4234-8234-123456789012';
const proof = 'synthetic-blog-upload-proof';

function matches(document, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((clause) => matches(document, clause));
    const actual = key.split('.').reduce((value, part) => value?.[part], document);
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      if ('$in' in expected) return expected.$in.includes(actual);
      if ('$lte' in expected) return actual instanceof Date && actual <= expected.$lte;
      return false;
    }
    return String(actual) === String(expected);
  });
}

function query(value) {
  return {
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    session() { return this; },
    lean: async () => value,
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

class MemoryAssetModel {
  constructor(records = []) { this.records = records; }
  async create(input) {
    const record = { _id: randomUUID(), cleanupAttempts: 0, ...input };
    this.records.push(record);
    return record;
  }
  findOne(filter) { return query(this.records.find((record) => matches(record, filter)) ?? null); }
  find(filter) { return { sort: () => ({ limit: (count) => query(this.records.filter((record) => matches(record, filter)).slice(0, count)) }) }; }
  findOneAndUpdate(filter, update) {
    const record = this.records.find((item) => matches(item, filter));
    if (!record) return query(null);
    Object.assign(record, update.$set ?? {});
    for (const key of Object.keys(update.$unset ?? {})) delete record[key];
    return query({ ...record });
  }
  async updateOne(filter, update) {
    const record = this.records.find((item) => matches(item, filter));
    if (!record) return { matchedCount: 0 };
    Object.assign(record, update.$set ?? {});
    for (const key of Object.keys(update.$unset ?? {})) delete record[key];
    return { matchedCount: 1 };
  }
  async countDocuments(filter) { return this.records.filter((record) => matches(record, filter)).length; }
}

function stagedAsset(overrides = {}) {
  return {
    _id: randomUUID(),
    publicId,
    folder: 'portfolio/blog-covers',
    resourceType: 'image',
    ownerAdminId: adminId,
    uploadProofHash: hashBlogUploadProof(proof),
    state: 'staged',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    nextAttemptAt: new Date('2025-01-01T00:00:00Z'),
    ...overrides,
  };
}

test('staged blog asset persists only a proof hash and reservation is admin-bound', async () => {
  const model = new MemoryAssetModel();
  const signature = { folder: 'portfolio/blog-covers', resourceType: 'image', publicId, cloudName: 'example-cloud', uploadToken: proof };
  await persistStagedBlogAsset(signature, adminId, { assetModel: model, now: () => new Date('2026-01-01T00:00:00Z') });
  assert.equal(model.records.length, 1);
  assert.equal(model.records[0].uploadProofHash, hashBlogUploadProof(proof));
  assert.equal(JSON.stringify(model.records[0]).includes(proof), false);

  const identities = new Map([[publicId, { assetId: 'a'.repeat(32), version: 7, secureUrl: 'https://res.cloudinary.com/x/image/upload/cover.jpg', format: 'jpg', bytes: 100 }]]);
  const coverImage = { publicId, uploadToken: proof };
  await assert.rejects(reserveBlogAssetForMutation(coverImage, identities, { adminId: '507f1f77bcf86cd799439012', assetModel: model }), (error) => error.code === 'BLOG_UPLOAD_PROOF_INVALID');
  const reservations = await reserveBlogAssetForMutation(coverImage, identities, { adminId, assetModel: model });
  assert.equal(model.records[0].state, 'committing');
  await markBlogAssetsCommitted(reservations, { assetModel: model, now: () => new Date('2026-01-01T00:01:00Z') });
  assert.equal(model.records[0].state, 'committed');
  assert.equal(model.records[0].uploadProofHash, undefined);
});

test('cleanup preserves untracked legacy assets and prevents deletion on reference or database failure', async () => {
  const legacy = await queueRemovedBlogAssets([publicId], {
    adminId,
    blogPostModel: { findOne: () => query(null) },
    assetModel: new MemoryAssetModel(),
  });
  assert.deepEqual(legacy.queued, []);
  assert.equal(legacy.preserved, 1);

  const now = () => new Date('2026-01-03T00:00:00Z');
  const referencedModel = new MemoryAssetModel([stagedAsset()]);
  let deletes = 0;
  const referenced = await runBlogAssetCleanup({
    config: { graceHours: 24, batchSize: 10 },
    assetModel: referencedModel,
    blogPostModel: { exists: async () => ({ _id: 'referenced' }) },
    cloudinaryService: { async deleteManagedAsset() { deletes += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(referenced.preserved, 1);
  assert.equal(deletes, 0);

  const unavailableModel = new MemoryAssetModel([stagedAsset()]);
  const unavailable = await runBlogAssetCleanup({
    config: { graceHours: 24, batchSize: 10 },
    assetModel: unavailableModel,
    blogPostModel: { exists: async () => { throw new Error('synthetic database outage'); } },
    cloudinaryService: { async deleteManagedAsset() { deletes += 1; return { deleted: true }; } },
    now,
  });
  assert.equal(unavailable.pending, 1);
  assert.equal(unavailableModel.records[0].lastErrorCode, 'DATABASE_VERIFY_FAILED');
  assert.equal(deletes, 0);
});

test('cleanup retains retryable state after Cloudinary failure and later runs idempotently', async () => {
  const model = new MemoryAssetModel([stagedAsset()]);
  const now = () => new Date('2026-01-03T00:00:00Z');
  const first = await runBlogAssetCleanup({
    config: { graceHours: 24, batchSize: 10 }, assetModel: model,
    blogPostModel: { exists: async () => null },
    cloudinaryService: { async deleteManagedAsset() { throw new Error('synthetic provider failure'); } },
    now,
  });
  assert.equal(first.pending, 1);
  assert.equal(model.records[0].state, 'pendingCleanup');
  assert.equal(model.records[0].cleanupAttempts, 1);

  const retryNow = () => new Date('2026-01-03T00:02:00Z');
  let deleteCalls = 0;
  const second = await runBlogAssetCleanup({
    config: { graceHours: 24, batchSize: 10 }, assetModel: model,
    blogPostModel: { exists: async () => null },
    cloudinaryService: { async deleteManagedAsset() { deleteCalls += 1; return { deleted: true, assetId: 'a'.repeat(32), version: 7 }; } },
    now: retryNow,
  });
  assert.equal(second.deleted, 1);
  assert.equal(model.records[0].state, 'deleted');
  assert.equal(deleteCalls, 1);
  assert.equal((await runBlogAssetCleanup({
    config: { graceHours: 24, batchSize: 10 }, assetModel: model,
    blogPostModel: { exists: async () => null },
    cloudinaryService: { async deleteManagedAsset() { deleteCalls += 1; return { deleted: true }; } },
    now: () => new Date('2026-01-03T00:03:00Z'),
  })).examined, 0);
  assert.equal(deleteCalls, 1);
});

test('cleanup claims are concurrency-safe and recent staged assets are not eligible', async () => {
  const recent = stagedAsset({ createdAt: new Date('2026-01-02T23:30:00Z'), updatedAt: new Date('2026-01-02T23:30:00Z') });
  const old = stagedAsset({ publicId: 'portfolio/blog-covers/22345678-1234-4234-8234-123456789012' });
  const model = new MemoryAssetModel([recent, old]);
  const now = () => new Date('2026-01-03T00:00:00Z');
  let deletions = 0;
  const dependencies = {
    config: { graceHours: 24, batchSize: 10 },
    assetModel: model,
    blogPostModel: { exists: async () => null },
    cloudinaryService: { async deleteManagedAsset() { deletions += 1; await new Promise((resolve) => setTimeout(resolve, 5)); return { deleted: true }; } },
    now,
  };
  const summaries = await Promise.all([runBlogAssetCleanup(dependencies), runBlogAssetCleanup(dependencies)]);
  assert.equal(deletions, 1);
  assert.equal(recent.state, 'staged');
  assert.equal(old.state, 'deleted');
  assert.equal(summaries.reduce((sum, item) => sum + item.claimed, 0), 1);
});

test('cleanup status returns only aggregate counts and age', async () => {
  const pending = stagedAsset({ state: 'pendingCleanup', createdAt: new Date('2026-01-02T00:00:00Z') });
  const model = new MemoryAssetModel([pending]);
  const result = await getBlogAssetCleanupStatus({ assetModel: model, now: () => new Date('2026-01-03T00:00:00Z'), graceHours: 24 });
  assert.deepEqual(result, { pendingCleanupCount: 1, oldestPendingCleanupAgeMs: 86_400_000, successfulCleanupCount: 0 });
  assert.deepEqual(Object.keys(result).sort(), ['oldestPendingCleanupAgeMs', 'pendingCleanupCount', 'successfulCleanupCount']);
});

test('cleanup command configuration is explicit in production and bounded', () => {
  assert.throws(() => getBlogAssetCleanupConfig({ NODE_ENV: 'development' }, { requireEnabled: true }), (error) => error.code === 'BLOG_UPLOAD_CLEANUP_DISABLED');
  assert.throws(() => getBlogAssetCleanupConfig({ NODE_ENV: 'production', BLOG_UPLOAD_CLEANUP_ENABLED: 'false' }, { requireEnabled: true }), (error) => error.code === 'BLOG_UPLOAD_CLEANUP_DISABLED');
  assert.deepEqual(
    getBlogAssetCleanupConfig({ NODE_ENV: 'production', BLOG_UPLOAD_CLEANUP_ENABLED: 'true' }, { requireEnabled: true }),
    { graceHours: 24, batchSize: 50 }
  );
  assert.throws(() => getBlogAssetCleanupConfig({ BLOG_UPLOAD_CLEANUP_GRACE_HOURS: '0' }), (error) => error.code === 'INVALID_BLOG_UPLOAD_CLEANUP_CONFIG');
  assert.throws(() => getBlogAssetCleanupConfig({ BLOG_UPLOAD_CLEANUP_BATCH_SIZE: '201' }), (error) => error.code === 'INVALID_BLOG_UPLOAD_CLEANUP_CONFIG');
});
