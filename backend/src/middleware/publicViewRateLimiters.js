import { rateLimit } from 'express-rate-limit';
import { getAuthRateLimitKey } from './authRateLimiters.js';
import ApiError from '../utils/ApiError.js';

export const PUBLIC_VIEW_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const PUBLIC_PAGE_VIEW_LIMIT = 120;
export const PUBLIC_PROJECT_VIEW_LIMIT = 60;

export function createPublicViewRateLimiter({ limit, code, message }) {
  return rateLimit({
    windowMs: PUBLIC_VIEW_RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getAuthRateLimitKey,
    handler(_request, _response, next) {
      next(new ApiError(429, code, message));
    },
  });
}

export const publicPageViewRateLimiter = createPublicViewRateLimiter({
  limit: PUBLIC_PAGE_VIEW_LIMIT,
  code: 'PAGE_VIEW_RATE_LIMITED',
  message: 'Page view tracking is temporarily rate limited.',
});

export const publicProjectViewRateLimiter = createPublicViewRateLimiter({
  limit: PUBLIC_PROJECT_VIEW_LIMIT,
  code: 'PROJECT_VIEW_RATE_LIMITED',
  message: 'Project view tracking is temporarily rate limited.',
});
