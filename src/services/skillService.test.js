import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import { requiresSessionInitialization } from '../context/authRouting.js';
import {
  buildAdminSkillQuery,
  buildPublicSkillQuery,
  createSkillService,
  getSafeSkillError,
} from './skillService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('public skills query requests GET /api/skills with optional category and skips auth refresh on 401', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (url.includes('category=missing')) {
        return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
      }
      return jsonResponse({
        success: true,
        data: { skills: [{ id: 's1', name: 'React.js', category: 'frontend', proficiency: 90, active: true }] },
      });
    },
  });

  const service = createSkillService(client);
  const res = await service.getPublicSkills();
  assert.equal(res.data.skills.length, 1);
  assert.equal(requests[0].url, 'https://api.example.test/api/skills');
  assert.equal(requests[0].options.credentials, 'include');

  await service.getPublicSkills({ category: ' Frontend ' });
  assert.equal(requests[1].url, 'https://api.example.test/api/skills?category=frontend');

  await assert.rejects(service.getPublicSkills({ category: 'missing' }), (err) => err.status === 401);
  assert.equal(requests.some((req) => req.url.endsWith('/api/auth/refresh')), false);
  assert.equal(buildPublicSkillQuery({}), '');
});

test('identical concurrent public and admin list requests share one API call', async () => {
  let publicCalls = 0;
  let adminCalls = 0;
  let finishPublic;
  let finishAdmin;

  const service = createSkillService({
    request(path) {
      if (path.startsWith('/api/skills')) {
        publicCalls += 1;
        return new Promise((resolve) => { finishPublic = resolve; });
      }
      adminCalls += 1;
      return new Promise((resolve) => { finishAdmin = resolve; });
    },
  });

  const pubA = service.getPublicSkills();
  const pubB = service.getPublicSkills();
  assert.equal(publicCalls, 1);
  finishPublic({ success: true, data: { skills: [] } });
  assert.equal(await pubA, await pubB);

  const admA = service.getAdminSkills({ page: 1, limit: 50, active: 'true' });
  const admB = service.getAdminSkills({ page: 1, limit: 50, active: 'true' });
  assert.equal(adminCalls, 1);
  finishAdmin({ success: true, data: { skills: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 } } });
  assert.equal(await admA, await admB);
});

test('admin skill service builds filters, loads by ID, creates, updates, toggles active state, and deletes with credentials', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (options.method === 'POST') {
        return jsonResponse({ success: true, data: { skill: { id: 'sk-1', name: 'React.js', active: true } } }, 201);
      }
      if (options.method === 'PATCH') {
        return jsonResponse({ success: true, data: { skill: { id: 'sk-1', active: false } } });
      }
      if (options.method === 'DELETE') {
        return jsonResponse({ success: true, data: { id: 'sk-1' } });
      }
      if (url.includes('/api/admin/skills?')) {
        return jsonResponse({ success: true, data: { skills: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 } } });
      }
      return jsonResponse({ success: true, data: { skill: { id: 'sk-1', name: 'React.js' } } });
    },
  });

  const service = createSkillService(client);
  await service.getAdminSkills({ page: 2, limit: 25, search: 'node', category: 'Backend', active: 'false' });
  await service.getAdminSkillById('sk 1');
  await service.createAdminSkill({ name: 'React.js', category: 'frontend', proficiency: 90 });
  await service.updateAdminSkill('sk-1', { active: false });
  await service.deleteAdminSkill('sk-1');

  assert.equal(
    requests[0].url,
    'https://api.example.test/api/admin/skills?page=2&limit=25&search=node&category=backend&active=false'
  );
  assert.equal(buildAdminSkillQuery({ page: -1, limit: 500, active: '' }), 'page=1&limit=50');
  assert.equal(requests[1].url, 'https://api.example.test/api/admin/skills/sk%201');
  assert.equal(requests[2].url, 'https://api.example.test/api/admin/skills');
  assert.equal(requests[2].options.method, 'POST');
  assert.equal(requests[3].url, 'https://api.example.test/api/admin/skills/sk-1');
  assert.equal(requests[3].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[3].options.body), { active: false });
  assert.equal(requests[4].url, 'https://api.example.test/api/admin/skills/sk-1');
  assert.equal(requests[4].options.method, 'DELETE');
  assert.ok(requests.every((req) => req.options.credentials === 'include'));
  assert.equal(requiresSessionInitialization('/admin/skills'), true);
});

test('skill errors are redacted safely without leaking internal server details', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'SKILL_NAME_EXISTS', message: 'Mongo duplicate index details leaked' },
    }, 409),
  });

  await assert.rejects(createSkillService(client).createAdminSkill({ name: 'React.js' }), (error) => {
    assert.equal(error.code, 'SKILL_NAME_EXISTS');
    assert.match(getSafeSkillError(error), /already exists/i);
    assert.equal(getSafeSkillError(error).includes('Mongo duplicate'), false);
    return true;
  });

  const transient = new AuthApiError('NETWORK_ERROR', 'ECONNREFUSED', { transient: true });
  assert.match(getSafeSkillError(transient), /temporarily unavailable/i);
});
