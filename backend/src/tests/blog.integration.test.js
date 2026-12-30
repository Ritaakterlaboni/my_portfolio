import { assertIntegrationTestDnsConfigured } from './testDnsSetup.js';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import { assertDedicatedTestDatabaseName, cleanDedicatedTestDatabase } from './testDatabaseCleanup.js';
import { getDedicatedTestMongoUri } from './testDatabaseConfig.js';
import BlogAsset from '../models/BlogAsset.js';
import BlogPost from '../models/BlogPost.js';
import ProjectAsset from '../models/ProjectAsset.js';
import User from '../models/User.js';
import { blogCloudinaryService } from '../services/blogCloudinaryService.js';
import { hashBlogUploadProof } from '../services/blogAssetLifecycle.js';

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
const TEST_ADMIN_ID = '507f1f77bcf86cd799439021';
const FOREIGN_ADMIN_ID = '507f1f77bcf86cd799439022';

function accessCookie(role = 'admin', subject = TEST_ADMIN_ID) {
  const token = jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256', audience: 'my-portfolio-admin', expiresIn: '5m', issuer: 'my-portfolio-api', subject,
  });
  return `portfolio_access=${token}`;
}

function assertCurrentTestDatabase(databaseName) {
  assertDedicatedTestDatabaseName(databaseName);
  assert.equal(mongoose.connection.readyState, 1);
  assert.equal(mongoose.connection.name, databaseName);
  assert.equal(mongoose.connection.db?.databaseName, databaseName);
}

