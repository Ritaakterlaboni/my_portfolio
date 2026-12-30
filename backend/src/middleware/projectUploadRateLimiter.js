import { rateLimit } from 'express-rate-limit';
import { getAuthRateLimitKey } from './authRateLimiters.js';
import ApiError from '../utils/ApiError.js';

export const PROJECT_UPLOAD_SIGNATURE_LIMIT = 30;
export const PROJECT_UPLOAD_SIGNATURE_WINDOW_MS = 15 * 60 * 1000;

export const projectUploadSignatureRateLimiter = rateLimit({
  windowMs: PROJECT_UPLOAD_SIGNATURE_WINDOW_MS,
  limit: PROJECT_UPLOAD_SIGNATURE_LIMIT,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getAuthRateLimitKey,
  handler(_request, _response, next) {
    next(new ApiError(429, 'PROJECT_UPLOAD_RATE_LIMITED', 'Too many image upload requests. Try again later.'));
  },
});
