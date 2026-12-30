import { assertIntegrationTestDnsConfigured } from './testDnsSetup.js';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { assertDedicatedTestDatabaseName, cleanDedicatedTestDatabase } from './testDatabaseCleanup.js';
import { getDedicatedTestMongoUri } from './testDatabaseConfig.js';
import { cloudinaryService } from '../services/cloudinaryService.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { hashUploadOwnershipProof } from '../services/projectAssetLifecycle.js';

// This file never loads dotenv or consults MONGODB_URI. It is opt-in and uses
// the guarded dedicated test URI plus a fresh p3_<UUID> database per run.
assertIntegrationTestDnsConfigured();
const testUri = getDedicatedTestMongoUri();
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;
const Project = (await import('../models/Project.js')).default;
const TEST_ADMIN_ID = '507f1f77bcf86cd799439012';

const baseProject = (overrides = {}) => ({
  title: 'Phase Nine Portfolio CMS Project',
  slug: `phase-nine-${randomUUID()}`,
  shortDescription: 'A project created by isolated CMS integration tests.',
  description: 'Searchable project content for the database-backed project CMS test suite.',
  category: 'phase-nine-test',
  tags: ['react', 'express'],
  technologies: ['React', 'Express'],
  thumbnail: { url: '/images/project-test.png', altText: 'Temporary test project' },
  galleryImages: [],
  architectureNotes: 'Test-only architecture notes.',
  challenges: ['Test-only challenge.'],
  liveUrl: 'https://example.test/project',
  githubUrl: 'https://github.com/example/project',
  featured: false,
  displayOrder: 0,
  status: 'draft',
  ...overrides,
});

function accessCookie(role = 'admin', subject = TEST_ADMIN_ID) {
  const token = jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    audience: 'my-portfolio-admin',
    expiresIn: '5m',
    issuer: 'my-portfolio-api',
    subject,
  });
  return `portfolio_access=${token}`;
}

