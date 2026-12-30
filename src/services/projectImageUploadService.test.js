import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from './apiClient.js';
import {
  createProjectImageUploadService,
  cleanupStagedProjectImages,
  getSafeProjectImageUploadError,
  PROJECT_IMAGE_MAX_BYTES,
  validateProjectImageFile,
} from './projectImageUploadService.js';

const signature = {
  cloudName: 'example-cloud',
  apiKey: 'synthetic-key',
  timestamp: 1_700_000_000,
  signature: 'synthetic-signature',
  folder: 'portfolio/projects',
  publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
  allowedFormats: ['jpg', 'png', 'webp', 'avif'],
  resourceType: 'image',
  uploadToken: 'synthetic-proof-token',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createFakeXhr({ status = 200, responseText = '' } = {}) {
  const xhr = {
    upload: {},
    status,
    responseText,
    withCredentials: null,
    open(method, url) { this.method = method; this.url = url; },
    send(body) {
      this.body = body;
      this.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
      queueMicrotask(() => this.onload());
    },
  };
  return xhr;
}

test('image file validation enforces supported MIME types and the 10 MiB boundary', () => {
  assert.equal(validateProjectImageFile({ type: 'image/jpeg', size: 1 }), '');
  assert.equal(validateProjectImageFile({ type: 'image/avif', size: PROJECT_IMAGE_MAX_BYTES }), '');
  assert.match(validateProjectImageFile({ type: 'image/svg+xml', size: 100 }), /JPEG, PNG, WebP, or AVIF/);
  assert.match(validateProjectImageFile({ type: 'image/png', size: PROJECT_IMAGE_MAX_BYTES + 1 }), /10 MiB/);
  assert.match(validateProjectImageFile({ type: 'image/png', size: 0 }), /larger than 0 bytes/);
});

test('signed direct upload uses only backend-fixed values, reports progress, and sends no backend cookies to Cloudinary', async () => {
  const requests = [];
  let xhr;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true, data: signature });
    },
  });
  const formData = { values: [], append(name, value) { this.values.push([name, value]); } };
  const service = createProjectImageUploadService({
    client,
    xhrFactory: () => {
      xhr = createFakeXhr({
        responseText: JSON.stringify({
          secure_url: `https://res.cloudinary.com/example-cloud/image/upload/${signature.publicId}.jpg`,
          public_id: signature.publicId,
        }),
      });
      return xhr;
    },
    formDataFactory: () => formData,
  });
  const progress = [];
  const image = await service.uploadToCloudinary({ name: 'project.png', type: 'image/png', size: 100 }, (value) => progress.push(value));

  assert.equal(requests[0].url, 'https://api.example.test/api/admin/projects/upload-signature');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.credentials, 'include');
  assert.deepEqual(JSON.parse(requests[0].options.body), { purpose: 'project-image' });
  assert.equal(xhr.method, 'POST');
  assert.equal(xhr.url, 'https://api.cloudinary.com/v1_1/example-cloud/image/upload');
  assert.equal(xhr.withCredentials, false);
  assert.equal(formData.values.some(([name]) => name === 'api_secret'), false);
  assert.equal(formData.values.some(([name, value]) => name === 'public_id' && value === '12345678-1234-4234-8234-123456789012'), true);
  assert.equal(formData.values.some(([name, value]) => name === 'folder' && value === 'portfolio/projects'), true);
  assert.deepEqual(progress, [50]);
  assert.deepEqual(image, {
    url: `https://res.cloudinary.com/example-cloud/image/upload/${signature.publicId}.jpg`,
    publicId: signature.publicId,
    uploadToken: signature.uploadToken,
    altText: '',
  });
});

test('provider response details and signature failures are replaced with safe user messages', async () => {
  const service = createProjectImageUploadService({
    client: { request: async () => { throw new Error('synthetic private detail'); } },
    xhrFactory: () => createFakeXhr(),
    formDataFactory: () => ({ append() {} }),
  });
  await assert.rejects(
    service.uploadToCloudinary({ type: 'image/png', size: 10 }),
    (error) => {
      assert.equal(error.message.includes('synthetic private detail'), false);
      assert.match(getSafeProjectImageUploadError(error), /temporarily unavailable|could not be uploaded/i);
      return true;
    }
  );
});

test('staged asset cleanup uses the authenticated backend endpoint with a matching proof payload', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true });
    },
  });
  await createProjectImageUploadService({ client }).cleanupStagedImage({
    publicId: signature.publicId,
    uploadToken: signature.uploadToken,
  });
  assert.equal(request.url, 'https://api.example.test/api/admin/projects/upload-cleanup');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'include');
  assert.deepEqual(JSON.parse(request.options.body), {
    publicId: signature.publicId,
    uploadToken: signature.uploadToken,
  });
});

test('staged image cleanup deduplicates staged references and ignores saved assets without upload proofs', async () => {
  const cleaned = [];
  const successful = await cleanupStagedProjectImages([
    { publicId: 'staged-one', uploadToken: 'proof-one' },
    { publicId: 'saved-cloud-image', uploadToken: '' },
    { publicId: 'staged-one', uploadToken: 'proof-one' },
    { publicId: 'staged-two', uploadToken: 'proof-two' },
  ], {
    async cleanupStagedImage(image) { cleaned.push(image.publicId); },
  });
  assert.equal(successful, true);
  assert.deepEqual(cleaned.sort(), ['staged-one', 'staged-two']);

  const failed = await cleanupStagedProjectImages([
    { publicId: 'staged-three', uploadToken: 'proof-three' },
  ], {
    async cleanupStagedImage() { throw new Error('provider detail remains hidden'); },
  });
  assert.equal(failed, false);
});
