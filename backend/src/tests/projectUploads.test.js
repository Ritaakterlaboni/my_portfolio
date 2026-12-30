import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import Project from '../models/Project.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { cloudinaryService } from '../services/cloudinaryService.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;
const TEST_ADMIN_ID = '507f1f77bcf86cd799439012';
const makePublicId = (suffix) => `portfolio/projects/12345678-1234-4234-8234-${suffix}`;

function accessCookie(role = 'admin') {
  const token = jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    audience: 'my-portfolio-admin',
    expiresIn: '5m',
    issuer: 'my-portfolio-api',
    subject: TEST_ADMIN_ID,
  });
  return `portfolio_access=${token}`;
}

function modelQuery(value) {
  return {
    select() { return this; },
    sort() { return this; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

test('project upload and cleanup-status routes enforce admin/CSRF and expose only safe data', async (t) => {
  const originals = {
    createUploadSignature: cloudinaryService.createUploadSignature,
    verifyUploadProof: cloudinaryService.verifyUploadProof,
    deleteManagedAsset: cloudinaryService.deleteManagedAsset,
    projectExists: Project.exists,
    assetCreate: ProjectAsset.create,
    assetFindOne: ProjectAsset.findOne,
    assetFindOneAndUpdate: ProjectAsset.findOneAndUpdate,
    assetUpdateOne: ProjectAsset.updateOne,
    assetCountDocuments: ProjectAsset.countDocuments,
  };
  const records = new Map();
  let signatureCounter = 0;
  let referenced = false;
  let deleted = 0;
  let server;

  try {
    ProjectAsset.create = async (record) => {
      records.set(record.publicId, { _id: `row-${records.size + 1}`, ...record });
      return records.get(record.publicId);
    };
    ProjectAsset.findOne = (filter) => modelQuery(records.get(filter.publicId) ?? null);
    ProjectAsset.findOneAndUpdate = (filter, update) => {
      const record = [...records.values()].find((item) => item._id === filter._id);
      if (!record || record.state !== filter.state || record.ownerAdminId !== filter.ownerAdminId
        || record.uploadProofHash !== filter.uploadProofHash) return modelQuery(null);
      Object.assign(record, update.$set);
      return modelQuery({ ...record });
    };
    ProjectAsset.updateOne = async (filter, update) => {
      const record = [...records.values()].find((item) => item._id === filter._id);
      if (!record || record.state !== filter.state || record.leaseToken !== filter.leaseToken) return { matchedCount: 0 };
      Object.assign(record, update.$set);
      return { matchedCount: 1 };
    };
    ProjectAsset.countDocuments = async (filter) => filter.state === 'deleted' ? 4 : 2;
    Project.exists = async () => referenced;

    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    const request = async (path, { method = 'POST', body, role = 'admin', authenticated = true, csrf = true } = {}) => {
      const headers = { 'Content-Type': 'application/json' };
      if (authenticated) headers.Cookie = accessCookie(role);
      if (csrf) headers.Origin = 'http://localhost:3000';
      const response = await fetch(`${origin}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      return { response, body: await response.json() };
    };

    cloudinaryService.createUploadSignature = async () => {
      signatureCounter += 1;
      const suffix = String(signatureCounter).padStart(12, '0');
      return {
        cloudName: 'example-cloud',
        apiKey: 'synthetic-key',
        timestamp: 1_700_000_000,
        signature: 'synthetic-signature',
        folder: 'portfolio/projects',
        publicId: makePublicId(suffix),
        allowedFormats: ['jpg', 'png', 'webp', 'avif'],
        resourceType: 'image',
        uploadToken: `synthetic-proof-${signatureCounter}`,
      };
    };
    cloudinaryService.verifyUploadProof = (token, id, adminId) => {
      assert.equal(token, `synthetic-proof-${id.endsWith('000000000001') ? 1 : 2}`);
      assert.equal(adminId, TEST_ADMIN_ID);
    };
    cloudinaryService.deleteManagedAsset = async () => {
      deleted += 1;
      return { deleted: true };
    };

    await t.test('signature route persists a proof hash and accepts no caller-controlled upload parameters', async () => {
      const unauthenticated = await request('/api/admin/projects/upload-signature', {
        body: { purpose: 'project-image' }, authenticated: false,
      });
      const nonAdmin = await request('/api/admin/projects/upload-signature', {
        body: { purpose: 'project-image' }, role: 'user',
      });
      const missingCsrf = await request('/api/admin/projects/upload-signature', {
        body: { purpose: 'project-image' }, csrf: false,
      });
      const arbitrary = await request('/api/admin/projects/upload-signature', {
        body: { purpose: 'project-image', public_id: 'other/asset', folder: 'other' },
      });
      const valid = await request('/api/admin/projects/upload-signature', { body: { purpose: 'project-image' } });

      assert.equal(unauthenticated.response.status, 401);
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(missingCsrf.response.status, 403);
      assert.equal(arbitrary.response.status, 400);
      assert.equal(valid.response.status, 200);
      assert.equal(valid.body.data.folder, 'portfolio/projects');
      assert.equal(Object.hasOwn(valid.body.data, 'apiSecret'), false);
      const stored = records.get(valid.body.data.publicId);
      assert.equal(stored.state, 'staged');
      assert.equal(stored.ownerAdminId, TEST_ADMIN_ID);
      assert.equal(stored.uploadProofHash, createHash('sha256').update(valid.body.data.uploadToken).digest('hex'));
      assert.equal(JSON.stringify(stored).includes(valid.body.data.uploadToken), false);
    });

    await t.test('staged cleanup requires proof/CSRF, preserves referenced assets, and deletes eligible assets', async () => {
      const noProof = await request('/api/admin/projects/upload-cleanup', { body: { publicId: makePublicId('000000000001') } });
      const missingCsrf = await request('/api/admin/projects/upload-cleanup', {
        body: { publicId: makePublicId('000000000001'), uploadToken: 'synthetic-proof-1' }, csrf: false,
      });
      referenced = true;
      const inUse = await request('/api/admin/projects/upload-cleanup', {
        body: { publicId: makePublicId('000000000001'), uploadToken: 'synthetic-proof-1' },
      });
      assert.equal(noProof.response.status, 400);
      assert.equal(missingCsrf.response.status, 403);
      assert.equal(inUse.response.status, 409, `${JSON.stringify(inUse.body)} state=${records.get(makePublicId('000000000001'))?.state}`);
      assert.equal(deleted, 0);
      assert.equal(records.get(makePublicId('000000000001')).state, 'committed');

      referenced = false;
      const secondSignature = await request('/api/admin/projects/upload-signature', { body: { purpose: 'project-image' } });
      const safeCleanup = await request('/api/admin/projects/upload-cleanup', {
        body: { publicId: secondSignature.body.data.publicId, uploadToken: secondSignature.body.data.uploadToken },
      });
      assert.equal(safeCleanup.response.status, 200);
      assert.equal(deleted, 1);
      assert.deepEqual(safeCleanup.body.data.assetCleanup, { deleted: 1, pending: 0, preserved: 0, alreadyMissing: 0 });
    });

    await t.test('cleanup status is admin-only and returns aggregate fields only', async () => {
      const anonymous = await request('/api/admin/projects/upload-cleanup-status', { method: 'GET', authenticated: false });
      const nonAdmin = await request('/api/admin/projects/upload-cleanup-status', { method: 'GET', role: 'user' });
      const response = await request('/api/admin/projects/upload-cleanup-status', { method: 'GET' });
      assert.equal(anonymous.response.status, 401);
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(response.response.status, 200);
      assert.equal(response.body.data.pendingCleanupCount, 2);
      assert.equal(response.body.data.successfulCleanupCount, 4);
      assert.deepEqual(Object.keys(response.body.data).sort(), [
        'oldestPendingCleanupAgeMs', 'pendingCleanupCount', 'successfulCleanupCount',
      ]);
      assert.equal(JSON.stringify(response.body).includes('portfolio/projects/'), false);
    });
  } finally {
    cloudinaryService.createUploadSignature = originals.createUploadSignature;
    cloudinaryService.verifyUploadProof = originals.verifyUploadProof;
    cloudinaryService.deleteManagedAsset = originals.deleteManagedAsset;
    Project.exists = originals.projectExists;
    ProjectAsset.create = originals.assetCreate;
    ProjectAsset.findOne = originals.assetFindOne;
    ProjectAsset.findOneAndUpdate = originals.assetFindOneAndUpdate;
    ProjectAsset.updateOne = originals.assetUpdateOne;
    ProjectAsset.countDocuments = originals.assetCountDocuments;
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
