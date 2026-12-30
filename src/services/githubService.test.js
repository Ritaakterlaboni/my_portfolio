import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import {
  buildGitHubRepositoriesQuery,
  createGitHubService,
  getSafeGitHubError,
} from './githubService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('github profile service requests /api/github/profile without credentials refresh and deduplicates concurrent calls', async () => {
  const calls = [];
  const profilePayload = {
    username: 'Ritaakterlaboni',
    displayName: 'Rita Akter Laboni',
    avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
    bio: 'Frontend & MERN Stack Developer',
    publicRepositoryCount: 78,
    followers: 15,
    following: 8,
    profileUrl: 'https://github.com/Ritaakterlaboni',
  };

  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({ success: true, data: { profile: profilePayload } });
    },
  });

  const service = createGitHubService(client);
  const [first, second] = await Promise.all([service.getProfile(), service.getProfile()]);

  assert.equal(first, second);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.example.test/api/github/profile');
  assert.equal(calls[0].options.method, 'GET');
  assert.deepEqual(first.data.profile, profilePayload);

  const failingClient = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      calls.push({ url });
      return jsonResponse({ success: false, error: { code: 'AUTH_REQUIRED' } }, 401);
    },
  });

  await assert.rejects(createGitHubService(failingClient).getProfile(), (error) => error.status === 401);
  assert.equal(calls.some((call) => call.url.endsWith('/api/auth/refresh')), false);
});

test('github repository service builds validated query parameters, deduplicates requests, and avoids auth refresh', async () => {
  assert.equal(
    buildGitHubRepositoriesQuery(),
    'page=1&limit=12&sort=updated&direction=desc'
  );
  assert.equal(
    buildGitHubRepositoriesQuery({ page: 2, limit: 6, sort: 'pushed', direction: 'asc' }),
    'page=2&limit=6&sort=pushed&direction=asc'
  );
  assert.equal(
    buildGitHubRepositoriesQuery({ page: -1, limit: 500, sort: 'invalid', direction: 'sideways' }),
    'page=1&limit=12&sort=updated&direction=desc'
  );

  const calls = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({
        success: true,
        data: {
          repositories: [
            {
              id: 101,
              name: 'portfolio',
              fullName: 'Ritaakterlaboni/portfolio',
              description: 'Personal portfolio',
              url: 'https://github.com/Ritaakterlaboni/portfolio',
              homepage: 'https://portfolio.example.com',
              language: 'JavaScript',
              stars: 5,
              forks: 2,
              updatedAt: '2026-12-28T10:00:00.000Z',
            },
          ],
          pagination: {
            page: 2,
            limit: 12,
            sort: 'updated',
            direction: 'desc',
            hasNextPage: true,
          },
        },
      });
    },
  });

  const service = createGitHubService(client);
  const [a, b] = await Promise.all([
    service.getRepositories({ page: 2, limit: 12, sort: 'updated', direction: 'desc' }),
    service.getRepositories({ page: 2, limit: 12, sort: 'updated', direction: 'desc' }),
  ]);

  assert.equal(a, b);
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    'https://api.example.test/api/github/repositories?page=2&limit=12&sort=updated&direction=desc'
  );
  assert.equal(calls[0].options.method, 'GET');
});

test('github error helper maps rate limits, timeouts, and upstream failures without exposing internals', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'GITHUB_RATE_LIMITED', message: 'secret header token debug detail' },
    }, 503),
  });

  await assert.rejects(createGitHubService(client).getRepositories(), (error) => {
    const safe = getSafeGitHubError(error);
    assert.match(safe, /rate limit/i);
    assert.equal(safe.includes('secret header'), false);
    assert.equal(safe.includes('token'), false);
    return true;
  });

  assert.match(
    getSafeGitHubError(new AuthApiError('GITHUB_TIMEOUT', 'upstream timeout details', { status: 504, transient: true })),
    /too long/i
  );
  assert.match(
    getSafeGitHubError(new Error('raw stack trace')),
    /temporarily unavailable/i
  );
});
