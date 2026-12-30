import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createGitHubService,
  GitHubServiceError,
  normalizeRepositoryQuery,
} from '../services/githubService.js';

const profilePayload = (overrides = {}) => ({
  login: 'Ritaakterlaboni',
  name: 'Portfolio Owner',
  avatar_url: 'https://avatars.githubusercontent.com/u/100?v=4',
  bio: 'Public profile bio',
  public_repos: 73,
  followers: 12,
  following: 34,
  html_url: 'https://github.com/Ritaakterlaboni',
  private_field: 'must not escape',
  ...overrides,
});

const repository = (overrides = {}) => ({
  id: 11,
  name: 'portfolio-demo',
  full_name: 'Ritaakterlaboni/portfolio-demo',
  description: 'Public repository',
  html_url: 'https://github.com/Ritaakterlaboni/portfolio-demo',
  homepage: 'https://example.test/',
  language: 'JavaScript',
  topics: ['portfolio', 'react'],
  stargazers_count: 8,
  forks_count: 2,
  updated_at: '2026-10-20T10:00:00Z',
  private: false,
  owner: { login: 'Ritaakterlaboni' },
  ...overrides,
});

function response(status, body, headerEntries = []) {
  const headers = new Headers(headerEntries);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers,
    async json() { return body; },
    clone() { return this; },
  };
}

test('profile returns a safe DTO and uses the configured existing profile username', async () => {
  let requestUrl;
  let requestHeaders;
  const service = createGitHubService({
    envProvider: () => ({ GITHUB_USERNAME: 'Ritaakterlaboni', GITHUB_TOKEN: 'synthetic-token-value' }),
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestHeaders = options.headers;
      return response(200, profilePayload(), [['etag', '"profile-v1"']]);
    },
  });

  const result = await service.getProfile();
  assert.equal(requestUrl, 'https://api.github.com/users/Ritaakterlaboni');
  assert.equal(requestHeaders.Authorization, 'Bearer synthetic-token-value');
  assert.deepEqual(result.value, {
    username: 'Ritaakterlaboni',
    displayName: 'Portfolio Owner',
    avatarUrl: 'https://avatars.githubusercontent.com/u/100?v=4',
    bio: 'Public profile bio',
    publicRepositoryCount: 73,
    followers: 12,
    following: 34,
    profileUrl: 'https://github.com/Ritaakterlaboni',
  });
  assert.equal(result.cache.state, 'fresh');
  assert.equal(JSON.stringify(result).includes('synthetic-token-value'), false);
  assert.equal(JSON.stringify(result).includes('private_field'), false);
});

test('username override is trimmed and valid GitHub usernames are accepted', async () => {
  for (const username of ['Valid-User', 'a'.repeat(39)]) {
    let requestUrl;
    const service = createGitHubService({
      envProvider: () => ({ GITHUB_USERNAME: username === 'Valid-User' ? '  Valid-User  ' : username }),
      fetchImpl: async (url) => {
        requestUrl = url;
        return response(200, profilePayload({ login: username, html_url: `https://github.com/${username}` }));
      },
    });

    const result = await service.getProfile();
    assert.equal(requestUrl, `https://api.github.com/users/${username}`);
    assert.equal(result.value.username, username);
  }
});

test('missing username override preserves the exact existing default', async () => {
  let requestUrl;
  const service = createGitHubService({
    envProvider: () => ({}),
    fetchImpl: async (url) => {
      requestUrl = url;
      return response(200, profilePayload());
    },
  });

  await service.getProfile();
  assert.equal(requestUrl, 'https://api.github.com/users/Ritaakterlaboni');
});

test('invalid GitHub username overrides are rejected before an upstream request', () => {
  let fetchCount = 0;
  const invalidUsernames = [
    'two--hyphens',
    '-leading-hyphen',
    'trailing-hyphen-',
    'a'.repeat(40),
    'invalid_username',
  ];

  for (const username of invalidUsernames) {
    const service = createGitHubService({
      envProvider: () => ({ GITHUB_USERNAME: username }),
      fetchImpl: async () => { fetchCount += 1; return response(200, profilePayload()); },
    });
    assert.throws(() => service.getProfile(), (error) => error.code === 'GITHUB_CONFIGURATION_INVALID');
  }
  assert.equal(fetchCount, 0);
});

