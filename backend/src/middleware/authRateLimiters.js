import { isIP } from 'node:net';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import ApiError from '../utils/ApiError.js';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_RATE_LIMIT = 8;
export const REFRESH_RATE_LIMIT = 30;

function headerValue(request, name) {
  return request.get?.(name) ?? request.headers?.[name];
}

export function getAuthRateLimitKey(request, nodeEnv = process.env.NODE_ENV) {
  // Render's public edge supplies this Cloudflare-controlled address. Do not
  // trust X-Forwarded-For or enable broad Express proxy trust for rate limits.
  const edgeAddress = nodeEnv === 'production'
    ? String(headerValue(request, 'cf-connecting-ip') ?? '').trim()
    : '';
  const socketAddress = String(request.socket?.remoteAddress ?? '').trim();
  const address = isIP(edgeAddress) ? edgeAddress : socketAddress;

  return isIP(address) ? ipKeyGenerator(address) : 'unknown-client';
}

function createAuthRateLimiter(limit, code, message) {
  return rateLimit({
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getAuthRateLimitKey,
    handler(_request, _response, next) {
      next(new ApiError(429, code, message));
    },
  });
}

export const loginRateLimiter = createAuthRateLimiter(
  LOGIN_RATE_LIMIT,
  'LOGIN_RATE_LIMITED',
  'Too many login attempts. Try again later.'
);

export const refreshRateLimiter = createAuthRateLimiter(
  REFRESH_RATE_LIMIT,
  'REFRESH_RATE_LIMITED',
  'Too many refresh attempts. Try again later.'
);
