import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from './apiClient.js';
import {
  buildAdminProjectQuery,
  createProjectService,
  getProjectAssetCleanupFeedback,
  getSafeProjectError,
} from './projectService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('admin project list query supports page, search, category, and publication status filters', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true, data: { projects: [], pagination: { page: 2, limit: 12, total: 0, totalPages: 0 } } });
    },
  });
  const service = createProjectService(client);

  await service.getAdminProjects({ page: 2, limit: 12, search: 'portfolio app', category: 'web app', status: 'draft' });

  assert.equal(
    requests[0].url,
    'https://api.example.test/api/admin/projects?page=2&limit=12&search=portfolio+app&category=web+app&status=draft'
  );
  assert.equal(requests[0].options.method, 'GET');
  assert.equal(requests[0].options.credentials, 'include');
  assert.deepEqual(buildAdminProjectQuery({ page: 1, limit: 12, search: ' ', category: '', status: '' }), 'page=1&limit=12');
});

test('create sends the project schema payload to the admin collection endpoint', async () => {
  const payload = { title: 'Project', slug: 'project', status: 'draft', thumbnail: { url: '/images/project.png', altText: '' } };
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true, data: { project: { id: 'p1', ...payload } } }, 201);
    },
  });

  const response = await createProjectService(client).createAdminProject(payload);
  assert.equal(request.url, 'https://api.example.test/api/admin/projects');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'include');
  assert.deepEqual(JSON.parse(request.options.body), payload);
  assert.equal(response.data.project.id, 'p1');
});

test('edit sends a PATCH to the selected project ID with only the supplied update fields', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true, data: { project: { id: 'project id', status: 'published' } } });
    },
  });

  await createProjectService(client).updateAdminProject('project id', { status: 'published' });
  assert.equal(request.url, 'https://api.example.test/api/admin/projects/project%20id');
  assert.equal(request.options.method, 'PATCH');
  assert.equal(request.options.credentials, 'include');
  assert.deepEqual(JSON.parse(request.options.body), { status: 'published' });
});

test('delete uses the selected project ID and authenticated DELETE request', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true, data: { id: 'p1' } });
    },
  });

  await createProjectService(client).deleteAdminProject('p1');
  assert.equal(request.url, 'https://api.example.test/api/admin/projects/p1');
  assert.equal(request.options.method, 'DELETE');
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.body, undefined);
});

test('project mutation errors are safe and duplicate slugs have a clear message', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'PROJECT_SLUG_EXISTS', message: 'database detail must remain hidden' },
    }, 409),
  });

  await assert.rejects(createProjectService(client).createAdminProject({}), (error) => {
    assert.equal(error.code, 'PROJECT_SLUG_EXISTS');
    assert.match(getSafeProjectError(error), /already in use/i);
    assert.equal(getSafeProjectError(error).includes('database detail'), false);
    return true;
  });
});

test('project cleanup feedback distinguishes deleted and pending Cloudinary assets', () => {
  const feedback = getProjectAssetCleanupFeedback('updated', {
    deleted: 2,
    pending: 1,
    preserved: 1,
    alreadyMissing: 0,
  });
  assert.match(feedback, /2 deleted/);
  assert.match(feedback, /1 pending cleanup/);
  assert.match(feedback, /1 kept because another project uses them/);
  assert.equal(getProjectAssetCleanupFeedback('deleted', { deleted: 0, pending: 0 }), 'Project deleted successfully.');
});
