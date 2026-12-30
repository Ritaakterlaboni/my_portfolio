import { apiClient } from './apiClient.js';

export const DEFAULT_GITHUB_REPOS_LIMIT = 12;
const ALLOWED_SORTS = new Set(['created', 'updated', 'pushed', 'full_name']);
const ALLOWED_DIRECTIONS = new Set(['asc', 'desc']);

function normalizePositiveInt(value, fallback, max) {
  return Number.isSafeInteger(value) && value >= 1 && value <= max ? value : fallback;
}

export function buildGitHubRepositoriesQuery({
  page = 1,
  limit = DEFAULT_GITHUB_REPOS_LIMIT,
  sort = 'updated',
  direction = 'desc',
} = {}) {
  const safePage = normalizePositiveInt(page, 1, 1000);
  const safeLimit = normalizePositiveInt(limit, DEFAULT_GITHUB_REPOS_LIMIT, 100);
  const safeSort = typeof sort === 'string' && ALLOWED_SORTS.has(sort) ? sort : 'updated';
  const safeDirection = typeof direction === 'string' && ALLOWED_DIRECTIONS.has(direction)
    ? direction
    : 'desc';

  const params = new URLSearchParams({
    page: String(safePage),
    limit: String(safeLimit),
    sort: safeSort,
    direction: safeDirection,
  });
  return params.toString();
}

const githubErrorMessages = {
  GITHUB_INVALID_QUERY: 'Repository listing parameters are invalid. Reload the page and try again.',
  GITHUB_RATE_LIMITED: 'GitHub rate limit reached temporarily. Try again in a few minutes.',
  GITHUB_TIMEOUT: 'GitHub took too long to respond. Try again shortly.',
  GITHUB_FORBIDDEN: 'GitHub public data is temporarily restricted. Try again shortly.',
  GITHUB_UPSTREAM_ERROR: 'GitHub data is temporarily unavailable. Try again shortly.',
  GITHUB_MALFORMED_RESPONSE: 'GitHub returned unexpected data. Try again shortly.',
  GITHUB_CONFIGURATION_INVALID: 'GitHub integration is unavailable right now.',
  GITHUB_UNAVAILABLE: 'GitHub data is temporarily unavailable. Try again shortly.',
};

export function getSafeGitHubError(
  error,
  fallback = 'GitHub data is temporarily unavailable. Try again shortly.'
) {
  if (githubErrorMessages[error?.code]) return githubErrorMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'GitHub data is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}

export function createGitHubService(client = apiClient) {
  let inFlightProfile = null;
  const inFlightRepositories = new Map();

  return {
    getProfile() {
      if (inFlightProfile) return inFlightProfile;

      const request = client.request('/api/github/profile', { retryAuth: false }).finally(() => {
        inFlightProfile = null;
      });
      inFlightProfile = request;
      return request;
    },

    getRepositories(options = {}) {
      const query = buildGitHubRepositoriesQuery(options);
      const path = `/api/github/repositories?${query}`;
      if (inFlightRepositories.has(path)) return inFlightRepositories.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightRepositories.delete(path);
      });
      inFlightRepositories.set(path, request);
      return request;
    },
  };
}

export const githubService = createGitHubService();
export const getGitHubProfile = () => githubService.getProfile();
export const getGitHubRepositories = (options) => githubService.getRepositories(options);
