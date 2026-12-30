import { apiClient } from './apiClient.js';

export function buildPublicBlogQuery({ page = 1, limit = 6, search = '', category = '', tags = '' } = {}) {
  const safePage = Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 && limit <= 100 ? limit : 6;
  const params = new URLSearchParams({
    page: String(safePage),
    limit: String(safeLimit),
  });

  const normalizedSearch = String(search ?? '').trim().slice(0, 100);
  const normalizedCategory = String(category ?? '').trim().toLowerCase().slice(0, 80);
  const rawTags = Array.isArray(tags)
    ? tags
    : String(tags ?? '').split(',');
  const normalizedTags = [...new Set(
    rawTags
      .map((tag) => String(tag).trim().toLowerCase())
      .filter((tag) => tag.length > 0 && [...tag].length <= 50)
  )]
    .slice(0, 20)
    .join(',');

  if (normalizedSearch) params.set('search', normalizedSearch);
  if (normalizedCategory) params.set('category', normalizedCategory);
  if (normalizedTags && normalizedTags.length <= 1200) params.set('tags', normalizedTags);

  return params.toString();
}

export function buildAdminBlogQuery({ page = 1, limit = 12, search = '', category = '', status = '' } = {}) {
  const safePage = Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 && limit <= 100 ? limit : 12;
  const params = new URLSearchParams({
    page: String(safePage),
    limit: String(safeLimit),
  });

  const normalizedSearch = String(search ?? '').trim().slice(0, 100);
  const normalizedCategory = String(category ?? '').trim().toLowerCase().slice(0, 80);
  const normalizedStatus = String(status ?? '').trim();

  if (normalizedSearch) params.set('search', normalizedSearch);
  if (normalizedCategory) params.set('category', normalizedCategory);
  if (normalizedStatus === 'draft' || normalizedStatus === 'published') {
    params.set('status', normalizedStatus);
  }

  return params.toString();
}

const blogErrorMessages = {
  INVALID_BLOG_QUERY: 'The article filters are invalid. Clear the filters and try again.',
  INVALID_BLOG_SLUG: 'That article link is invalid.',
  BLOG_POST_NOT_FOUND: 'This article could not be found.',
  BLOG_SLUG_EXISTS: 'That slug is already in use. Choose another slug.',
  INVALID_BLOG_POST: 'Review the article fields and correct the highlighted values.',
  INVALID_BLOG_ID: 'That article could not be identified. Reload the list and try again.',
  INVALID_BLOG_IMAGE: 'The cover image could not be verified. Upload it again or enter a valid HTTPS/local URL.',
  BLOG_UPLOAD_PROOF_INVALID: 'The uploaded blog cover could not be verified. Upload it again before saving.',
  BLOG_CLOUDINARY_UNAVAILABLE: 'Blog image uploads are temporarily unavailable. You can still enter an image URL.',
  BLOG_CLOUDINARY_CLEANUP_UNAVAILABLE: 'The uploaded blog cover could not be removed yet. Try again.',
  BLOG_UPLOAD_RATE_LIMITED: 'Too many blog cover upload requests. Wait a little and try again.',
  BLOG_ASSET_IN_USE: 'This blog cover image is still used by a saved article.',
  BLOG_ASSET_STATE_CONFLICT: 'The uploaded blog cover changed during this save. Retry saving.',
  BLOG_UPLOAD_TRACKING_UNAVAILABLE: 'Blog image uploads are temporarily unavailable.',
  BLOG_VIEW_RATE_LIMITED: 'View updates are temporarily rate limited.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
  INTERNAL_ERROR: 'The blog service could not complete the request. Try again shortly.',
};