async function request(origin, path, {
  method = 'GET', body, role = 'admin', subject = TEST_ADMIN_ID, authenticated = true, csrf = true,
} = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) headers.Cookie = accessCookie(role, subject);
  if (csrf && ['POST', 'PATCH', 'DELETE'].includes(method)) headers.Origin = 'http://localhost:3000';
  const response = await fetch(`${origin}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { response, body: await response.json() };
}

test('Project CMS APIs work only against a guarded dedicated test database', async (t) => {
  const testDatabaseName = `p3_${randomUUID().replaceAll('-', '')}`;
  assertDedicatedTestDatabaseName(testDatabaseName);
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
    await Project.init();
    await ProjectAsset.init();

    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;

    await t.test('admin authorization rejects unauthenticated and non-admin requests', async () => {
      const unauthenticated = await request(origin, '/api/admin/projects', { authenticated: false });
      const nonAdmin = await request(origin, '/api/admin/projects', { role: 'user' });
      assert.equal(unauthenticated.response.status, 401);
      assert.equal(nonAdmin.response.status, 403);

      const missingCsrf = await request(origin, '/api/admin/projects', {
        method: 'POST',
        body: baseProject(),
        csrf: false,
      });
      assert.equal(missingCsrf.response.status, 403);
      assert.equal(missingCsrf.body.error.code, 'CSRF_REJECTED');
    });

    await t.test('Cloudinary signing route stays admin and CSRF protected and rejects caller-supplied parameters', async () => {
      const originalCreateSignature = cloudinaryService.createUploadSignature;
      const issued = {
        cloudName: 'example-cloud',
        apiKey: 'synthetic-key',
        timestamp: 1_700_000_000,
        signature: 'synthetic-signature',
        folder: 'portfolio/projects',
        publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
        resourceType: 'image',
        allowedFormats: ['jpg', 'png', 'webp', 'avif'],
        uploadToken: 'synthetic-upload-proof',
      };
      const calls = [];
      cloudinaryService.createUploadSignature = async (adminId) => {
        calls.push(adminId);
        return issued;
      };
      try {
        const unauthenticated = await request(origin, '/api/admin/projects/upload-signature', {
          method: 'POST', body: { purpose: 'project-image' }, authenticated: false,
        });
        const nonAdmin = await request(origin, '/api/admin/projects/upload-signature', {
          method: 'POST', body: { purpose: 'project-image' }, role: 'user',
        });
        const missingCsrf = await request(origin, '/api/admin/projects/upload-signature', {
          method: 'POST', body: { purpose: 'project-image' }, csrf: false,
        });
        const arbitrary = await request(origin, '/api/admin/projects/upload-signature', {
          method: 'POST', body: { purpose: 'project-image', folder: 'unrelated' },
        });
        const valid = await request(origin, '/api/admin/projects/upload-signature', {
          method: 'POST', body: { purpose: 'project-image' },
        });

        assert.equal(unauthenticated.response.status, 401);
        assert.equal(nonAdmin.response.status, 403);
        assert.equal(missingCsrf.response.status, 403);
        assert.equal(arbitrary.response.status, 400);
        assert.equal(valid.response.status, 200);
        assert.equal(valid.body.data.folder, 'portfolio/projects');
        assert.equal(Object.hasOwn(valid.body.data, 'apiSecret'), false);
        assert.equal(calls.length, 1);
        assert.equal(calls[0], TEST_ADMIN_ID);
        const staged = await ProjectAsset.findOne({ publicId: issued.publicId }).select('+uploadProofHash').lean();
        assert.equal(staged.state, 'staged');
        assert.equal(String(staged.ownerAdminId), TEST_ADMIN_ID);
        assert.equal(staged.folder, 'portfolio/projects');
        assert.equal(staged.resourceType, 'image');
        assert.equal(staged.uploadProofHash, hashUploadOwnershipProof(issued.uploadToken));
        assert.equal(JSON.stringify(staged).includes(issued.uploadToken), false);
      } finally {
        cloudinaryService.createUploadSignature = originalCreateSignature;
      }
    });

    await t.test('staged upload cleanup requires a proof and refuses assets referenced by projects', async () => {
      const originalVerifyProof = cloudinaryService.verifyUploadProof;
      const originalDelete = cloudinaryService.deleteManagedAsset;
      const referencedId = 'portfolio/projects/32345678-1234-4234-8234-123456789012';
      const freeId = 'portfolio/projects/42345678-1234-4234-8234-123456789012';
      const uploadToken = 'synthetic-upload-proof';
      await ProjectAsset.create([
        { publicId: referencedId, ownerAdminId: TEST_ADMIN_ID, folder: 'portfolio/projects', resourceType: 'image', uploadProofHash: hashUploadOwnershipProof(uploadToken), state: 'staged' },
        { publicId: freeId, ownerAdminId: TEST_ADMIN_ID, folder: 'portfolio/projects', resourceType: 'image', uploadProofHash: hashUploadOwnershipProof(uploadToken), state: 'staged' },
      ]);
      await Project.create(baseProject({
        slug: `phase-nine-staged-reference-${randomUUID()}`,
        thumbnail: {
          url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/32345678-1234-4234-8234-123456789012.jpg',
          altText: '',
          publicId: referencedId,
        },
      }));
      const deletedIds = [];
      cloudinaryService.verifyUploadProof = (token, id, adminId) => {
        assert.equal(token, uploadToken);
        assert.equal(adminId, TEST_ADMIN_ID);
        if (id !== referencedId && id !== freeId) throw new Error('synthetic proof mismatch');
        return true;
      };
      cloudinaryService.deleteManagedAsset = async (id) => {
        deletedIds.push(id);
        return { deleted: true, alreadyMissing: false };
      };
      try {
        const missingCsrf = await request(origin, '/api/admin/projects/upload-cleanup', {
          method: 'POST', body: { publicId: freeId, uploadToken }, csrf: false,
        });
        const referenced = await request(origin, '/api/admin/projects/upload-cleanup', {
          method: 'POST', body: { publicId: referencedId, uploadToken },
        });
        const free = await request(origin, '/api/admin/projects/upload-cleanup', {
          method: 'POST', body: { publicId: freeId, uploadToken },
        });
        assert.equal(missingCsrf.response.status, 403);
        assert.equal(referenced.response.status, 409);
        assert.equal(referenced.body.error.code, 'CLOUDINARY_ASSET_IN_USE');
        assert.equal(free.response.status, 200);
        assert.deepEqual(deletedIds, [freeId]);
        assert.equal((await ProjectAsset.findOne({ publicId: referencedId }).lean()).state, 'committed');
        assert.equal((await ProjectAsset.findOne({ publicId: freeId }).lean()).state, 'deleted');
      } finally {
        cloudinaryService.verifyUploadProof = originalVerifyProof;
        cloudinaryService.deleteManagedAsset = originalDelete;
      }
    });

    await t.test('admin creates a validated project and duplicate slugs are rejected', async () => {
      const input = baseProject({ slug: `phase-nine-create-${randomUUID()}`, status: 'published' });
      const created = await request(origin, '/api/admin/projects', { method: 'POST', body: input });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.project.slug, input.slug);
      assert.ok(created.body.data.project.id);

      const invalid = await request(origin, '/api/admin/projects', {
        method: 'POST',
        body: { ...baseProject(), title: undefined },
      });
      assert.equal(invalid.response.status, 400);
      assert.equal(invalid.body.error.code, 'INVALID_PROJECT');

      const duplicate = await request(origin, '/api/admin/projects', { method: 'POST', body: input });
      assert.equal(duplicate.response.status, 409);
      assert.equal(duplicate.body.error.code, 'PROJECT_SLUG_EXISTS');
    });

    await t.test('public listing excludes drafts while admin listing includes them', async () => {
      const category = `phase-nine-public-${randomUUID()}`;
      await Project.create(baseProject({ category, status: 'published' }));
      await Project.create(baseProject({ category, status: 'draft' }));

      const publicResult = await request(origin, `/api/projects?category=${category}`);
      const adminResult = await request(origin, `/api/admin/projects?category=${category}`);
      assert.equal(publicResult.response.status, 200);
      assert.equal(publicResult.body.data.pagination.total, 1);
      assert.ok(publicResult.body.data.projects.every((project) => project.status === 'published'));
      assert.equal(adminResult.body.data.pagination.total, 2);
    });

    await t.test('published detail is available by slug and drafts or missing slugs return 404', async () => {
      const published = await Project.create(baseProject({ slug: `phase-nine-detail-${randomUUID()}`, status: 'published' }));
      const draft = await Project.create(baseProject({ slug: `phase-nine-draft-${randomUUID()}`, status: 'draft' }));
      const found = await request(origin, `/api/projects/${published.slug}`);
      const hidden = await request(origin, `/api/projects/${draft.slug}`);
      const missing = await request(origin, `/api/projects/phase-nine-missing-${randomUUID()}`);
      assert.equal(found.response.status, 200);
      assert.equal(found.body.data.project.slug, published.slug);
      assert.equal(hidden.response.status, 404);
      assert.equal(missing.response.status, 404);
    });

    await t.test('public search matches project text fields', async () => {
      const term = `auroral${randomUUID().replaceAll('-', '').slice(0, 8)}`;
      const project = await Project.create(baseProject({
        title: `Project ${term}`,
        slug: `phase-nine-search-${randomUUID()}`,
        status: 'published',
      }));
      const result = await request(origin, `/api/projects?search=${term}`);
      assert.equal(result.response.status, 200);
      assert.ok(result.body.data.projects.some((item) => item.id === String(project._id)));
    });

    await t.test('multiple tags use OR matching and category filtering is applied', async () => {
      const category = `phase-nine-tags-${randomUUID()}`;
      const reactProject = await Project.create(baseProject({
        category,
        slug: `phase-nine-tag-react-${randomUUID()}`,
        tags: ['react'],
        status: 'published',
      }));
      const nodeProject = await Project.create(baseProject({
        category,
        slug: `phase-nine-tag-node-${randomUUID()}`,
        tags: ['node'],
        status: 'published',
      }));
      await Project.create(baseProject({
        category,
        slug: `phase-nine-tag-other-${randomUUID()}`,
        tags: ['python'],
        status: 'published',
      }));

      const result = await request(origin, `/api/projects?category=${category}&tags=react,node`);
      const ids = result.body.data.projects.map((item) => item.id);
      assert.equal(result.body.data.pagination.total, 2);
      assert.ok(ids.includes(String(reactProject._id)));
      assert.ok(ids.includes(String(nodeProject._id)));
    });

    await t.test('pagination returns the requested page and metadata', async () => {
      const category = `phase-nine-pagination-${randomUUID()}`;
      await Promise.all([
        Project.create(baseProject({ category, slug: `phase-nine-page-a-${randomUUID()}`, status: 'published' })),
        Project.create(baseProject({ category, slug: `phase-nine-page-b-${randomUUID()}`, status: 'published' })),
        Project.create(baseProject({ category, slug: `phase-nine-page-c-${randomUUID()}`, status: 'published' })),
      ]);
      const result = await request(origin, `/api/projects?category=${category}&page=2&limit=2`);
      assert.equal(result.response.status, 200);
      assert.equal(result.body.data.pagination.page, 2);
      assert.equal(result.body.data.pagination.total, 3);
      assert.equal(result.body.data.projects.length, 1);
    });

    await t.test('admin update validates IDs and updates only supported fields', async () => {
      const project = await Project.create(baseProject({ slug: `phase-nine-update-${randomUUID()}` }));
      const updated = await request(origin, `/api/admin/projects/${project._id}`, {
        method: 'PATCH',
        body: { shortDescription: 'Updated project description.', status: 'published' },
      });
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.project.shortDescription, 'Updated project description.');
      assert.equal(updated.body.data.project.status, 'published');

      const malformed = await request(origin, '/api/admin/projects/not-an-object-id', {
        method: 'PATCH', body: { title: 'Rejected' },
      });
      assert.equal(malformed.response.status, 400);
      assert.equal(malformed.body.error.code, 'INVALID_PROJECT_ID');

      const missingId = new mongoose.Types.ObjectId();
      const missing = await request(origin, `/api/admin/projects/${missingId}`, {
        method: 'PATCH', body: { title: 'Missing' },
      });
      assert.equal(missing.response.status, 404);
    });

    await t.test('staged assets commit with project mutations and failed/foreign mutations leave them staged', async () => {
      const originalVerifyProof = cloudinaryService.verifyUploadProof;
      const originalInspect = cloudinaryService.inspectManagedImage;
      const originalDelete = cloudinaryService.deleteManagedAsset;
      const identities = new Map();
      const proofs = new Map();
      let deletionObservedAfterDatabaseUpdate = false;
      const makePublicId = () => `portfolio/projects/${randomUUID()}`;
      const makeIdentity = (publicId, uploadToken) => {
        const secureUrl = `https://res.cloudinary.com/example-cloud/image/upload/${publicId}.jpg`;
        const identity = {
          publicId,
          folder: 'portfolio/projects',
          resourceType: 'image',
          cloudName: 'example-cloud',
          assetId: randomUUID().replaceAll('-', ''),
          version: 17,
          secureUrl,
          format: 'jpg',
          bytes: 2048,
        };
        identities.set(publicId, identity);
        proofs.set(publicId, uploadToken);
        return identity;
      };
      const stage = async (publicId, uploadToken) => {
        const identity = makeIdentity(publicId, uploadToken);
        await ProjectAsset.create({
          publicId,
          folder: identity.folder,
          resourceType: identity.resourceType,
          cloudName: identity.cloudName,
          ownerAdminId: TEST_ADMIN_ID,
          uploadProofHash: hashUploadOwnershipProof(uploadToken),
          state: 'staged',
        });
        return identity;
      };
      cloudinaryService.verifyUploadProof = (uploadToken, publicId) => {
        if (proofs.get(publicId) !== uploadToken) {
          const error = new Error('Invalid synthetic upload proof.');
          error.status = 403;
          error.code = 'CLOUDINARY_UPLOAD_PROOF_INVALID';
          throw error;
        }
      };
      cloudinaryService.inspectManagedImage = async ({ url, publicId }) => {
        const identity = identities.get(publicId);
        assert.ok(identity);
        assert.equal(url, identity.secureUrl);
        return identity;
      };
      cloudinaryService.deleteManagedAsset = async (deletedPublicId, expected) => {
        const identity = identities.get(deletedPublicId);
        assert.ok(identity);
        assert.equal(expected.expectedAssetId, identity.assetId);
        assert.equal(expected.expectedVersion, identity.version);
        assert.equal(expected.expectedCloudName, identity.cloudName);
        deletionObservedAfterDatabaseUpdate = !(await Project.exists({ 'thumbnail.publicId': deletedPublicId }));
        return { deleted: true, assetId: identity.assetId, version: identity.version };
      };
      try {
        const initialId = makePublicId();
        const initialToken = 'synthetic-create-proof';
        const initialIdentity = await stage(initialId, initialToken);
        const created = await request(origin, '/api/admin/projects', {
          method: 'POST',
          body: baseProject({
            slug: `phase-nine-cloudinary-${randomUUID()}`,
            thumbnail: { url: initialIdentity.secureUrl, altText: 'Cloudinary preview', publicId: initialId, uploadToken: initialToken },
          }),
        });
        assert.equal(created.response.status, 201);
        assert.equal(Object.hasOwn(created.body.data.project.thumbnail, 'uploadToken'), false);
        const stored = await Project.findById(created.body.data.project.id).lean();
        assert.equal(Object.hasOwn(stored.thumbnail, 'uploadToken'), false);
        const committedInitial = await ProjectAsset.findOne({ publicId: initialId }).select('+uploadProofHash').lean();
        assert.equal(committedInitial.state, 'committed');
        assert.equal(committedInitial.assetId, initialIdentity.assetId);
        assert.equal(committedInitial.uploadProofHash, undefined);

        const replacementId = makePublicId();
        const replacementToken = 'synthetic-replacement-proof';
        const replacementIdentity = await stage(replacementId, replacementToken);

        const updated = await request(origin, `/api/admin/projects/${created.body.data.project.id}`, {
          method: 'PATCH',
          body: {
            thumbnail: {
              url: replacementIdentity.secureUrl,
              altText: 'Replacement preview',
              publicId: replacementId,
              uploadToken: replacementToken,
            },
          },
        });
        assert.equal(updated.response.status, 200);
        assert.equal(updated.body.data.project.thumbnail.publicId, replacementId);
        assert.deepEqual(updated.body.data.assetCleanup, {
          deleted: 1, pending: 0, preserved: 0, alreadyMissing: 0,
        });
        assert.equal(deletionObservedAfterDatabaseUpdate, true);
        assert.equal((await ProjectAsset.findOne({ publicId: initialId }).lean()).state, 'deleted');
        assert.equal((await ProjectAsset.findOne({ publicId: replacementId }).lean()).state, 'committed');

        const duplicateSlug = `phase-nine-asset-rollback-${randomUUID()}`;
        await Project.create(baseProject({ slug: duplicateSlug }));
        const failedId = makePublicId();
        const failedToken = 'synthetic-failed-write-proof';
        const failedIdentity = await stage(failedId, failedToken);
        const failedMutation = await request(origin, '/api/admin/projects', {
          method: 'POST',
          body: baseProject({
            slug: duplicateSlug,
            thumbnail: { url: failedIdentity.secureUrl, altText: '', publicId: failedId, uploadToken: failedToken },
          }),
        });
        assert.equal(failedMutation.response.status, 409);
        assert.equal((await ProjectAsset.findOne({ publicId: failedId }).lean()).state, 'staged');

        const foreignId = makePublicId();
        const foreignToken = 'synthetic-foreign-admin-proof';
        const foreignIdentity = await stage(foreignId, foreignToken);
        const foreignMutation = await request(origin, '/api/admin/projects', {
          method: 'POST',
          subject: '507f1f77bcf86cd799439013',
          body: baseProject({
            slug: `phase-nine-foreign-asset-${randomUUID()}`,
            thumbnail: { url: foreignIdentity.secureUrl, altText: '', publicId: foreignId, uploadToken: foreignToken },
          }),
        });
        assert.equal(foreignMutation.response.status, 403);
        assert.equal((await ProjectAsset.findOne({ publicId: foreignId }).lean()).state, 'staged');
      } finally {
        cloudinaryService.verifyUploadProof = originalVerifyProof;
        cloudinaryService.inspectManagedImage = originalInspect;
        cloudinaryService.deleteManagedAsset = originalDelete;
      }
    });

    await t.test('project update reports Cloudinary cleanup failures as pending', async () => {
      const originalDelete = cloudinaryService.deleteManagedAsset;
      const publicId = 'portfolio/projects/62345678-1234-4234-8234-123456789012';
      const project = await Project.create(baseProject({
        slug: `phase-nine-cloud-pending-${randomUUID()}`,
        thumbnail: {
          url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/62345678-1234-4234-8234-123456789012.jpg',
          altText: '',
          publicId,
        },
      }));
      cloudinaryService.deleteManagedAsset = async () => ({ deleted: false, pending: true });
      try {
        const response = await request(origin, `/api/admin/projects/${project._id}`, {
          method: 'PATCH',
          body: { thumbnail: { url: '/images/local-pending.png', altText: '' } },
        });
        assert.equal(response.response.status, 200);
        assert.deepEqual(response.body.data.assetCleanup, {
          deleted: 0, pending: 1, preserved: 0, alreadyMissing: 0,
        });
      } finally {
        cloudinaryService.deleteManagedAsset = originalDelete;
      }
    });

    await t.test('Cloudinary cleanup skips assets still referenced by another project', async () => {
      const originalDelete = cloudinaryService.deleteManagedAsset;
      const publicId = 'portfolio/projects/22345678-1234-4234-8234-123456789012';
      const projectA = await Project.create(baseProject({
        slug: `phase-nine-cloud-a-${randomUUID()}`,
        thumbnail: { url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/22345678-1234-4234-8234-123456789012.jpg', altText: '', publicId },
      }));
      const projectB = await Project.create(baseProject({
        slug: `phase-nine-cloud-b-${randomUUID()}`,
        thumbnail: { url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/22345678-1234-4234-8234-123456789012.jpg', altText: '', publicId },
      }));
      const deletedIds = [];
      cloudinaryService.deleteManagedAsset = async (id) => {
        deletedIds.push(id);
        return { deleted: true, alreadyMissing: false };
      };
      try {
        const updated = await request(origin, `/api/admin/projects/${projectA._id}`, {
          method: 'PATCH',
          body: { thumbnail: { url: '/images/local-a.png', altText: '' } },
        });
        assert.equal(updated.response.status, 200);
        assert.equal(deletedIds.length, 0);
        assert.ok(await Project.exists({ _id: projectB._id, 'thumbnail.publicId': publicId }));
      } finally {
        cloudinaryService.deleteManagedAsset = originalDelete;
      }
    });

    await t.test('permanent project deletion calls Cloudinary cleanup only after database deletion', async () => {
      const originalDelete = cloudinaryService.deleteManagedAsset;
      const publicId = 'portfolio/projects/52345678-1234-4234-8234-123456789012';
      const project = await Project.create(baseProject({
        slug: `phase-nine-cloud-delete-${randomUUID()}`,
        thumbnail: {
          url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/52345678-1234-4234-8234-123456789012.jpg',
          altText: '',
          publicId,
        },
      }));
      let removedAfterDatabaseDelete = false;
      cloudinaryService.deleteManagedAsset = async (id) => {
        removedAfterDatabaseDelete = id === publicId && !(await Project.exists({ _id: project._id }));
        return { deleted: true, alreadyMissing: false };
      };
      try {
        const response = await request(origin, `/api/admin/projects/${project._id}`, { method: 'DELETE' });
        assert.equal(response.response.status, 200);
        assert.equal(response.body.data.id, String(project._id));
        assert.deepEqual(response.body.data.assetCleanup, {
          deleted: 1, pending: 0, preserved: 0, alreadyMissing: 0,
        });
        assert.equal(removedAfterDatabaseDelete, true);
      } finally {
        cloudinaryService.deleteManagedAsset = originalDelete;
      }
    });

    await t.test('admin delete removes only the requested project and handles invalid or missing IDs', async () => {
      const category = `phase-nine-delete-${randomUUID()}`;
      const target = await Project.create(baseProject({ category, slug: `phase-nine-delete-target-${randomUUID()}` }));
      const survivor = await Project.create(baseProject({ category, slug: `phase-nine-delete-survivor-${randomUUID()}` }));

      const malformed = await request(origin, '/api/admin/projects/not-an-object-id', { method: 'DELETE' });
      assert.equal(malformed.response.status, 400);
      const missing = await request(origin, `/api/admin/projects/${new mongoose.Types.ObjectId()}`, { method: 'DELETE' });
      assert.equal(missing.response.status, 404);

      const deleted = await request(origin, `/api/admin/projects/${target._id}`, { method: 'DELETE' });
      assert.equal(deleted.response.status, 200);
      assert.equal(deleted.body.data.id, String(target._id));
      assert.equal(await Project.exists({ _id: target._id }), null);
      assert.ok(await Project.exists({ _id: survivor._id }));
    });
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    try {
      if (databaseReady) {
        if (
          mongoose.connection.readyState !== 1
          || mongoose.connection.name !== testDatabaseName
          || mongoose.connection.db?.databaseName !== testDatabaseName
        ) {
          throw new Error('Refusing to clean up an unverified dedicated test database.');
        }
        await cleanDedicatedTestDatabase(testDatabaseName, testUri);
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
