import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import {
  BLOG_IMAGE_FORMATS,
  MAX_BLOG_IMAGE_BYTES,
  createBlogCloudinaryService,
  getBlogCloudinaryConfig,
} from '../services/blogCloudinaryService.js';

const env = {
  CLOUDINARY_CLOUD_NAME: 'example-cloud',
  CLOUDINARY_API_KEY: 'synthetic-key',
  CLOUDINARY_API_SECRET: 'synthetic-private-secret',
};
const accessSecret = 'synthetic-access-secret-with-sufficient-length';
const adminId = '507f1f77bcf86cd799439011';
const publicId = 'portfolio/blog-covers/12345678-1234-4234-8234-123456789012';
const secureUrl = `https://res.cloudinary.com/example-cloud/image/upload/${publicId}.jpg`;

function fakeClient(resource = {}) {
  const calls = { signed: [], resources: [], deleted: [] };
  return {
    calls,
    client: {
      utils: { api_sign_request(params, secret) { calls.signed.push({ params, secret }); return 'synthetic-signature'; } },
      api: { async resource(id, options) { calls.resources.push({ id, options }); if (typeof resource === 'function') return resource(id, options); return { ...resource }; } },
      uploader: { async destroy(id, options) { calls.deleted.push({ id, options }); return { result: 'ok' }; } },
    },
  };
}

function validResource(overrides = {}) {
  return {
    public_id: publicId,
    secure_url: secureUrl,
    resource_type: 'image',
    type: 'upload',
    folder: 'portfolio/blog-covers',
    format: 'jpg',
    bytes: 2048,
    asset_id: 'a'.repeat(32),
    version: 5,
    ...overrides,
  };
}

test('blog upload signature controls folder, ID, formats, and never returns the API secret', async () => {
  const fake = fakeClient();
  const service = createBlogCloudinaryService({ env, clientFactory: () => fake.client, accessSecret: () => accessSecret, uuid: () => '12345678-1234-4234-8234-123456789012', now: () => 1_700_000_000 });
  const result = await service.createUploadSignature(adminId);
  assert.deepEqual(fake.calls.signed[0].params, {
    allowed_formats: BLOG_IMAGE_FORMATS.join(','),
    folder: 'portfolio/blog-covers',
    overwrite: false,
    public_id: '12345678-1234-4234-8234-123456789012',
    timestamp: 1_700_000_000,
  });
  assert.equal(result.publicId, publicId);
  assert.equal(result.maxBytes, MAX_BLOG_IMAGE_BYTES);
  assert.equal(Object.hasOwn(result, 'apiSecret'), false);
  assert.equal(JSON.stringify(result).includes(env.CLOUDINARY_API_SECRET), false);
  assert.equal(JSON.stringify(result).includes('portfolio/projects'), false);
});

test('blog upload proof is tied to blog purpose, exact ID, and admin', async () => {
  const service = createBlogCloudinaryService({ env, clientFactory: () => fakeClient().client, accessSecret: () => accessSecret, uuid: () => '12345678-1234-4234-8234-123456789012' });
  const signature = await service.createUploadSignature(adminId);
  assert.equal(service.verifyUploadProof(signature.uploadToken, publicId, adminId), true);
  assert.throws(() => service.verifyUploadProof(signature.uploadToken, publicId, '507f1f77bcf86cd799439012'), (error) => error.code === 'BLOG_UPLOAD_PROOF_INVALID');
  assert.throws(() => service.verifyUploadProof(signature.uploadToken, 'portfolio/projects/12345678-1234-4234-8234-123456789012', adminId), (error) => error.code === 'BLOG_UPLOAD_PROOF_INVALID');
  const otherPurpose = jwt.sign({ tokenUse: 'cloudinary-project-upload', publicId, folder: 'portfolio/blog-covers' }, accessSecret, { algorithm: 'HS256', audience: 'my-portfolio-blog-upload', issuer: 'my-portfolio-api', subject: adminId, expiresIn: '1h' });
  assert.throws(() => service.verifyUploadProof(otherPurpose, publicId, adminId), (error) => error.code === 'BLOG_UPLOAD_PROOF_INVALID');
});

test('actual uploaded identity is checked for exact folder, format, size, and URL', async () => {
  const valid = fakeClient(validResource());
  const service = createBlogCloudinaryService({ env, clientFactory: () => valid.client, accessSecret: () => accessSecret });
  const identity = await service.inspectManagedImage({ url: secureUrl, publicId });
  assert.equal(identity.folder, 'portfolio/blog-covers');
  assert.equal(identity.bytes, 2048);
  for (const resource of [
    validResource({ folder: 'portfolio/projects' }),
    validResource({ format: 'svg' }),
    validResource({ bytes: MAX_BLOG_IMAGE_BYTES + 1 }),
    validResource({ secure_url: 'https://attacker.example/cover.jpg' }),
  ]) {
    const rejecting = createBlogCloudinaryService({ env, clientFactory: () => fakeClient(resource).client, accessSecret: () => accessSecret });
    await assert.rejects(rejecting.inspectManagedImage({ url: resource.secure_url, publicId }), (error) => error.code === 'INVALID_BLOG_IMAGE');
  }
});

test('blog asset deletion checks provider identity and cannot delete project-folder IDs', async () => {
  const fake = fakeClient(validResource());
  const service = createBlogCloudinaryService({ env, clientFactory: () => fake.client, accessSecret: () => accessSecret });
  const result = await service.deleteManagedAsset(publicId, { expectedAssetId: 'a'.repeat(32), expectedVersion: 5, expectedCloudName: 'example-cloud' });
  assert.equal(result.deleted, true);
  assert.equal(fake.calls.deleted.length, 1);
  const rejected = await service.deleteManagedAsset('portfolio/projects/12345678-1234-4234-8234-123456789012');
  assert.equal(rejected.skipped, true);
  assert.equal(fake.calls.deleted.length, 1);
});

test('blog Cloudinary configuration errors remain sanitized', () => {
  assert.throws(() => getBlogCloudinaryConfig({ CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET }), (error) => {
    assert.equal(error.code, 'BLOG_CLOUDINARY_UNAVAILABLE');
    assert.equal(error.message.includes(env.CLOUDINARY_API_SECRET), false);
    return true;
  });
  assert.equal(getBlogCloudinaryConfig(env).cloudName, env.CLOUDINARY_CLOUD_NAME);
});
