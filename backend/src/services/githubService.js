const GITHUB_API_ORIGIN = 'https://api.github.com';
const DEFAULT_GITHUB_USERNAME = 'Ritaakterlaboni';
const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_CACHE_MAX_ENTRIES = 64;
const DEFAULT_TIMEOUT_MS = 5_000;
const USERNAME_PATTERN = /^(?=.{1,39}$)[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const REPOSITORY_SORTS = new Set(['created', 'updated', 'pushed', 'full_name']);

export class GitHubServiceError extends Error {
  constructor(code, message, { retryAfterSeconds } = {}) {
    super(message);
    this.name = 'GitHubServiceError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function safeHttpsUrl(value, { allowHttp = false } = {}) {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    const protocols = allowHttp ? ['https:', 'http:'] : ['https:'];
    if (!protocols.includes(parsed.protocol) || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function mapProfile(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid profile response.');
  }
  const profileUrl = safeHttpsUrl(payload.html_url);
  const avatarUrl = safeHttpsUrl(payload.avatar_url);
  if (
    typeof payload.login !== 'string' || !payload.login ||
    (payload.name !== null && payload.name !== undefined && typeof payload.name !== 'string') ||
    (payload.bio !== null && payload.bio !== undefined && typeof payload.bio !== 'string') ||
    !profileUrl || !avatarUrl ||
    !validCount(payload.public_repos) || !validCount(payload.followers) || !validCount(payload.following)
  ) {
    throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid profile response.');
  }

  return {
    username: payload.login,
    displayName: payload.name || payload.login,
    avatarUrl,
    bio: payload.bio ?? '',
    publicRepositoryCount: payload.public_repos,
    followers: payload.followers,
    following: payload.following,
    profileUrl,
  };
}

function mapRepository(repository) {
  if (!repository || typeof repository !== 'object' || Array.isArray(repository) || typeof repository.private !== 'boolean') {
    throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid repository response.');
  }
  if (repository.private) return null;

  const url = safeHttpsUrl(repository.html_url);
  const homepage = repository.homepage ? safeHttpsUrl(repository.homepage, { allowHttp: true }) : null;
  const updatedAt = typeof repository.updated_at === 'string' && Number.isFinite(Date.parse(repository.updated_at))
    ? new Date(repository.updated_at).toISOString()
    : null;
  if (
    !Number.isSafeInteger(repository.id) || repository.id < 0 ||
    typeof repository.name !== 'string' || !repository.name ||
    typeof repository.full_name !== 'string' || !repository.full_name ||
    (repository.description !== null && repository.description !== undefined && typeof repository.description !== 'string') ||
    !url ||
    (repository.homepage && !homepage) ||
    (repository.language !== null && repository.language !== undefined && typeof repository.language !== 'string') ||
    !Array.isArray(repository.topics) || repository.topics.some((topic) => typeof topic !== 'string') ||
    !validCount(repository.stargazers_count) || !validCount(repository.forks_count) ||
    !updatedAt
  ) {
    throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid repository response.');
  }

  return {
    id: repository.id,
    name: repository.name,
    fullName: repository.full_name,
    description: repository.description ?? '',
    url,
    homepage,
    language: repository.language ?? '',
    topics: [...repository.topics],
    stars: repository.stargazers_count,
    forks: repository.forks_count,
    updatedAt,
  };
}

function readRetryAfterSeconds(headers, now) {
  const retryAfter = headers?.get?.('retry-after');
  if (retryAfter) {
    const seconds = /^\d+$/.test(retryAfter)
      ? Number(retryAfter)
      : Math.ceil((Date.parse(retryAfter) - now) / 1000);
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(Math.ceil(seconds), 86_400);
  }

  const reset = Number(headers?.get?.('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0) {
    const seconds = Math.ceil(reset - now / 1000);
    if (seconds > 0) return Math.min(seconds, 86_400);
  }
  return undefined;
}

function isRateLimited(response, bodyMessage = '') {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  return response.headers?.get?.('retry-after') !== null && response.headers?.get?.('retry-after') !== undefined
    || response.headers?.get?.('x-ratelimit-remaining') === '0'
    || /rate limit/i.test(bodyMessage);
}

function hasNextPage(linkHeader) {
  if (typeof linkHeader !== 'string') return false;
  return linkHeader.split(',').some((part) => /;\s*rel="?next"?(?:;|$)/i.test(part.trim()));
}

function normalizeRepositoryQuery(query = {}) {
  const allowed = new Set(['page', 'limit', 'sort', 'direction']);
  if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).some((key) => !allowed.has(key))) {
    throw new GitHubServiceError('GITHUB_INVALID_QUERY', 'Repository query parameters are invalid.');
  }
  const pageValue = query.page ?? '1';
  const limitValue = query.limit ?? '12';
  if (typeof pageValue !== 'string' || !/^[1-9]\d*$/.test(pageValue) || Number(pageValue) > 1_000) {
    throw new GitHubServiceError('GITHUB_INVALID_QUERY', 'page must be an integer from 1 to 1000.');
  }
  if (typeof limitValue !== 'string' || !/^[1-9]\d*$/.test(limitValue) || Number(limitValue) > 100) {
    throw new GitHubServiceError('GITHUB_INVALID_QUERY', 'limit must be an integer from 1 to 100.');
  }
  const sort = query.sort ?? 'updated';
  const direction = query.direction ?? 'desc';
  if (typeof sort !== 'string' || !REPOSITORY_SORTS.has(sort)) {
    throw new GitHubServiceError('GITHUB_INVALID_QUERY', 'sort must be created, updated, pushed, or full_name.');
  }
  if (typeof direction !== 'string' || !['asc', 'desc'].includes(direction)) {
    throw new GitHubServiceError('GITHUB_INVALID_QUERY', 'direction must be asc or desc.');
  }
  return { page: Number(pageValue), limit: Number(limitValue), sort, direction };
}

export function createGitHubService({
  fetchImpl = (...args) => fetch(...args),
  envProvider = () => process.env,
  now = () => Date.now(),
  ttlMs = DEFAULT_CACHE_TTL_MS,
  maxEntries = DEFAULT_CACHE_MAX_ENTRIES,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const cache = new Map();

  function getConfig() {
    const env = envProvider() ?? {};
    const username = typeof env.GITHUB_USERNAME === 'string' && env.GITHUB_USERNAME.trim()
      ? env.GITHUB_USERNAME.trim()
      : DEFAULT_GITHUB_USERNAME;
    if (!USERNAME_PATTERN.test(username)) {
      throw new GitHubServiceError('GITHUB_CONFIGURATION_INVALID', 'GitHub username configuration is invalid.');
    }
    return { username, token: typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '' };
  }

  function putCache(key, entry) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) return;
    if (!cache.has(key) && cache.size >= maxEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, entry);
  }

  async function getResource({ key, path, mapPayload }) {
    const { username, token } = getConfig();
    const cacheKey = `${username}:${key}`;
    const cached = cache.get(cacheKey);
    const currentTime = now();
    if (cached && currentTime < cached.expiresAt) {
      return { value: cached.value, cache: { state: 'cached', fetchedAt: new Date(cached.fetchedAt).toISOString() } };
    }

    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'my-portfolio-backend',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (cached?.etag) headers['If-None-Match'] = cached.etag;

    let response;
    try {
      response = await fetchImpl(`${GITHUB_API_ORIGIN}${path}`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw new GitHubServiceError('GITHUB_TIMEOUT', 'GitHub did not respond before the request timed out.');
      }
      throw new GitHubServiceError('GITHUB_UNAVAILABLE', 'GitHub data is temporarily unavailable.');
    }

    if (response.status === 304) {
      if (!cached) {
        throw new GitHubServiceError('GITHUB_UPSTREAM_ERROR', 'GitHub returned an unusable conditional response.');
      }
      cached.fetchedAt = currentTime;
      cached.expiresAt = currentTime + ttlMs;
      return { value: cached.value, cache: { state: 'revalidated', fetchedAt: new Date(currentTime).toISOString() } };
    }

    if (!response.ok) {
      let upstreamMessage = '';
      if (response.status === 403) {
        try {
          const upstreamBody = await response.clone().json();
          upstreamMessage = typeof upstreamBody?.message === 'string' ? upstreamBody.message : '';
        } catch {
          upstreamMessage = '';
        }
      }
      if (isRateLimited(response, upstreamMessage)) {
        throw new GitHubServiceError('GITHUB_RATE_LIMITED', 'GitHub rate limits temporarily prevent this request.', {
          retryAfterSeconds: readRetryAfterSeconds(response.headers, currentTime),
        });
      }
      if (response.status === 403) {
        throw new GitHubServiceError('GITHUB_FORBIDDEN', 'GitHub did not allow this public data request.');
      }
      throw new GitHubServiceError('GITHUB_UPSTREAM_ERROR', 'GitHub data is temporarily unavailable.');
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid response.');
    }
    const value = mapPayload(payload, response.headers);
    const fetchedAt = now();
    putCache(cacheKey, {
      value,
      etag: response.headers?.get?.('etag') ?? '',
      fetchedAt,
      expiresAt: fetchedAt + ttlMs,
    });
    return { value, cache: { state: 'fresh', fetchedAt: new Date(fetchedAt).toISOString() } };
  }

  return {
    getProfile() {
      const { username } = getConfig();
      return getResource({
        key: 'profile',
        path: `/users/${encodeURIComponent(username)}`,
        mapPayload: mapProfile,
      });
    },
    getRepositories(query) {
      const normalized = normalizeRepositoryQuery(query);
      const { username } = getConfig();
      const params = new URLSearchParams({
        type: 'public',
        sort: normalized.sort,
        direction: normalized.direction,
        per_page: String(normalized.limit),
        page: String(normalized.page),
      });
      const path = `/users/${encodeURIComponent(username)}/repos?${params.toString()}`;
      const key = `repositories:${normalized.page}:${normalized.limit}:${normalized.sort}:${normalized.direction}`;
      return getResource({
        key,
        path,
        mapPayload(payload, headers) {
          if (!Array.isArray(payload)) {
            throw new GitHubServiceError('GITHUB_MALFORMED_RESPONSE', 'GitHub returned an invalid repository response.');
          }
          const repositories = payload.map(mapRepository).filter(Boolean);
          return {
            repositories,
            pagination: {
              page: normalized.page,
              limit: normalized.limit,
              sort: normalized.sort,
              direction: normalized.direction,
              hasNextPage: hasNextPage(headers?.get?.('link')),
            },
          };
        },
      });
    },
    clearCache() {
      cache.clear();
    },
    getCacheSize() {
      return cache.size;
    },
  };
}

export const githubService = createGitHubService();
export { DEFAULT_GITHUB_USERNAME, normalizeRepositoryQuery };