export function getSafeBlogError(error, fallback = 'Articles could not be loaded. Try again shortly.') {
  if (blogErrorMessages[error?.code]) return blogErrorMessages[error.code];
  if (error?.status === 404) return blogErrorMessages.BLOG_POST_NOT_FOUND;
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'The blog service is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}

export function getBlogAssetCleanupFeedback(action, cleanup = {}) {
  const summary = {
    deleted: Number.isSafeInteger(cleanup.deleted) && cleanup.deleted > 0 ? cleanup.deleted : 0,
    pending: Number.isSafeInteger(cleanup.pending) && cleanup.pending > 0 ? cleanup.pending : 0,
    preserved: Number.isSafeInteger(cleanup.preserved) && cleanup.preserved > 0 ? cleanup.preserved : 0,
    alreadyMissing: Number.isSafeInteger(cleanup.alreadyMissing) && cleanup.alreadyMissing > 0 ? cleanup.alreadyMissing : 0,
  };
  const details = [
    summary.deleted ? `${summary.deleted} cover image deleted` : '',
    summary.pending ? `${summary.pending} cover image pending cleanup` : '',
    summary.preserved ? `${summary.preserved} cover image preserved` : '',
    summary.alreadyMissing ? `${summary.alreadyMissing} cover image already absent` : '',
  ].filter(Boolean);
  const message = `Article ${action} successfully.`;
  return details.length ? `${message} Cloudinary: ${details.join('; ')}.` : message;
}

export function createBlogService(client = apiClient) {
  const inFlightLists = new Map();
  const inFlightDetails = new Map();
  const inFlightAdminLists = new Map();

  return {
    getPublicBlogPosts(options = {}) {
      const query = buildPublicBlogQuery(options);
      const path = `/api/blog?${query}`;
      if (inFlightLists.has(path)) return inFlightLists.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightLists.delete(path);
      });
      inFlightLists.set(path, request);
      return request;
    },

    getPublishedBlogPostBySlug(slug) {
      const normalized = String(slug ?? '').trim();
      const path = `/api/blog/${encodeURIComponent(normalized)}`;
      if (inFlightDetails.has(path)) return inFlightDetails.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightDetails.delete(path);
      });
      inFlightDetails.set(path, request);
      return request;
    },

    recordBlogPostView(slug) {
      const normalized = String(slug ?? '').trim();
      const path = `/api/blog/${encodeURIComponent(normalized)}/view`;
      return client.request(path, {
        method: 'POST',
        retryAuth: false,
      });
    },

    getAdminBlogPosts(options = {}) {
      const query = buildAdminBlogQuery(options);
      const path = `/api/admin/blog?${query}`;
      if (inFlightAdminLists.has(path)) return inFlightAdminLists.get(path);

      const request = client.request(path).finally(() => {
        inFlightAdminLists.delete(path);
      });
      inFlightAdminLists.set(path, request);
      return request;
    },

    getAdminBlogPostById(id) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/blog/${encodeURIComponent(normalized)}`);
    },

    createAdminBlogPost(post) {
      return client.request('/api/admin/blog', {
        method: 'POST',
        body: post,
      });
    },

    updateAdminBlogPost(id, updates) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/blog/${encodeURIComponent(normalized)}`, {
        method: 'PATCH',
        body: updates,
      });
    },

    deleteAdminBlogPost(id) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/blog/${encodeURIComponent(normalized)}`, {
        method: 'DELETE',
      });
    },
  };
}

export const blogService = createBlogService();
export const getPublicBlogPosts = (options) => blogService.getPublicBlogPosts(options);
export const getPublishedBlogPostBySlug = (slug) => blogService.getPublishedBlogPostBySlug(slug);
export const recordBlogPostView = (slug) => blogService.recordBlogPostView(slug);
export const getAdminBlogPosts = (options) => blogService.getAdminBlogPosts(options);
export const getAdminBlogPostById = (id) => blogService.getAdminBlogPostById(id);
export const createAdminBlogPost = (post) => blogService.createAdminBlogPost(post);
export const updateAdminBlogPost = (id, updates) => blogService.updateAdminBlogPost(id, updates);
export const deleteAdminBlogPost = (id) => blogService.deleteAdminBlogPost(id);