test('repository listing requests public repositories with bounded paging and returns safe fields only', async () => {
  let requestUrl;
  const service = createGitHubService({
    envProvider: () => ({ GITHUB_USERNAME: 'Ritaakterlaboni' }),
    fetchImpl: async (url) => {
      requestUrl = new URL(url);
      return response(200, [
        repository(),
        repository({ id: 12, name: 'must-not-return', private: true, secret: 'private metadata' }),
      ], [['link', '<https://api.github.com/next?page=3>; rel="next"']]);
    },
  });

  const result = await service.getRepositories({ page: '2', limit: '25', sort: 'pushed', direction: 'asc' });
  assert.equal(requestUrl.pathname, '/users/Ritaakterlaboni/repos');
  assert.deepEqual(Object.fromEntries(requestUrl.searchParams), {
    type: 'public', sort: 'pushed', direction: 'asc', per_page: '25', page: '2',
  });
  assert.deepEqual(result.value.pagination, {
    page: 2, limit: 25, sort: 'pushed', direction: 'asc', hasNextPage: true,
  });
  assert.deepEqual(result.value.repositories, [{
    id: 11,
    name: 'portfolio-demo',
    fullName: 'Ritaakterlaboni/portfolio-demo',
    description: 'Public repository',
    url: 'https://github.com/Ritaakterlaboni/portfolio-demo',
    homepage: 'https://example.test/',
    language: 'JavaScript',
    topics: ['portfolio', 'react'],
    stars: 8,
    forks: 2,
    updatedAt: '2026-10-20T10:00:00.000Z',
  }]);
  assert.equal(JSON.stringify(result).includes('must-not-return'), false);
  assert.equal(JSON.stringify(result).includes('private metadata'), false);
  assert.equal(JSON.stringify(result).includes('private'), false);
});

test('repository paging and sorting reject invalid or out-of-range input before fetch', async () => {
  let fetchCount = 0;
  const service = createGitHubService({ fetchImpl: async () => { fetchCount += 1; return response(200, []); } });
  for (const query of [
    { page: '0' }, { page: '1001' }, { page: '1.5' }, { limit: '0' }, { limit: '101' },
    { sort: 'stars' }, { direction: 'sideways' }, { unexpected: 'value' }, { page: ['1', '2'] },
  ]) {
    assert.throws(() => service.getRepositories(query), (error) => error.code === 'GITHUB_INVALID_QUERY');
  }
  assert.equal(fetchCount, 0);
  assert.deepEqual(normalizeRepositoryQuery({}), { page: 1, limit: 12, sort: 'updated', direction: 'desc' });
});

test('cache returns a hit within TTL, refreshes after expiry, and remains bounded', async () => {
  let clock = 1_000;
  let fetchCount = 0;
  const service = createGitHubService({
    now: () => clock,
    ttlMs: 100,
    maxEntries: 2,
    envProvider: () => ({ GITHUB_USERNAME: 'Ritaakterlaboni' }),
    fetchImpl: async (url) => {
      fetchCount += 1;
      if (url.includes('/repos?')) return response(200, []);
      return response(200, profilePayload({ public_repos: fetchCount }));
    },
  });

  assert.equal((await service.getProfile()).cache.state, 'fresh');
  assert.equal((await service.getProfile()).cache.state, 'cached');
  assert.equal(fetchCount, 1);
  clock += 101;
  assert.equal((await service.getProfile()).cache.state, 'fresh');
  assert.equal(fetchCount, 2);
  await service.getRepositories({ page: '1' });
  await service.getRepositories({ page: '2' });
  assert.equal(service.getCacheSize(), 2);
});

