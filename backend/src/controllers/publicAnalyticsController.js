import AnalyticsCounter, { PUBLIC_PAGE_VIEW_COUNTER_KEY } from '../models/AnalyticsCounter.js';
import ApiError from '../utils/ApiError.js';

const ALLOWED_PAGE_VIEW_FIELDS = new Set(['path']);
const BLOG_SLUG_PATH_PATTERN = /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function validatePublicPageViewInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_PAGE_VIEW', 'Page view data must be a JSON object.');
  }
  if (Object.keys(body).some((key) => !ALLOWED_PAGE_VIEW_FIELDS.has(key))) {
    throw new ApiError(400, 'INVALID_PAGE_VIEW', 'Page view data contains an unsupported field.');
  }
  if (typeof body.path !== 'string') {
    throw new ApiError(400, 'INVALID_PAGE_VIEW', 'Page path is invalid.');
  }

  const path = body.path.trim();
  if (path !== '/' && path !== '/blog' && !BLOG_SLUG_PATH_PATTERN.test(path)) {
    throw new ApiError(400, 'INVALID_PAGE_VIEW', 'Page path is not a supported public page.');
  }
  return { path };
}

async function incrementPageViewCounter(counterModel = AnalyticsCounter) {
  try {
    await counterModel.updateOne(
      { key: PUBLIC_PAGE_VIEW_COUNTER_KEY },
      { $inc: { total: 1 } },
      { upsert: true, setDefaultsOnInsert: false }
    );
  } catch (error) {
    // Concurrent first requests can race on the singleton's unique key.
    // The losing upsert retries as an update against the winner's document.
    if (error?.code !== 11000) throw error;
    await counterModel.updateOne(
      { key: PUBLIC_PAGE_VIEW_COUNTER_KEY },
      { $inc: { total: 1 } }
    );
  }
}

export async function recordPublicPageView(request, response) {
  validatePublicPageViewInput(request.body);
  await incrementPageViewCounter();
  response.status(202).json({ success: true });
}

export { incrementPageViewCounter };
