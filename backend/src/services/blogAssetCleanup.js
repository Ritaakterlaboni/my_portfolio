import ApiError from '../utils/ApiError.js';

const MAX_GRACE_HOURS = 24 * 30;
const MAX_BATCH_SIZE = 200;

function readBoundedInteger(env, key, fallback, minimum, maximum) {
  const raw = env[key];
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new ApiError(500, 'INVALID_BLOG_UPLOAD_CLEANUP_CONFIG', 'Blog upload cleanup configuration is invalid.');
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new ApiError(500, 'INVALID_BLOG_UPLOAD_CLEANUP_CONFIG', 'Blog upload cleanup configuration is invalid.');
  }
  return value;
}

export function getBlogAssetCleanupConfig(env = process.env, { requireEnabled = false } = {}) {
  if (requireEnabled && (env.NODE_ENV !== 'production' || env.BLOG_UPLOAD_CLEANUP_ENABLED !== 'true')) {
    throw new ApiError(500, 'BLOG_UPLOAD_CLEANUP_DISABLED', 'Blog upload cleanup is not enabled for this process.');
  }
  return {
    graceHours: readBoundedInteger(env, 'BLOG_UPLOAD_CLEANUP_GRACE_HOURS', 24, 1, MAX_GRACE_HOURS),
    batchSize: readBoundedInteger(env, 'BLOG_UPLOAD_CLEANUP_BATCH_SIZE', 50, 1, MAX_BATCH_SIZE),
  };
}
