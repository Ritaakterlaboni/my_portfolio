import { apiClient } from './apiClient.js';

const BLOG_PAGE_PATH_PATTERN = /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/i;
const PROJECT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function normalizePublicPagePath(pathname) {
  if (typeof pathname !== 'string') return '';
  const path = pathname.trim();
  if (!path.startsWith('/') || path.includes('?') || path.includes('#') || path.includes('\\')) return '';
  return path === '/' ? '/' : path.replace(/\/+$/, '');
}

export function isTrackablePublicPagePath(pathname) {
  const path = normalizePublicPagePath(pathname);
  return path === '/' || path === '/blog' || BLOG_PAGE_PATH_PATTERN.test(path);
}

function sendPublicly(client, path, options) {
  if (typeof client.requestPublic !== 'function') {
    return Promise.resolve({ tracked: false, reason: 'unavailable' });
  }
  return client.requestPublic(path, options)
    .then(() => ({ tracked: true }))
    .catch(() => ({ tracked: false, reason: 'unavailable' }));
}

export function createPageViewTracker(client = apiClient) {
  let lastObservedPath = null;

  return {
    track(pathname) {
      const path = normalizePublicPagePath(pathname);
      if (!path) return Promise.resolve({ tracked: false, reason: 'invalid' });
      if (path === lastObservedPath) return Promise.resolve({ tracked: false, reason: 'duplicate' });
      lastObservedPath = path;

      if (!isTrackablePublicPagePath(path)) {
        return Promise.resolve({ tracked: false, reason: 'excluded' });
      }
      return sendPublicly(client, '/api/analytics/page-view', { method: 'POST', body: { path } });
    },
  };
}

export function createProjectViewTracker(client = apiClient) {
  let lastObservedSlug = null;

  return {
    record(slug) {
      if (slug === null || slug === undefined || slug === '') {
        lastObservedSlug = null;
        return Promise.resolve({ tracked: false, reason: 'closed' });
      }
      if (typeof slug !== 'string' || !PROJECT_SLUG_PATTERN.test(slug)) {
        return Promise.resolve({ tracked: false, reason: 'invalid' });
      }
      const normalizedSlug = slug.toLowerCase();
      if (normalizedSlug === lastObservedSlug) {
        return Promise.resolve({ tracked: false, reason: 'duplicate' });
      }
      lastObservedSlug = normalizedSlug;
      return sendPublicly(
        client,
        `/api/projects/${encodeURIComponent(normalizedSlug)}/view`,
        { method: 'POST' }
      );
    },
  };
}

const pageViewTracker = createPageViewTracker();
const projectViewTracker = createProjectViewTracker();

export const recordPublicPageView = (pathname) => pageViewTracker.track(pathname);
export const recordPublicProjectView = (slug) => projectViewTracker.record(slug);
export const resetPublicProjectViewTracking = () => projectViewTracker.record(null);
