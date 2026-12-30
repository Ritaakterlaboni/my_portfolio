import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { test } from 'node:test';
import {
  createCloudinaryService,
  getCloudinaryConfig,
  MAX_PROJECT_IMAGE_BYTES,
  PROJECT_ASSET_FOLDER,
} from '../services/cloudinaryService.js';

const env = {
  CLOUDINARY_CLOUD_NAME: 'example-cloud',
  CLOUDINARY_API_KEY: 'synthetic-key',
  CLOUDINARY_API_SECRET: 'synthetic-private-secret',
};
const adminId = '507f1f77bcf86cd799439011';
const publicId = 'portfolio/projects/12345678-1234-4234-8234-123456789012';
const secureUrl = 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/12345678-1234-4234-8234-123456789012.jpg';

function createFakeClient(resource = {}) {
  const calls = { signed: [], resources: [], deleted: [] };
  return {
    calls,
    client: {
      utils: {
        api_sign_request(params, secret) {
          calls.signed.push({ params, secret });
          return 'synthetic-signature';
        },
      },
      api: {
        async resource(id, options) {
          calls.resources.push({ id, options });
          if (typeof resource === 'function') return resource(id, options);
          return { ...resource };
        },
      },
      uploader: {
        async destroy(id, options) {
          calls.deleted.push({ id, options });
          return { result: 'ok' };
        },
      },
    },
  };
}

function validResource(overrides = {}) {
  return {
    public_id: publicId,
    secure_url: secureUrl,
    resource_type: 'image',
    type: 'upload',
    folder: PROJECT_ASSET_FOLDER,
    format: 'jpg',
    bytes: 1000,
    asset_id: 'a'.repeat(32),
    version: 17,
    ...overrides,
  };
}

test('Cloudinary config requires all values and returns no values in validation errors', () => {
  assert.throws(
    () => getCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'example-cloud' }),
    (error) => {
      assert.equal(error.code, 'CLOUDINARY_UNAVAILABLE');
      assert.equal(error.message.includes('example-cloud'), false);
      return true;
    }
  );
  assert.equal(getCloudinaryConfig(env).cloudName, 'example-cloud');
});

test('signature generation signs only backend-owned upload fields and omits the API secret from output', async () => {
  const fake = createFakeClient();
  const service = createCloudinaryService({
    env,
    clientFactory: () => fake.client,
    accessSecret: () => 'synthetic-access-secret-with-sufficient-length',
    uuid: () => '12345678-1234-4234-8234-123456789012',
    now: () => 1_700_000_000,
  });

  const result = await service.createUploadSignature(adminId);
  assert.deepEqual(Object.keys(fake.calls.signed[0].params).sort(), [
    'allowed_formats', 'folder', 'overwrite', 'public_id', 'timestamp',
  ]);
  assert.deepEqual(fake.calls.signed[0].params, {
    allowed_formats: 'jpg,png,webp,avif',
    folder: 'portfolio/projects',
    overwrite: false,
    public_id: '12345678-1234-4234-8234-123456789012',
    timestamp: 1_700_000_000,
  });
  assert.equal(result.publicId, publicId);
  assert.equal(result.resourceType, 'image');
  assert.equal(Object.hasOwn(result, 'apiSecret'), false);
  assert.equal(JSON.stringify(result).includes(env.CLOUDINARY_API_SECRET), false);
  assert.equal(result.uploadToken.length > 0, true);
});

