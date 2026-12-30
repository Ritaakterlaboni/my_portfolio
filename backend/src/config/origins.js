import { getNodeEnv } from './environment.js';

function normalizeConfiguredOrigin(value) {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '*') return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('CLIENT_URL must contain valid HTTP or HTTPS origins.');
  }

  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('CLIENT_URL must contain origins without paths, credentials, or wildcards.');
  }
  return parsed.origin;
}

export function getAllowedOrigins(env = process.env) {
  const nodeEnv = getNodeEnv(env);
  const configured = (env.CLIENT_URL ?? '')
    .split(',')
    .map(normalizeConfiguredOrigin)
    .filter(Boolean);
  if (nodeEnv === 'production' && configured.length === 0) {
    throw new Error('CLIENT_URL must configure at least one production frontend origin.');
  }

  return new Set([
    ...(nodeEnv === 'production' ? [] : ['http://localhost:3000']),
    ...configured,
  ]);
}

export function getRequestOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function isAllowedRequestOrigin(value, env = process.env) {
  const origin = getRequestOrigin(value);
  return Boolean(origin && getAllowedOrigins(env).has(origin));
}

