import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  hashUploadOwnershipProof,
  inspectNewProjectImages,
  markProjectAssetsCommitted,
  persistStagedProjectAsset,
  queueRemovedProjectAssets,
  reserveProjectAssetsForMutation,
} from '../services/projectAssetLifecycle.js';

const publicId = 'portfolio/projects/12345678-1234-4234-8234-123456789012';
const token = 'synthetic-ownership-proof';
const adminId = '507f1f77bcf86cd799439012';
const identity = {
  publicId,
  folder: 'portfolio/projects',
  resourceType: 'image',
  cloudName: 'test-cloud',
  assetId: 'a'.repeat(32),
  version: 123,
  secureUrl: 'https://res.cloudinary.com/test-cloud/image/upload/portfolio/projects/12345678-1234-4234-8234-123456789012.jpg',
  format: 'jpg',
  bytes: 1024,
};

function query(value) {
  const result = {
    lean: () => Promise.resolve(value),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return result;
}

test('staged record creation stores only a SHA-256 ownership proof and fixed asset fields', async () => {
  let created;
  const signature = {
    cloudName: identity.cloudName,
    folder: identity.folder,
    publicId,
    resourceType: 'image',
    uploadToken: token,
  };
  const returned = await persistStagedProjectAsset(signature, adminId, {
    assetModel: { async create(record) { created = record; } },
    now: () => new Date('2026-12-28T12:00:00.000Z'),
  });
  assert.equal(returned, signature);
  assert.equal(created.publicId, publicId);
  assert.equal(created.folder, 'portfolio/projects');
  assert.equal(created.resourceType, 'image');
  assert.equal(String(created.ownerAdminId), adminId);
  assert.equal(created.uploadProofHash, createHash('sha256').update(token).digest('hex'));
  assert.equal(created.uploadProofHash, hashUploadOwnershipProof(token));
  assert.equal(JSON.stringify(created).includes(token), false);
  assert.equal(created.state, 'staged');
});

test('new image inspection binds proof verification to the authenticated administrator and asset identity', async () => {
  const calls = [];
  const result = await inspectNewProjectImages({
    thumbnail: { url: identity.secureUrl, publicId, uploadToken: token },
  }, {
    adminId,
    cloudinaryService: {
      verifyUploadProof(receivedToken, receivedId, receivedAdmin) {
        calls.push([receivedToken, receivedId, receivedAdmin]);
      },
      async inspectManagedImage(input) { assert.deepEqual(input, { url: identity.secureUrl, publicId }); return identity; },
    },
  });
  assert.deepEqual(calls, [[token, publicId, adminId]]);
  assert.deepEqual(result.get(publicId), identity);

  await assert.rejects(inspectNewProjectImages({
    thumbnail: { url: identity.secureUrl, publicId },
  }, { adminId, cloudinaryService: {} }), { code: 'CLOUDINARY_UPLOAD_PROOF_INVALID' });
});

test('staged reservation atomically changes state and binds the stored resource identity', async () => {
  let call;
  const session = { id: 'transaction-session' };
  const assetModel = {
    findOneAndUpdate(filter, update, options) {
      call = { filter, update, options };
      return query({ _id: 'asset-row' });
    },
  };
  const reservations = await reserveProjectAssetsForMutation([
    { publicId, uploadToken: token },
    { publicId, uploadToken: token },
  ], new Map([[publicId, identity]]), { adminId, session, assetModel });
  assert.equal(reservations.length, 1);
  assert.equal(call.filter.state, 'staged');
  assert.equal(call.filter.ownerAdminId, adminId);
  assert.equal(call.filter.uploadProofHash, hashUploadOwnershipProof(token));
  assert.equal(call.update.$set.state, 'committing');
  assert.equal(call.update.$set.assetId, identity.assetId);
  assert.equal(call.options.session, session);
});

test('a staged asset cannot be reserved by a different administrator', async () => {
  let filter;
  const otherAdminId = '507f1f77bcf86cd799439099';
  await assert.rejects(reserveProjectAssetsForMutation([
    { publicId, uploadToken: token },
  ], new Map([[publicId, identity]]), {
    adminId: otherAdminId,
    assetModel: {
      findOneAndUpdate(receivedFilter) {
        filter = receivedFilter;
        return query(null);
      },
    },
  }), { code: 'CLOUDINARY_UPLOAD_PROOF_INVALID' });
  assert.equal(filter.ownerAdminId, otherAdminId);
  assert.equal(filter.uploadProofHash, hashUploadOwnershipProof(token));
});

test('commit consumes the hashed proof only after the project transaction succeeds', async () => {
  let call;
  await markProjectAssetsCommitted([{ id: 'asset-row', leaseToken: 'lease' }], {
    session: 'session',
    assetModel: { async updateOne(...args) { call = args; return { matchedCount: 1 }; } },
    now: () => new Date('2026-12-28T12:01:00.000Z'),
  });
  assert.equal(call[0].state, 'committing');
  assert.equal(call[0].leaseToken, 'lease');
  assert.equal(call[1].$set.state, 'committed');
  assert.equal(call[1].$unset.uploadProofHash, 1);
  assert.equal(call[2].session, 'session');
});

test('removed legacy project assets are queued only when no Project document references them', async () => {
  const created = [];
  let existsCalls = 0;
  const result = await queueRemovedProjectAssets([publicId], {
    session: 'session',
    adminId,
    projectModel: {
      findOne() { existsCalls += 1; return { select: () => query(null) }; },
    },
    assetModel: {
      findOne() { return { select: () => query(null) }; },
      async create(records, options) { created.push({ records, options }); },
    },
    now: () => new Date('2026-12-28T12:00:00.000Z'),
  });
  assert.equal(existsCalls, 1);
  assert.deepEqual(result.queued, [publicId]);
  assert.equal(created[0].records[0].state, 'pendingCleanup');
  assert.equal(created[0].records[0].ownerAdminId, adminId);
  assert.equal(created[0].options.session, 'session');
});