test('expired cache entries use ETag revalidation and identify a 304 result as revalidated', async () => {
  let clock = 0;
  let fetchCount = 0;
  const requestHeaders = [];
  const service = createGitHubService({
    now: () => clock,
    ttlMs: 50,
    fetchImpl: async (_url, options) => {
      fetchCount += 1;
      requestHeaders.push(options.headers);
      return fetchCount === 1
        ? response(200, profilePayload(), [['etag', '"profile-v1"']])
        : response(304, null);
    },
  });

  const first = await service.getProfile();
  clock = 51;
  const second = await service.getProfile();
  assert.equal(first.cache.state, 'fresh');
  assert.equal(second.cache.state, 'revalidated');
  assert.equal(requestHeaders[1]['If-None-Match'], '"profile-v1"');
  assert.equal(second.value.publicRepositoryCount, 73);
  assert.equal((await service.getProfile()).cache.state, 'cached');
  assert.equal(fetchCount, 2);
});

test('rate limits expose safe codes and retry delay without upstream content', async () => {
  const fixtures = [
    response(429, { message: 'secret upstream response' }, [['retry-after', '35']]),
    response(403, { message: 'API rate limit exceeded with secret details' }, [['x-ratelimit-remaining', '0'], ['x-ratelimit-reset', '2000']]),
  ];
  for (const upstream of fixtures) {
    const service = createGitHubService({ now: () => 1_000_000, fetchImpl: async () => upstream });
    await assert.rejects(service.getProfile(), (error) => {
      assert.ok(error instanceof GitHubServiceError);
      assert.equal(error.code, 'GITHUB_RATE_LIMITED');
      assert.equal(error.message.includes('secret'), false);
      assert.ok(Number.isInteger(error.retryAfterSeconds));
      return true;
    });
    assert.equal(service.getCacheSize(), 0);
  }
});

test('network errors, timeouts, upstream failures, and malformed payloads are sanitized and not cached', async () => {
  const cases = [
    { fetchImpl: async () => { throw new Error('secret network detail'); }, code: 'GITHUB_UNAVAILABLE' },
    { fetchImpl: async () => { const error = new Error('secret timeout detail'); error.name = 'TimeoutError'; throw error; }, code: 'GITHUB_TIMEOUT' },
    { fetchImpl: async () => response(500, { message: 'secret upstream detail' }), code: 'GITHUB_UPSTREAM_ERROR' },
    { fetchImpl: async () => response(200, { login: 'incomplete' }), code: 'GITHUB_MALFORMED_RESPONSE' },
  ];
  for (const item of cases) {
    const service = createGitHubService({ fetchImpl: item.fetchImpl });
    await assert.rejects(service.getProfile(), (error) => {
      assert.equal(error.code, item.code);
      assert.equal(error.message.includes('secret'), false);
      return true;
    });
    assert.equal(service.getCacheSize(), 0);
  }
});

test('JSON parsing failures return a sanitized error and are not cached', async () => {
  let fetchCount = 0;
  const service = createGitHubService({
    fetchImpl: async () => {
      fetchCount += 1;
      return {
        status: 200,
        ok: true,
        headers: new Headers(),
        async json() { throw new SyntaxError('synthetic sensitive parser detail'); },
      };
    },
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await assert.rejects(service.getProfile(), (error) => {
      assert.equal(error.code, 'GITHUB_MALFORMED_RESPONSE');
      assert.equal(error.message, 'GitHub returned an invalid response.');
      assert.equal(error.message.includes('synthetic sensitive parser detail'), false);
      return true;
    });
  }
  assert.equal(fetchCount, 2);
  assert.equal(service.getCacheSize(), 0);
});

test('invalid repository records reject the response instead of caching partial malformed data', async () => {
  const service = createGitHubService({ fetchImpl: async () => response(200, [repository({ stargazers_count: 'invalid' })]) });
  await assert.rejects(service.getRepositories({}), (error) => error.code === 'GITHUB_MALFORMED_RESPONSE');
  assert.equal(service.getCacheSize(), 0);
});
