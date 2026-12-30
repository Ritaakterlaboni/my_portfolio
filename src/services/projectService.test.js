import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import { buildPublicProjectQuery, createProjectService, getSafeProjectError } from './projectService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('project listing sends search, category, multiple tags, and pagination to the public API', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'http://localhost:5000',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true, data: { projects: [], pagination: { page: 2, limit: 6, total: 8, totalPages: 2 } } });
    },
  });

  const response = await createProjectService(client).getPublicProjects({
    search: 'portfolio app',
    category: 'web design',
    tags: ['React', 'Node.js'],
    page: 2,
    limit: 6,
  });

  const url = new URL(request.url);
  assert.equal(url.pathname, '/api/projects');
  assert.equal(url.searchParams.get('search'), 'portfolio app');
  assert.equal(url.searchParams.get('category'), 'web design');
  assert.equal(url.searchParams.get('tags'), 'React,Node.js');
  assert.equal(url.searchParams.get('page'), '2');
  assert.equal(url.searchParams.get('limit'), '6');
  assert.equal(request.options.credentials, 'include');
  assert.equal(response.data.pagination.totalPages, 2);
});

test('identical concurrent project list requests share one API request', async () => {
  let calls = 0;
  let finishRequest;
  const client = {
    request() {
      calls += 1;
      return new Promise((resolve) => { finishRequest = resolve; });
    },
  };
  const service = createProjectService(client);
  const first = service.getPublicProjects({ page: 1, limit: 6 });
  const second = service.getPublicProjects({ page: 1, limit: 6 });

  assert.equal(calls, 1);
  finishRequest({ success: true, data: { projects: [], pagination: { page: 1, limit: 6, total: 0, totalPages: 0 } } });
  assert.equal(await first, await second);
});

test('project details use the encoded public slug endpoint and do not trigger auth refresh', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return url.endsWith('/api/auth/refresh')
        ? jsonResponse({ success: true })
        : jsonResponse({ success: true, data: { project: { slug: 'project-name' } } });
    },
  });

  const response = await createProjectService(client).getPublishedProjectBySlug('project-name');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.example.test/api/projects/project-name');
  assert.equal(requests[0].options.credentials, 'include');
  assert.equal(response.data.project.slug, 'project-name');
});

test('identical concurrent project detail requests share one API request', async () => {
  let calls = 0;
  let finishRequest;
  const service = createProjectService({
    request() {
      calls += 1;
      return new Promise((resolve) => { finishRequest = resolve; });
    },
  });
  const first = service.getPublishedProjectBySlug('project-name');
  const second = service.getPublishedProjectBySlug('project-name');

  assert.equal(calls, 1);
  finishRequest({ success: true, data: { project: { slug: 'project-name' } } });
  assert.equal(await first, await second);
});

test('project errors are presented without raw server details', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'PROJECT_NOT_FOUND', message: 'private database detail' },
    }, 404),
  });

  await assert.rejects(
    createProjectService(client).getPublishedProjectBySlug('missing-project'),
    (error) => {
      assert.equal(error.code, 'PROJECT_NOT_FOUND');
      assert.equal(getSafeProjectError(error), 'This project is no longer available.');
      assert.equal(getSafeProjectError(error).includes('private database detail'), false);
      return true;
    }
  );

  assert.equal(
    buildPublicProjectQuery({ search: '  app ', category: '', tags: ' React, , Node.js ' }),
    'page=1&limit=6&search=app&tags=React%2CNode.js'
  );
  assert.match(
    getSafeProjectError(new AuthApiError('NETWORK_ERROR', 'raw network detail', { transient: true })),
    /temporarily unavailable/i
  );
});
