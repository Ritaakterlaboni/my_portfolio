import { rateLimit } from 'express-rate-limit';
import { getAuthRateLimitKey } from './authRateLimiters.js';
import ApiError from '../utils/ApiError.js';

export const CONTACT_SUBMISSION_LIMIT = 5;
export const CONTACT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export const contactRateLimiter = rateLimit({
  windowMs: CONTACT_RATE_LIMIT_WINDOW_MS,
  limit: CONTACT_SUBMISSION_LIMIT,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getAuthRateLimitKey,
  handler(_request, _response, next) {
    next(new ApiError(
      429,
      'CONTACT_RATE_LIMITED',
      'Too many contact submissions. Try again later.'
    ));
  },
});
