import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import { requiresSessionInitialization } from '../context/authRouting.js';
import {
  buildAdminBlogQuery,
  buildPublicBlogQuery,
  createBlogService,
  getBlogAssetCleanupFeedback,
  getSafeBlogError,
} from './blogService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('buildPublicBlogQuery normalizes pagination, search, category, and OR tags safely', () => {
  assert.equal(buildPublicBlogQuery(), 'page=1&limit=6');
  assert.equal(
    buildPublicBlogQuery({
      page: 2,
      limit: 12,
      search: '  react hooks  ',
      category: '  Engineering ',
      tags: ['React', ' Node.js ', 'react'],
    }),
    'page=2&limit=12&search=react+hooks&category=engineering&tags=react%2Cnode.js'
  );
  assert.equal(
    buildPublicBlogQuery({ page: -5, limit: 999, tags: ' , , ' }),
    'page=1&limit=6'
  );
});

test('public blog listing requests GET /api/blog with filters and skips auth refresh on 401', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({
        success: true,
        data: { posts: [], pagination: { page: 1, limit: 6, total: 0, totalPages: 0 } },
      });
    },
  });

  await createBlogService(client).getPublicBlogPosts({
    page: 1,
    limit: 6,
    search: 'security',
    category: 'Backend',
    tags: 'node,express',
  });

  assert.equal(requests.length, 1);
  const parsedUrl = new URL(requests[0].url);
  assert.equal(parsedUrl.pathname, '/api/blog');
  assert.equal(parsedUrl.searchParams.get('search'), 'security');
  assert.equal(parsedUrl.searchParams.get('category'), 'backend');
  assert.equal(parsedUrl.searchParams.get('tags'), 'node,express');
  assert.equal(requests[0].options.credentials, 'include');
  assert.equal(requests.some((req) => req.url.endsWith('/api/auth/refresh')), false);
});

test('concurrent identical blog list and detail requests are deduplicated', async () => {
  let listCalls = 0;
  let detailCalls = 0;
  let finishList;
  let finishDetail;

  const service = createBlogService({
    request(path) {
      if (path.startsWith('/api/blog?')) {
        listCalls += 1;
        return new Promise((resolve) => { finishList = resolve; });
      }
      detailCalls += 1;
      return new Promise((resolve) => { finishDetail = resolve; });
    },
  });

  const listA = service.getPublicBlogPosts({ page: 1, limit: 6, category: 'react' });
  const listB = service.getPublicBlogPosts({ page: 1, limit: 6, category: 'react' });
  assert.equal(listCalls, 1);
  finishList({ success: true, data: { posts: [], pagination: { page: 1, limit: 6, total: 0, totalPages: 0 } } });
  assert.equal(await listA, await listB);

  const detailA = service.getPublishedBlogPostBySlug('clean-react-patterns');
  const detailB = service.getPublishedBlogPostBySlug('clean-react-patterns');
  assert.equal(detailCalls, 1);
  finishDetail({ success: true, data: { post: { slug: 'clean-react-patterns' } } });
  assert.equal(await detailA, await detailB);
});

test('article detail and view counter use encoded slugs without triggering auth refresh', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith('/view')) {
        return jsonResponse({ success: true, data: { viewCount: 15 } });
      }
      return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
    },
  });

  const service = createBlogService(client);
  await assert.rejects(service.getPublishedBlogPostBySlug('my post'), (err) => err.status === 401);
  const viewResponse = await service.recordBlogPostView('clean-react-patterns');

  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, 'https://api.example.test/api/blog/my%20post');
  assert.equal(requests[1].url, 'https://api.example.test/api/blog/clean-react-patterns/view');
  assert.equal(requests[1].options.method, 'POST');
  assert.equal(viewResponse.data.viewCount, 15);
  assert.equal(requests.some((req) => req.url.endsWith('/api/auth/refresh')), false);
});

test('blog routes do not trigger admin session restoration and errors stay sanitized', () => {
  assert.equal(requiresSessionInitialization('/blog'), false);
  assert.equal(requiresSessionInitialization('/blog/react-architecture'), false);

  const notFound = new AuthApiError('BLOG_POST_NOT_FOUND', 'stack trace leaked', { status: 404 });
  assert.equal(getSafeBlogError(notFound), 'This article could not be found.');
  assert.equal(getSafeBlogError(notFound).includes('stack trace'), false);

  const transient = new AuthApiError('NETWORK_ERROR', 'ECONNREFUSED', { transient: true });
  assert.match(getSafeBlogError(transient), /temporarily unavailable/i);
});

test('admin blog service queries list, loads full detail by ID, creates, updates status, and deletes with credentials', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url.includes('/api/admin/blog?') || url.endsWith('/api/admin/blog')) {
        if (options.method === 'POST') {
          return jsonResponse({ success: true, data: { post: { id: 'b1', status: 'draft' } } }, 201);
        }
        return jsonResponse({ success: true, data: { posts: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 } } });
      }
      if (options.method === 'PATCH') {
        return jsonResponse({ success: true, data: { post: { id: 'b1', status: 'published' }, assetCleanup: { deleted: 1 } } });
      }
      if (options.method === 'DELETE') {
        return jsonResponse({ success: true, data: { id: 'b1', assetCleanup: { deleted: 1 } } });
      }
      return jsonResponse({ success: true, data: { post: { id: 'b1', content: '# Full markdown' } } });
    },
  });

  const service = createBlogService(client);
  await service.getAdminBlogPosts({ page: 2, limit: 12, search: 'react', category: 'Frontend', status: 'draft' });
  await service.getAdminBlogPostById('b 1');
  await service.createAdminBlogPost({ title: 'New Post', status: 'draft' });
  await service.updateAdminBlogPost('b1', { status: 'published' });
  await service.deleteAdminBlogPost('b1');

  assert.equal(
    requests[0].url,
    'https://api.example.test/api/admin/blog?page=2&limit=12&search=react&category=frontend&status=draft'
  );
  assert.equal(buildAdminBlogQuery({ page: 1, limit: 12, search: ' ', category: '', status: '' }), 'page=1&limit=12');
  assert.equal(requests[1].url, 'https://api.example.test/api/admin/blog/b%201');
  assert.equal(requests[2].url, 'https://api.example.test/api/admin/blog');
  assert.equal(requests[2].options.method, 'POST');
  assert.equal(requests[3].url, 'https://api.example.test/api/admin/blog/b1');
  assert.equal(requests[3].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[3].options.body), { status: 'published' });
  assert.equal(requests[4].url, 'https://api.example.test/api/admin/blog/b1');
  assert.equal(requests[4].options.method, 'DELETE');
  assert.ok(requests.every((item) => item.options.credentials === 'include'));
});

test('admin blog errors avoid exposing internal server details and cleanup feedback formats summaries', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'BLOG_SLUG_EXISTS', message: 'Mongo E11000 duplicate index details' },
    }, 409),
  });

  await assert.rejects(createBlogService(client).createAdminBlogPost({}), (error) => {
    assert.equal(error.code, 'BLOG_SLUG_EXISTS');
    assert.match(getSafeBlogError(error), /slug is already in use/i);
    assert.equal(getSafeBlogError(error).includes('E11000'), false);
    return true;
  });

  assert.equal(
    getBlogAssetCleanupFeedback('updated', { deleted: 1, pending: 1, preserved: 0, alreadyMissing: 0 }),
    'Article updated successfully. Cloudinary: 1 cover image deleted; 1 cover image pending cleanup.'
  );
  assert.equal(getBlogAssetCleanupFeedback('deleted', {}), 'Article deleted successfully.');
});

