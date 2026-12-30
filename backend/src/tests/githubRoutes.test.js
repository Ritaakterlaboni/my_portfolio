import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGitHubController } from '../controllers/githubController.js';
import { githubService, GitHubServiceError } from '../services/githubService.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
const app = (await import('../app.js')).default;

function responseCapture() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(value) { this.statusCode = value; return this; },
    set(name, value) { this.headers[name] = value; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('GitHub controllers return established response envelopes for safe public DTOs', async () => {
  const service = {
    async getProfile() {
      return { value: { username: 'Ritaakterlaboni', publicRepositoryCount: 73 }, cache: { state: 'fresh', fetchedAt: '2026-10-20T10:00:00.000Z' } };
    },
    async getRepositories(query) {
      assert.deepEqual(query, { page: '2', limit: '10', sort: 'updated', direction: 'desc' });
      return { value: { repositories: [{ id: 1, fullName: 'Ritaakterlaboni/example' }], pagination: { page: 2, limit: 10, hasNextPage: false } }, cache: { state: 'cached', fetchedAt: '2026-10-20T10:00:00.000Z' } };
    },
  };
  const controller = createGitHubController(service);
  const profileResponse = responseCapture();
  await controller.getProfile({}, profileResponse);
  assert.equal(profileResponse.statusCode, 200);
  assert.deepEqual(profileResponse.body, {
    success: true,
    data: { profile: { username: 'Ritaakterlaboni', publicRepositoryCount: 73 } },
    meta: { cache: { state: 'fresh', fetchedAt: '2026-10-20T10:00:00.000Z' } },
  });

  const repositoryResponse = responseCapture();
  await controller.getRepositories({ query: { page: '2', limit: '10', sort: 'updated', direction: 'desc' } }, repositoryResponse);
  assert.equal(repositoryResponse.statusCode, 200);
  assert.deepEqual(repositoryResponse.body.data.repositories, [{ id: 1, fullName: 'Ritaakterlaboni/example' }]);
});

test('GitHub controller maps invalid query, rate limit, timeout, and upstream errors safely', async () => {
  for (const [error, expectedStatus, expectedCode] of [
    [new GitHubServiceError('GITHUB_INVALID_QUERY', 'Repository query parameters are invalid.'), 400, 'GITHUB_INVALID_QUERY'],
    [new GitHubServiceError('GITHUB_RATE_LIMITED', 'GitHub rate limits temporarily prevent this request.', { retryAfterSeconds: 42 }), 503, 'GITHUB_RATE_LIMITED'],
    [new GitHubServiceError('GITHUB_TIMEOUT', 'GitHub did not respond before the request timed out.'), 504, 'GITHUB_TIMEOUT'],
    [new GitHubServiceError('GITHUB_UPSTREAM_ERROR', 'GitHub data is temporarily unavailable.'), 502, 'GITHUB_UPSTREAM_ERROR'],
  ]) {
    const controller = createGitHubController({ getProfile: async () => { throw error; } });
    const captured = responseCapture();
    await controller.getProfile({}, captured);
    assert.equal(captured.statusCode, expectedStatus);
    assert.equal(captured.body.error.code, expectedCode);
    assert.equal(JSON.stringify(captured.body).includes('token'), false);
    if (expectedCode === 'GITHUB_RATE_LIMITED') assert.equal(captured.headers['Retry-After'], '42');
  }
});

test('public GitHub routes are registered and malformed paging is rejected without upstream access', async () => {
  const originalProfile = githubService.getProfile;
  const originalRepositories = githubService.getRepositories;
  let server;
  githubService.getProfile = async () => ({
    value: { username: 'Ritaakterlaboni', publicRepositoryCount: 73 },
    cache: { state: 'fresh', fetchedAt: '2026-10-20T10:00:00.000Z' },
  });
  githubService.getRepositories = async () => ({
    value: { repositories: [], pagination: { page: 1, limit: 12, hasNextPage: false } },
    cache: { state: 'cached', fetchedAt: '2026-10-20T10:00:00.000Z' },
  });
  try {
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    const profile = await fetch(`${origin}/api/github/profile`);
    const repositories = await fetch(`${origin}/api/github/repositories?page=1&limit=12`);
    assert.equal(profile.status, 200);
    assert.equal((await profile.json()).data.profile.username, 'Ritaakterlaboni');
    assert.equal(repositories.status, 200);
    assert.deepEqual((await repositories.json()).data.repositories, []);

    githubService.getRepositories = originalRepositories;
    const invalidQuery = await fetch(`${origin}/api/github/repositories?page=0`);
    const invalidBody = await invalidQuery.json();
    assert.equal(invalidQuery.status, 400);
    assert.equal(invalidBody.error.code, 'GITHUB_INVALID_QUERY');
  } finally {
    githubService.getProfile = originalProfile;
    githubService.getRepositories = originalRepositories;
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
