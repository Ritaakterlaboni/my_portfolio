import { timingSafeEqual } from 'node:crypto';
import { getNodeEnv } from './environment.js';

const ACCESS_TOKEN_MAX_SECONDS = 60 * 60;
const REFRESH_TOKEN_MAX_SECONDS = 30 * 24 * 60 * 60;

function readDuration(value, name) {
  const match = /^(\d+)(s|m|h|d)$/.exec(String(value ?? '').trim());
  if (!match || Number(match[1]) < 1) {
    throw new Error(`${name} must be a positive duration such as 15m or 7d.`);
  }

  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[match[2]];
  return Number(match[1]) * multiplier;
}

function readBoolean(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${name} must be either true or false.`);
}

export function validateAuthConfig(env = process.env) {
  const nodeEnv = getNodeEnv(env);
  const accessSecret = env.JWT_ACCESS_SECRET?.trim();
  const refreshSecret = env.JWT_REFRESH_SECRET?.trim();

  if (
    !accessSecret ||
    Buffer.byteLength(accessSecret, 'utf8') < 32 ||
    new Set(accessSecret).size < 16
  ) {
    throw new Error('JWT_ACCESS_SECRET must be a distinct random value of at least 32 UTF-8 bytes.');
  }
  if (
    !refreshSecret ||
    Buffer.byteLength(refreshSecret, 'utf8') < 32 ||
    new Set(refreshSecret).size < 16
  ) {
    throw new Error('JWT_REFRESH_SECRET must be a distinct random value of at least 32 UTF-8 bytes.');
  }

  const accessBuffer = Buffer.from(accessSecret);
  const refreshBuffer = Buffer.from(refreshSecret);
  if (
    accessBuffer.length === refreshBuffer.length &&
    timingSafeEqual(accessBuffer, refreshBuffer)
  ) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.');
  }

  const accessExpiresInSeconds = readDuration(
    env.ACCESS_TOKEN_EXPIRES_IN ?? '15m',
    'ACCESS_TOKEN_EXPIRES_IN'
  );
  const refreshExpiresInSeconds = readDuration(
    env.REFRESH_TOKEN_EXPIRES_IN ?? '7d',
    'REFRESH_TOKEN_EXPIRES_IN'
  );

  if (accessExpiresInSeconds > ACCESS_TOKEN_MAX_SECONDS) {
    throw new Error('ACCESS_TOKEN_EXPIRES_IN must not exceed 1h.');
  }
  if (
    refreshExpiresInSeconds <= accessExpiresInSeconds ||
    refreshExpiresInSeconds > REFRESH_TOKEN_MAX_SECONDS
  ) {
    throw new Error('REFRESH_TOKEN_EXPIRES_IN must exceed the access lifetime and not exceed 30d.');
  }

  const isProduction = nodeEnv === 'production';
  const secure = readBoolean(env.COOKIE_SECURE, true, 'COOKIE_SECURE');
  const sameSite = (env.COOKIE_SAME_SITE ?? (isProduction ? 'none' : 'lax')).toLowerCase();
  if (!['lax', 'strict', 'none'].includes(sameSite)) {
    throw new Error('COOKIE_SAME_SITE must be lax, strict, or none.');
  }
  if (!secure) {
    throw new Error('COOKIE_SECURE must be true in every environment.');
  }
  if (isProduction && sameSite !== 'none') {
    throw new Error('Production cookies require COOKIE_SECURE=true and COOKIE_SAME_SITE=none.');
  }
  if (sameSite === 'none' && !secure) {
    throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
  }

  return Object.freeze({
    accessSecret,
    refreshSecret,
    accessExpiresInSeconds,
    refreshExpiresInSeconds,
    cookieSecure: secure,
    cookieSameSite: sameSite,
  });
}

export function getAuthConfig() {
  return validateAuthConfig(process.env);
}