test('image verification requires an admin-bound proof and validates the actual Cloudinary resource', async () => {
  const fake = createFakeClient(validResource());
  const accessSecret = 'synthetic-access-secret-with-sufficient-length';
  const service = createCloudinaryService({
    env,
    clientFactory: () => fake.client,
    accessSecret: () => accessSecret,
    uuid: () => '12345678-1234-4234-8234-123456789012',
  });
  const signature = await service.createUploadSignature(adminId);

  await service.verifyManagedImage({
    url: secureUrl,
    publicId,
    uploadToken: signature.uploadToken,
    adminId,
    requireUploadProof: true,
  });
  assert.equal(fake.calls.resources.length, 1);
  assert.throws(
    () => service.verifyUploadProof(signature.uploadToken, publicId, 'other-admin'),
    (error) => error.code === 'CLOUDINARY_UPLOAD_PROOF_INVALID'
  );
  assert.throws(
    () => service.verifyUploadProof('malformed-proof', publicId, adminId),
    (error) => error.code === 'CLOUDINARY_UPLOAD_PROOF_INVALID'
  );
  const expiredProof = jwt.sign({
    tokenUse: 'cloudinary-project-upload',
    publicId,
    folder: PROJECT_ASSET_FOLDER,
  }, accessSecret, {
    algorithm: 'HS256',
    audience: 'my-portfolio-cloudinary-upload',
    expiresIn: -1,
    issuer: 'my-portfolio-api',
    subject: String(adminId),
  });
  assert.throws(
    () => service.verifyUploadProof(expiredProof, publicId, adminId),
    (error) => error.code === 'CLOUDINARY_UPLOAD_PROOF_INVALID'
  );
});

test('image verification rejects mismatched URLs, folders, formats, and actual files over 10 MiB', async (t) => {
  for (const [label, resource, url] of [
    ['URL mismatch', validResource(), 'https://res.cloudinary.com/example-cloud/image/upload/other.jpg'],
    ['folder mismatch', validResource({ folder: 'other/folder' }), secureUrl],
    ['format mismatch', validResource({ format: 'svg' }), secureUrl],
    ['oversized resource', validResource({ bytes: MAX_PROJECT_IMAGE_BYTES + 1 }), secureUrl],
  ]) {
    await t.test(label, async () => {
      const fake = createFakeClient(resource);
      const service = createCloudinaryService({
        env,
        clientFactory: () => fake.client,
        accessSecret: () => 'synthetic-access-secret-with-sufficient-length',
      });
      await assert.rejects(
        service.verifyManagedImage({ url, publicId, adminId }),
        (error) => error.code === 'INVALID_PROJECT_IMAGE'
      );
    });
  }
});

test('asset deletion rechecks the exact managed folder and public ID before calling Cloudinary', async () => {
  const fake = createFakeClient(validResource());
  const service = createCloudinaryService({ env, clientFactory: () => fake.client });
  const result = await service.deleteManagedAsset(publicId, {
    expectedAssetId: 'a'.repeat(32),
    expectedCloudName: 'example-cloud',
  });
  assert.deepEqual(result, { deleted: true, alreadyMissing: false, assetId: 'a'.repeat(32), version: 17 });
  assert.deepEqual(fake.calls.deleted, [{
    id: publicId,
    options: { resource_type: 'image', type: 'upload', invalidate: true },
  }]);

  const foreign = createFakeClient(validResource({ folder: 'unrelated' }));
  const foreignService = createCloudinaryService({ env, clientFactory: () => foreign.client });
  assert.deepEqual(await foreignService.deleteManagedAsset(publicId), { deleted: false, skipped: true });
  assert.equal(foreign.calls.deleted.length, 0);

  const replaced = createFakeClient(validResource({ asset_id: 'b'.repeat(32) }));
  const replacedService = createCloudinaryService({ env, clientFactory: () => replaced.client });
  assert.deepEqual(await replacedService.deleteManagedAsset(publicId, { expectedAssetId: 'a'.repeat(32) }), {
    deleted: false, skipped: true,
  });
  assert.equal(replaced.calls.deleted.length, 0);

  const updatedVersion = createFakeClient(validResource({ version: 18 }));
  const updatedVersionService = createCloudinaryService({ env, clientFactory: () => updatedVersion.client });
  assert.deepEqual(await updatedVersionService.deleteManagedAsset(publicId, {
    expectedAssetId: 'a'.repeat(32), expectedVersion: 17,
  }), { deleted: false, skipped: true });
  assert.equal(updatedVersion.calls.deleted.length, 0);
});
