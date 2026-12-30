import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getAuthConfig } from '../config/auth.js';

const TOKEN_ISSUER = 'my-portfolio-api';
const TOKEN_AUDIENCE = 'my-portfolio-admin';

export function createAccessToken(user) {
  const config = getAuthConfig();
  return jwt.sign({ tokenUse: 'access', role: user.role }, config.accessSecret, {
    algorithm: 'HS256',
    audience: TOKEN_AUDIENCE,
    expiresIn: config.accessExpiresInSeconds,
    issuer: TOKEN_ISSUER,
    subject: String(user._id),
  });
}

export function createRefreshToken(user, sessionId = randomUUID()) {
  const config = getAuthConfig();
  const token = jwt.sign({ tokenUse: 'refresh', sid: sessionId, jti: randomUUID() }, config.refreshSecret, {
    algorithm: 'HS256',
    audience: TOKEN_AUDIENCE,
    expiresIn: config.refreshExpiresInSeconds,
    issuer: TOKEN_ISSUER,
    subject: String(user._id),
  });
  return { token, sessionId };
}

export function verifyAccessToken(token) {
  const config = getAuthConfig();
  const payload = jwt.verify(token, config.accessSecret, {
    algorithms: ['HS256'],
    audience: TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
  });
  if (payload.tokenUse !== 'access' || !payload.sub) {
    throw new Error('Invalid access token.');
  }
  return payload;
}

export function verifyRefreshToken(token, { allowExpired = false } = {}) {
  const config = getAuthConfig();
  const payload = jwt.verify(token, config.refreshSecret, {
    algorithms: ['HS256'],
    audience: TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
    ignoreExpiration: allowExpired,
  });
  if (payload.tokenUse !== 'refresh' || !payload.sub || !payload.sid) {
    throw new Error('Invalid refresh token.');
  }
  return payload;
}

export function hashRefreshToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function hashesMatch(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function getRefreshExpiry() {
  const config = getAuthConfig();
  return new Date(Date.now() + config.refreshExpiresInSeconds * 1000);
}
