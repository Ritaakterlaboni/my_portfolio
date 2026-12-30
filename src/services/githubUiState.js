import {
  DEFAULT_GITHUB_REPOS_LIMIT,
  getSafeGitHubError,
  githubService,
} from './githubService.js';
import { createLatestRequestSequence } from './messageUiState.js';

export const DEFAULT_GITHUB_PROFILE_URL = 'https://github.com/Ritaakterlaboni/';

const ALLOWED_SORTS = new Set(['created', 'updated', 'pushed', 'full_name']);
const ALLOWED_DIRECTIONS = new Set(['asc', 'desc']);

export function getSafeGitHubUrl(value, { allowHttp = false } = {}) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = allowHttp ? ['https:', 'http:'] : ['https:'];
    if (!allowedProtocols.includes(parsed.protocol) || parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeCountOrNull(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function normalizeGitHubProfile(payload) {
  const source = payload?.data?.profile ?? payload?.profile ?? payload;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;

  const username = typeof source.username === 'string' ? source.username.trim() : '';
  const rawDisplayName = typeof source.displayName === 'string' ? source.displayName.trim() : '';
  const bio = typeof source.bio === 'string' ? source.bio.trim() : '';
  const avatarUrl = getSafeGitHubUrl(source.avatarUrl);
  const profileUrl = getSafeGitHubUrl(source.profileUrl);
  const publicRepos = normalizeCountOrNull(
    source.publicRepositoryCount !== undefined ? source.publicRepositoryCount : source.publicRepos
  );
  const followers = normalizeCountOrNull(source.followers);
  const following = normalizeCountOrNull(source.following);

  if (!username && !rawDisplayName && !avatarUrl && !profileUrl && publicRepos === null) {
    return null;
  }

  return {
    username,
    displayName: rawDisplayName || username || 'GitHub Profile',
    avatarUrl,
    bio,
    publicRepos,
    followers,
    following,
    profileUrl,
  };
}

export function normalizeGitHubRepository(rawRepo) {
  if (!rawRepo || typeof rawRepo !== 'object' || Array.isArray(rawRepo)) return null;
  if (rawRepo.private === true) return null;

  const name = typeof rawRepo.name === 'string' ? rawRepo.name.trim() : '';
  const url = getSafeGitHubUrl(rawRepo.url);
  if (!name || !url) return null;

  const fullName = typeof rawRepo.fullName === 'string' && rawRepo.fullName.trim()
    ? rawRepo.fullName.trim()
    : name;
  const id = Number.isSafeInteger(rawRepo.id) && rawRepo.id >= 0
    ? rawRepo.id
    : fullName;

  return {
    id,
    name,
    fullName,
    description: typeof rawRepo.description === 'string' ? rawRepo.description.trim() : '',
    url,
    homepage: getSafeGitHubUrl(rawRepo.homepage, { allowHttp: true }),
    language: typeof rawRepo.language === 'string' ? rawRepo.language.trim() : '',
    stars: normalizeCountOrNull(rawRepo.stars),
    forks: normalizeCountOrNull(rawRepo.forks),
  };
}

export function normalizeGitHubPagination(rawPagination = {}, fallbackPage = 1) {
  const source = rawPagination && typeof rawPagination === 'object' ? rawPagination : {};
  const page = Number.isSafeInteger(source.page) && source.page >= 1 && source.page <= 1000
    ? source.page
    : fallbackPage;
  const limit = Number.isSafeInteger(source.limit) && source.limit >= 1 && source.limit <= 100
    ? source.limit
    : DEFAULT_GITHUB_REPOS_LIMIT;
  const sort = typeof source.sort === 'string' && ALLOWED_SORTS.has(source.sort)
    ? source.sort
    : 'updated';
  const direction = typeof source.direction === 'string' && ALLOWED_DIRECTIONS.has(source.direction)
    ? source.direction
    : 'desc';

  return {
    page,
    limit,
    sort,
    direction,
    hasNextPage: Boolean(source.hasNextPage),
  };
}

export function mergeGitHubRepositoriesPage(existingRepositories = [], responsePayload = {}) {
  const source = responsePayload?.data && typeof responsePayload.data === 'object'
    ? responsePayload.data
    : responsePayload;
  const rawList = Array.isArray(source?.repositories) ? source.repositories : [];

  const merged = [];
  const seenKeys = new Set();

  for (const repo of [...existingRepositories, ...rawList.map(normalizeGitHubRepository).filter(Boolean)]) {
    const key = String(repo.id);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push(repo);
  }

  return {
    repositories: merged,
    pagination: normalizeGitHubPagination(source?.pagination, 1),
  };
}

export function resolveAboutGitHubStat({ status = 'idle', profile = null } = {}) {
  if (status === 'idle' || status === 'loading') {
    return { mode: 'loading', count: null };
  }
  const count = normalizeCountOrNull(profile?.publicRepos);
  if (status === 'success' && count !== null) {
    return { mode: 'ready', count };
  }
  return { mode: 'unavailable', count: null };
}

export function createGitHubProfileStore(service = githubService) {
  let snapshot = {
    status: 'idle',
    profile: null,
    error: '',
  };
  let inFlightPromise = null;
  const listeners = new Set();
  const sequence = createLatestRequestSequence();

  function emit(nextSnapshot) {
    snapshot = nextSnapshot;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // Subscriber errors must not interrupt state propagation.
      }
    }
  }

  async function load({ force = false } = {}) {
    if (snapshot.status === 'success' && snapshot.profile && !force) {
      return snapshot;
    }
    if (inFlightPromise && !force) {
      return inFlightPromise;
    }

    const requestId = sequence.begin();
    emit({
      status: 'loading',
      profile: force ? snapshot.profile : null,
      error: '',
    });

    const operation = Promise.resolve()
      .then(() => service.getProfile())
      .then((response) => {
        if (!sequence.isCurrent(requestId)) return snapshot;
        const profile = normalizeGitHubProfile(response);
        if (!profile) {
          emit({
            status: 'error',
            profile: null,
            error: 'GitHub profile data is temporarily unavailable.',
          });
          return snapshot;
        }
        emit({ status: 'success', profile, error: '' });
        return snapshot;
      })
      .catch((error) => {
        if (!sequence.isCurrent(requestId)) return snapshot;
        emit({
          status: 'error',
          profile: null,
          error: getSafeGitHubError(error, 'GitHub profile data is temporarily unavailable.'),
        });
        return snapshot;
      })
      .finally(() => {
        if (inFlightPromise === operation) {
          inFlightPromise = null;
        }
      });

    inFlightPromise = operation;
    return operation;
  }

  return {
    getSnapshot() {
      return snapshot;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    retry() {
      return load({ force: true });
    },
    reset() {
      sequence.invalidate();
      inFlightPromise = null;
      emit({ status: 'idle', profile: null, error: '' });
    },
  };
}

export const githubProfileStore = createGitHubProfileStore();
