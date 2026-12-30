import { rateLimit } from 'express-rate-limit';
import { getAuthRateLimitKey } from './authRateLimiters.js';
import ApiError from '../utils/ApiError.js';

export const BLOG_UPLOAD_SIGNATURE_LIMIT = 30;
export const BLOG_UPLOAD_SIGNATURE_WINDOW_MS = 15 * 60 * 1000;
export const BLOG_VIEW_LIMIT = 60;
export const BLOG_VIEW_WINDOW_MS = 15 * 60 * 1000;

function limiter(limit, windowMs, code, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getAuthRateLimitKey,
    handler(_request, _response, next) {
      next(new ApiError(429, code, message));
    },
  });
}

export const blogUploadSignatureRateLimiter = limiter(
  BLOG_UPLOAD_SIGNATURE_LIMIT,
  BLOG_UPLOAD_SIGNATURE_WINDOW_MS,
  'BLOG_UPLOAD_RATE_LIMITED',
  'Too many blog image upload requests. Try again later.'
);

export const blogViewRateLimiter = limiter(
  BLOG_VIEW_LIMIT,
  BLOG_VIEW_WINDOW_MS,
  'BLOG_VIEW_RATE_LIMITED',
  'Too many blog view requests. Try again later.'
);
