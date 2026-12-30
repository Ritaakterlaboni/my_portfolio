import { apiClient } from './apiClient.js';

export function buildPublicProjectQuery({ page = 1, limit = 6, search = '', category = '', tags = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const normalizedSearch = String(search ?? '').trim();
  const normalizedCategory = String(category ?? '').trim();
  const normalizedTags = Array.isArray(tags)
    ? tags.map((tag) => String(tag).trim()).filter(Boolean).join(',')
    : String(tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean).join(',');

  if (normalizedSearch) params.set('search', normalizedSearch);
  if (normalizedCategory) params.set('category', normalizedCategory);
  if (normalizedTags) params.set('tags', normalizedTags);
  return params.toString();
}

export function buildAdminProjectQuery({ page = 1, limit = 12, search = '', category = '', status = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const normalizedSearch = String(search ?? '').trim();
  const normalizedCategory = String(category ?? '').trim();
  const normalizedStatus = String(status ?? '').trim();
  if (normalizedSearch) params.set('search', normalizedSearch);
  if (normalizedCategory) params.set('category', normalizedCategory);
  if (normalizedStatus) params.set('status', normalizedStatus);
  return params.toString();
}

const projectErrorMessages = {
  INVALID_PROJECT_QUERY: 'The project filters are invalid. Clear the filters and try again.',
  INVALID_PROJECT_SLUG: 'That project link is invalid.',
  PROJECT_NOT_FOUND: 'This project is no longer available.',
  PROJECT_SLUG_EXISTS: 'That slug is already in use. Choose a different slug.',
  INVALID_PROJECT: 'Review the project fields and correct the highlighted values.',
  INVALID_PROJECT_ID: 'That project could not be identified. Reload the list and try again.',
  INVALID_PROJECT_IMAGE: 'The image upload could not be verified. Upload the image again or enter a URL.',
  CLOUDINARY_UPLOAD_PROOF_INVALID: 'This upload has expired. Upload the image again before saving.',
  CLOUDINARY_UNAVAILABLE: 'Image uploads are temporarily unavailable. You can still enter an image URL.',
  CLOUDINARY_CLEANUP_UNAVAILABLE: 'The project was saved, but an old image may need cleanup.',
  CLOUDINARY_ASSET_IN_USE: 'This image is still used by a saved project.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
  INTERNAL_ERROR: 'The project service could not complete the request. Try again shortly.',
};

export function getSafeProjectError(error, fallback = 'Projects could not be loaded. Try again shortly.') {
  if (projectErrorMessages[error?.code]) return projectErrorMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'The project service is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}

export function getProjectAssetCleanupFeedback(action, cleanup = {}) {
  const summary = {
    deleted: Number.isSafeInteger(cleanup.deleted) && cleanup.deleted > 0 ? cleanup.deleted : 0,
    pending: Number.isSafeInteger(cleanup.pending) && cleanup.pending > 0 ? cleanup.pending : 0,
    preserved: Number.isSafeInteger(cleanup.preserved) && cleanup.preserved > 0 ? cleanup.preserved : 0,
    alreadyMissing: Number.isSafeInteger(cleanup.alreadyMissing) && cleanup.alreadyMissing > 0 ? cleanup.alreadyMissing : 0,
  };
  const details = [
    summary.deleted ? `${summary.deleted} deleted` : '',
    summary.pending ? `${summary.pending} pending cleanup` : '',
    summary.preserved ? `${summary.preserved} kept because another project uses them` : '',
    summary.alreadyMissing ? `${summary.alreadyMissing} already absent` : '',
  ].filter(Boolean);
  const message = `Project ${action} successfully.`;
  return details.length ? `${message} Cloudinary: ${details.join('; ')}.` : message;
}

export function createProjectService(client = apiClient) {
  const inFlightLists = new Map();
  const inFlightDetails = new Map();
  const inFlightAdminLists = new Map();

  return {
    getPublicProjects(options = {}) {
      const query = buildPublicProjectQuery(options);
      const path = `/api/projects?${query}`;
      if (inFlightLists.has(path)) return inFlightLists.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightLists.delete(path);
      });
      inFlightLists.set(path, request);
      return request;
    },

    getAdminProjects(options = {}) {
      const query = buildAdminProjectQuery(options);
      const path = `/api/admin/projects?${query}`;
      if (inFlightAdminLists.has(path)) return inFlightAdminLists.get(path);

      const request = client.request(path).finally(() => {
        inFlightAdminLists.delete(path);
      });
      inFlightAdminLists.set(path, request);
      return request;
    },

    createAdminProject(project) {
      return client.request('/api/admin/projects', { method: 'POST', body: project });
    },

    updateAdminProject(id, project) {
      return client.request(`/api/admin/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: project });
    },

    deleteAdminProject(id) {
      return client.request(`/api/admin/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    getPublishedProjectBySlug(slug) {
      const path = `/api/projects/${encodeURIComponent(slug)}`;
      if (inFlightDetails.has(path)) return inFlightDetails.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightDetails.delete(path);
      });
      inFlightDetails.set(path, request);
      return request;
    },
  };
}

export const projectService = createProjectService();
export const getPublicProjects = (options) => projectService.getPublicProjects(options);
export const getPublishedProjectBySlug = (slug) => projectService.getPublishedProjectBySlug(slug);
export const getAdminProjects = (options) => projectService.getAdminProjects(options);
export const createAdminProject = (project) => projectService.createAdminProject(project);
export const updateAdminProject = (id, project) => projectService.updateAdminProject(id, project);
export const deleteAdminProject = (id) => projectService.deleteAdminProject(id);