async function request(origin, databaseName, path, {
  method = 'GET', body, role = 'admin', subject = TEST_ADMIN_ID, authenticated = true, csrf = true,
} = {}) {
  assertCurrentTestDatabase(databaseName);
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) headers.Cookie = accessCookie(role, subject);
  if (csrf && ['POST', 'PATCH', 'DELETE'].includes(method)) headers.Origin = 'http://localhost:3000';
  const response = await fetch(`${origin}${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  return { response, body: await response.json() };
}

function postInput(overrides = {}) {
  const suffix = randomUUID().replaceAll('-', '');
  return {
    title: `Blog integration ${suffix}`,
    slug: `blog-integration-${suffix}`,
    excerpt: 'A temporary isolated integration post.',
    content: '# Test post\n\nA small amount of Markdown content.',
    category: `integration-${suffix.slice(0, 8)}`,
    tags: ['integration', 'cms'],
    featured: false,
    status: 'draft',
    ...overrides,
  };
}

test('Blog CMS uses one UUID-scoped test database and preserves project asset isolation', async (t) => {
  const databaseName = `p3_${randomUUID().replaceAll('-', '')}`;
  assertDedicatedTestDatabaseName(databaseName);
  let databaseReady = false;
  let server;
  const userEmail = `blog-${randomUUID()}@example.test`;
  const originals = {
    createUploadSignature: blogCloudinaryService.createUploadSignature,
    verifyUploadProof: blogCloudinaryService.verifyUploadProof,
    inspectManagedImage: blogCloudinaryService.inspectManagedImage,
    deleteManagedAsset: blogCloudinaryService.deleteManagedAsset,
  };
  const proofByPublicId = new Map();
  const deleteCalls = [];

  try {
    try {
      await mongoose.connect(testUri, { dbName: databaseName, serverSelectionTimeoutMS: 10_000 });
    } catch (error) {
      const name = /^[A-Za-z0-9_]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
      const code = /^[A-Z0-9_]{1,40}$/.test(error?.code ?? '') ? `, code ${error.code}` : '';
      throw new Error(`Dedicated blog integration database connection failed (${name}${code}).`);
    }
    assertCurrentTestDatabase(databaseName);
    databaseReady = true;
    await Promise.all([User.init(), BlogPost.init(), BlogAsset.init(), ProjectAsset.init()]);
    await User.create({ _id: TEST_ADMIN_ID, name: 'Integration Author', email: userEmail, passwordHash: 'synthetic-test-hash' });
    const initialProjectAssetCount = await ProjectAsset.countDocuments({});

    blogCloudinaryService.createUploadSignature = async (adminId) => {
      assert.equal(String(adminId), TEST_ADMIN_ID);
      const publicId = `portfolio/blog-covers/${randomUUID()}`;
      const uploadToken = `synthetic-blog-proof-${randomUUID()}`;
      proofByPublicId.set(publicId, uploadToken);
      return {
        cloudName: 'test-cloud', apiKey: 'synthetic-key', timestamp: 1,
        signature: 'synthetic-signature', folder: 'portfolio/blog-covers', publicId,
        allowedFormats: ['jpg', 'png', 'webp', 'avif'], maxBytes: 10 * 1024 * 1024,
        resourceType: 'image', uploadToken,
      };
    };
    blogCloudinaryService.verifyUploadProof = (token, publicId, adminId) => {
      if (proofByPublicId.get(publicId) !== token || String(adminId) !== TEST_ADMIN_ID) {
        throw new ApiError(403, 'BLOG_UPLOAD_PROOF_INVALID', 'Synthetic proof rejected.');
      }
      return true;
    };
    blogCloudinaryService.inspectManagedImage = async ({ url, publicId }) => {
      assert.ok(publicId.startsWith('portfolio/blog-covers/'));
      const secureUrl = `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.jpg`;
      assert.equal(url, secureUrl);
      return { publicId, folder: 'portfolio/blog-covers', resourceType: 'image', cloudName: 'test-cloud', assetId: randomUUID().replaceAll('-', ''), version: 1, secureUrl, format: 'jpg', bytes: 1200 };
    };
    blogCloudinaryService.deleteManagedAsset = async (publicId) => {
      assert.ok(publicId.startsWith('portfolio/blog-covers/'));
      assert.equal(publicId.startsWith('portfolio/projects/'), false);
      assert.equal(await BlogPost.exists({ 'coverImage.publicId': publicId }), null);
      deleteCalls.push(publicId);
      return { deleted: true, assetId: 'b'.repeat(32), version: 1 };
    };

    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;

    await t.test('admin APIs require authentication, admin role, and CSRF for mutations', async () => {
      const noAuth = await request(origin, databaseName, '/api/admin/blog', { authenticated: false });
      const nonAdmin = await request(origin, databaseName, '/api/admin/blog', { role: 'user', subject: FOREIGN_ADMIN_ID });
      const noCsrf = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: postInput(), csrf: false });
      const noUploadCsrf = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' }, csrf: false });
      const noUploadAuth = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' }, authenticated: false });
      const noStatusAuth = await request(origin, databaseName, '/api/admin/blog/upload-cleanup-status', { authenticated: false });
      assert.equal(noAuth.response.status, 401);
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(noCsrf.response.status, 403);
      assert.equal(noUploadCsrf.response.status, 403);
      assert.equal(noUploadAuth.response.status, 401);
      assert.equal(noStatusAuth.response.status, 401);
    });

    await t.test('admin can create posts, author is derived safely, and duplicate slugs are rejected', async () => {
      const input = postInput({ status: 'published' });
      const created = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: input });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.post.author, 'Integration Author');
      assert.equal(created.body.data.post.status, 'published');
      assert.ok(created.body.data.post.publishedAt);
      assert.equal(Object.hasOwn(created.body.data.post, 'email'), false);
      assert.equal(Object.hasOwn(created.body.data.post, 'passwordHash'), false);

      const duplicate = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: input });
      assert.equal(duplicate.response.status, 409);
      assert.equal(duplicate.body.error.code, 'BLOG_SLUG_EXISTS');

      const invalid = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: { ...postInput(), viewCount: 4 } });
      assert.equal(invalid.response.status, 400);
      assert.equal(invalid.body.error.code, 'INVALID_BLOG_POST');
    });

    await t.test('public list filters published posts, supports text/category/OR tags and pagination', async () => {
      const token = `needle${randomUUID().replaceAll('-', '').slice(0, 10)}`;
      const category = `filter-${randomUUID().replaceAll('-', '').slice(0, 8)}`;
      const first = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: postInput({ title: `Featured ${token}`, content: `# ${token}`, category, tags: ['alpha'], status: 'published', featured: true }) });
      const second = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: postInput({ title: `Other ${token}`, content: token, category, tags: ['beta'], status: 'published' }) });
      const draft = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: postInput({ title: `Hidden ${token}`, content: token, category, tags: ['alpha'], status: 'draft' }) });
      assert.equal(first.response.status, 201);
      assert.equal(second.response.status, 201);
      assert.equal(draft.response.status, 201);

      const filtered = await request(origin, databaseName, `/api/blog?search=${token}&category=${category}&tags=alpha,beta&limit=1`);
      assert.equal(filtered.response.status, 200);
      assert.equal(filtered.body.data.pagination.total, 2);
      assert.equal(filtered.body.data.pagination.totalPages, 2);
      assert.equal(filtered.body.data.posts.length, 1);
      assert.equal(filtered.body.data.posts[0].id, first.body.data.post.id);
      assert.equal(Object.hasOwn(filtered.body.data.posts[0], 'content'), false);

      const pageTwo = await request(origin, databaseName, `/api/blog?search=${token}&category=${category}&tags=alpha,beta&limit=1&page=2`);
      assert.equal(pageTwo.body.data.posts[0].id, second.body.data.post.id);
      const adminDrafts = await request(origin, databaseName, `/api/admin/blog?category=${category}&status=draft`);
      assert.equal(adminDrafts.body.data.pagination.total, 1);
    });

    await t.test('public detail excludes drafts; atomic view endpoint increments only published records', async () => {
      const publishedInput = postInput({ status: 'published' });
      const draftInput = postInput({ status: 'draft' });
      const published = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: publishedInput });
      const draft = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: draftInput });
      const detail = await request(origin, databaseName, `/api/blog/${publishedInput.slug}`);
      const hidden = await request(origin, databaseName, `/api/blog/${draftInput.slug}`);
      assert.equal(detail.response.status, 200);
      assert.equal(detail.body.data.post.content, publishedInput.content);
      assert.equal(hidden.response.status, 404);

      const views = await Promise.all(Array.from({ length: 5 }, () => request(origin, databaseName, `/api/blog/${publishedInput.slug}/view`, { method: 'POST' })));
      assert.ok(views.every((item) => item.response.status === 200));
      assert.equal((await BlogPost.findById(published.body.data.post.id).lean()).viewCount, 5);
      const draftView = await request(origin, databaseName, `/api/blog/${draftInput.slug}/view`, { method: 'POST' });
      assert.equal(draftView.response.status, 404);
    });

    await t.test('admin can edit and publish/unpublish only allowed fields, with controlled publication date', async () => {
      const input = postInput();
      const created = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: input });
      const id = created.body.data.post.id;
      const detail = await request(origin, databaseName, `/api/admin/blog/${id}`);
      assert.equal(detail.response.status, 200);
      assert.equal(detail.body.data.post.content, input.content);

      const publish = await request(origin, databaseName, `/api/admin/blog/${id}`, { method: 'PATCH', body: { status: 'published' } });
      assert.equal(publish.response.status, 200);
      assert.equal(publish.body.data.post.status, 'published');
      assert.ok(publish.body.data.post.publishedAt);
      const updated = await request(origin, databaseName, `/api/admin/blog/${id}`, { method: 'PATCH', body: { content: '# Revised\n\nNew content.', title: 'Revised title' } });
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.post.title, 'Revised title');
      assert.equal(updated.body.data.post.readingTimeMinutes, 1);
      const unpublish = await request(origin, databaseName, `/api/admin/blog/${id}`, { method: 'PATCH', body: { status: 'draft' } });
      assert.equal(unpublish.response.status, 200);
      assert.equal(unpublish.body.data.post.publishedAt, null);

      const serverField = await request(origin, databaseName, `/api/admin/blog/${id}`, { method: 'PATCH', body: { readingTimeMinutes: 99 } });
      assert.equal(serverField.response.status, 400);
      const malformed = await request(origin, databaseName, '/api/admin/blog/not-an-id', { method: 'PATCH', body: { title: 'Rejected' } });
      assert.equal(malformed.response.status, 400);
      const missing = await request(origin, databaseName, `/api/admin/blog/${new mongoose.Types.ObjectId()}`, { method: 'DELETE' });
      assert.equal(missing.response.status, 404);
    });

    await t.test('signed blog assets commit and clean independently without touching ProjectAsset', async () => {
      const signature = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' } });
      assert.equal(signature.response.status, 200);
      const assetId = signature.body.data.publicId;
      const token = signature.body.data.uploadToken;
      assert.ok(assetId.startsWith('portfolio/blog-covers/'));
      assert.equal(Object.hasOwn(signature.body.data, 'apiSecret'), false);
      let staged = await BlogAsset.findOne({ publicId: assetId }).select('+uploadProofHash').lean();
      assert.equal(staged.state, 'staged');
      assert.equal(staged.uploadProofHash, hashBlogUploadProof(token));
      assert.equal(JSON.stringify(staged).includes(token), false);

      const input = postInput({ coverImage: { url: `https://res.cloudinary.com/test-cloud/image/upload/${assetId}.jpg`, altText: 'Test cover', publicId: assetId, uploadToken: token } });
      const created = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: input });
      assert.equal(created.response.status, 201);
      assert.equal(Object.hasOwn(created.body.data.post.coverImage, 'uploadToken'), false);
      staged = await BlogAsset.findOne({ publicId: assetId }).select('+uploadProofHash').lean();
      assert.equal(staged.state, 'committed');
      assert.equal(staged.uploadProofHash, undefined);

      const replacementSignature = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' } });
      const replacementId = replacementSignature.body.data.publicId;
      const replacementToken = replacementSignature.body.data.uploadToken;
      const replaced = await request(origin, databaseName, `/api/admin/blog/${created.body.data.post.id}`, {
        method: 'PATCH',
        body: { coverImage: { url: `https://res.cloudinary.com/test-cloud/image/upload/${replacementId}.jpg`, altText: 'Replacement', publicId: replacementId, uploadToken: replacementToken } },
      });
      assert.equal(replaced.response.status, 200);
      assert.equal(replaced.body.data.assetCleanup.deleted, 1);
      assert.deepEqual(deleteCalls, [assetId]);
      assert.equal((await BlogAsset.findOne({ publicId: assetId }).lean()).state, 'deleted');
      assert.equal((await BlogAsset.findOne({ publicId: replacementId }).lean()).state, 'committed');

      const baselineProjectAssets = await ProjectAsset.countDocuments({});
      assert.equal(baselineProjectAssets, initialProjectAssetCount);
      const deleted = await request(origin, databaseName, `/api/admin/blog/${created.body.data.post.id}`, { method: 'DELETE' });
      assert.equal(deleted.response.status, 200);
      assert.equal(deleted.body.data.assetCleanup.deleted, 1);
      assert.equal(deleteCalls.includes(replacementId), true);
      assert.equal(await ProjectAsset.countDocuments({}), initialProjectAssetCount);

      const status = await request(origin, databaseName, '/api/admin/blog/upload-cleanup-status');
      assert.equal(status.response.status, 200);
      assert.deepEqual(Object.keys(status.body.data).sort(), ['oldestPendingCleanupAgeMs', 'pendingCleanupCount', 'successfulCleanupCount']);
      assert.equal(JSON.stringify(status.body).includes(token), false);
    });

    await t.test('foreign admin cannot commit staged cover and failed post mutation leaves it staged', async () => {
      const signature = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' } });
      const publicId = signature.body.data.publicId;
      const uploadToken = signature.body.data.uploadToken;
      const body = postInput({ slug: `foreign-${randomUUID()}`, coverImage: { url: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.jpg`, altText: 'Test', publicId, uploadToken } });
      const foreign = await request(origin, databaseName, '/api/admin/blog', { method: 'POST', subject: FOREIGN_ADMIN_ID, body });
      assert.equal(foreign.response.status, 401);
      assert.equal((await BlogAsset.findOne({ publicId }).lean()).state, 'staged');

      const duplicateSlug = postInput();
      await request(origin, databaseName, '/api/admin/blog', { method: 'POST', body: duplicateSlug });
      const anotherSignature = await request(origin, databaseName, '/api/admin/blog/upload-signature', { method: 'POST', body: { purpose: 'blog-cover' } });
      const failedAssetId = anotherSignature.body.data.publicId;
      const failedToken = anotherSignature.body.data.uploadToken;
      const failed = await request(origin, databaseName, '/api/admin/blog', {
        method: 'POST',
        body: { ...duplicateSlug, coverImage: { url: `https://res.cloudinary.com/test-cloud/image/upload/${failedAssetId}.jpg`, altText: 'Failed write', publicId: failedAssetId, uploadToken: failedToken } },
      });
      assert.equal(failed.response.status, 409);
      assert.equal((await BlogAsset.findOne({ publicId: failedAssetId }).lean()).state, 'staged');
    });
  } finally {
    blogCloudinaryService.createUploadSignature = originals.createUploadSignature;
    blogCloudinaryService.verifyUploadProof = originals.verifyUploadProof;
    blogCloudinaryService.inspectManagedImage = originals.inspectManagedImage;
    blogCloudinaryService.deleteManagedAsset = originals.deleteManagedAsset;
    if (server) await new Promise((resolve) => server.close(resolve));
    try {
      if (databaseReady) {
        assertCurrentTestDatabase(databaseName);
        await cleanDedicatedTestDatabase(databaseName, testUri);
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
