import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from './apiClient.js';
import {
  BLOG_COVER_MAX_BYTES,
  cleanupStagedBlogCovers,
  createBlogImageUploadService,
  getSafeBlogCoverUploadError,
  validateBlogCoverFile,
} from './blogImageUploadService.js';

const validSignature = {
  cloudName: 'example-cloud',
  apiKey: 'synthetic-key',
  timestamp: 1_700_000_000,
  signature: 'synthetic-signature',
  folder: 'portfolio/blog-covers',
  publicId: 'portfolio/blog-covers/12345678-1234-4234-8234-123456789012',
  allowedFormats: ['jpg', 'png', 'webp', 'avif'],
  resourceType: 'image',
  uploadToken: 'synthetic-blog-upload-proof',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createFakeXhr({ status = 200, responseText = '', mode = 'load' } = {}) {
  return {
    upload: {},
    status,
    responseText,
    withCredentials: null,
    aborted: false,
    open(method, url) {
      this.method = method;
      this.url = url;
    },
    abort() {
      this.aborted = true;
      this.onabort?.();
    },
    send(body) {
      this.body = body;
      this.upload.onprogress?.({ lengthComputable: true, loaded: 60, total: 100 });
      queueMicrotask(() => {
        if (this.aborted) return;
        if (mode === 'error') this.onerror?.();
        else this.onload?.();
      });
    },
  };
}

test('blog cover file validator enforces supported MIME types and 10 MiB limit', () => {
  assert.equal(validateBlogCoverFile({ type: 'image/webp', size: 1024 }), '');
  assert.equal(validateBlogCoverFile({ type: 'image/avif', size: BLOG_COVER_MAX_BYTES }), '');
  assert.match(validateBlogCoverFile({ type: 'image/svg+xml', size: 512 }), /JPEG, PNG, WebP, or AVIF/);
  assert.match(validateBlogCoverFile({ type: 'image/png', size: BLOG_COVER_MAX_BYTES + 1 }), /10 MiB/);
  assert.match(validateBlogCoverFile({ type: 'image/jpeg', size: 0 }), /larger than 0 bytes/);
});

test('blog cover upload requests /api/admin/blog/upload-signature and uploads directly to Cloudinary without credentials', async () => {
  const requests = [];
  let xhr;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true, data: validSignature });
    },
  });
  const formData = { entries: [], append(name, value) { this.entries.push([name, value]); } };
  const service = createBlogImageUploadService({
    client,
    xhrFactory: () => {
      xhr = createFakeXhr({
        responseText: JSON.stringify({
          secure_url: `https://res.cloudinary.com/example-cloud/image/upload/${validSignature.publicId}.webp`,
          public_id: validSignature.publicId,
        }),
      });
      return xhr;
    },
    formDataFactory: () => formData,
  });

  const progress = [];
  const uploaded = await service.uploadCoverToCloudinary(
    { name: 'cover.webp', type: 'image/webp', size: 2048 },
    (pct) => progress.push(pct)
  );

  assert.equal(requests[0].url, 'https://api.example.test/api/admin/blog/upload-signature');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.credentials, 'include');
  assert.deepEqual(JSON.parse(requests[0].options.body), { purpose: 'blog-cover' });
  assert.equal(xhr.url, 'https://api.cloudinary.com/v1_1/example-cloud/image/upload');
  assert.equal(xhr.withCredentials, false);
  assert.equal(formData.entries.some(([k, v]) => k === 'folder' && v === 'portfolio/blog-covers'), true);
  assert.equal(formData.entries.some(([k, v]) => k === 'public_id' && v === '12345678-1234-4234-8234-123456789012'), true);
  assert.equal(formData.entries.some(([k]) => k === 'api_secret'), false);
  assert.deepEqual(progress, [60]);
  assert.deepEqual(uploaded, {
    url: `https://res.cloudinary.com/example-cloud/image/upload/${validSignature.publicId}.webp`,
    publicId: validSignature.publicId,
    uploadToken: validSignature.uploadToken,
    altText: '',
  });
});

test('blog cover upload rejects project folder signatures and supports cancellation and safe error messages', async () => {
  const wrongFolderClient = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: true,
      data: {
        ...validSignature,
        folder: 'portfolio/projects',
        publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
      },
    }),
  });

  await assert.rejects(
    createBlogImageUploadService({ client: wrongFolderClient }).uploadCoverToCloudinary({ type: 'image/png', size: 100 }),
    (error) => error.code === 'INVALID_BLOG_UPLOAD_SIGNATURE'
  );

  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({ success: true, data: validSignature }),
  });
  let handle;
  const service = createBlogImageUploadService({
    client,
    xhrFactory: () => createFakeXhr({
      responseText: JSON.stringify({
        secure_url: `https://res.cloudinary.com/example-cloud/image/upload/${validSignature.publicId}.jpg`,
        public_id: validSignature.publicId,
      }),
    }),
    formDataFactory: () => ({ append() {} }),
  });
  const uploadPromise = service.uploadCoverToCloudinary(
    { type: 'image/png', size: 100 },
    () => {},
    (xhrHandle) => { handle = xhrHandle; }
  );
  handle.abort();
  await assert.rejects(uploadPromise, (error) => error.code === 'BLOG_UPLOAD_ABORTED');

  assert.match(
    getSafeBlogCoverUploadError({ code: 'BLOG_CLOUDINARY_UNAVAILABLE' }),
    /temporarily unavailable/i
  );
});

test('staged cover cleanup hits /api/admin/blog/upload-cleanup and skips already committed covers', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true });
    },
  });

  const service = createBlogImageUploadService({ client });
  const ok = await cleanupStagedBlogCovers([
    { publicId: validSignature.publicId, uploadToken: validSignature.uploadToken },
    { publicId: 'portfolio/blog-covers/committed-id', uploadToken: '' },
    { publicId: validSignature.publicId, uploadToken: validSignature.uploadToken },
  ], service);

  assert.equal(ok, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.example.test/api/admin/blog/upload-cleanup');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.credentials, 'include');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    publicId: validSignature.publicId,
    uploadToken: validSignature.uploadToken,
  });

  const failed = await cleanupStagedBlogCovers([
    { publicId: validSignature.publicId, uploadToken: validSignature.uploadToken },
  ], {
    async cleanupStagedCover() {
      throw new Error('secret cloudinary trace');
    },
  });
  assert.equal(failed, false);
});
