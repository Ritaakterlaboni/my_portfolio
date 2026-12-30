import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

const TEST_DATABASE_MARKER = /(?:^|[_-])(?:test|testing|integration)(?:$|[_-])/i;
const MONGODB_SCHEME_PATTERN = /^(mongodb(?:\+srv)?):\/\//i;

function isValidPort(value) {
  if (!/^\d{1,5}$/.test(value)) return false;
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidHostname(hostname) {
  if (!hostname || hostname.length > 253) return false;
  if (isIP(hostname)) return true;

  const asciiHostname = domainToASCII(hostname);
  if (!asciiHostname || asciiHostname.length > 253) return false;
  return asciiHostname.split('.').every((label) => (
    label.length <= 63 && /^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label)
  ));
}

function isValidHostPort(hostPort, { srv }) {
  if (!hostPort || /[\s/@?#\\]/.test(hostPort)) return false;

  let hostname;
  let port;
  if (hostPort.startsWith('[')) {
    const closingBracket = hostPort.indexOf(']');
    if (closingBracket <= 1) return false;
    hostname = hostPort.slice(1, closingBracket);
    const remainder = hostPort.slice(closingBracket + 1);
    if (srv || isIP(hostname) !== 6) return false;
    if (remainder) {
      if (!remainder.startsWith(':') || srv) return false;
      port = remainder.slice(1);
    }
  } else {
    if (hostPort.includes('[') || hostPort.includes(']')) return false;
    const firstColon = hostPort.indexOf(':');
    const lastColon = hostPort.lastIndexOf(':');
    if (firstColon !== lastColon) return false;
    if (lastColon >= 0) {
      if (srv) return false;
      hostname = hostPort.slice(0, lastColon);
      port = hostPort.slice(lastColon + 1);
    } else {
      hostname = hostPort;
    }
    if (srv && isIP(hostname) !== 0) return false;
    if (!isValidHostname(hostname)) return false;
  }

  return port === undefined || isValidPort(port);
}

function parseMongoUriDatabase(uri) {
  if (/[%](?![a-f\d]{2})/i.test(uri) || /[\u0000-\u0020\u007f\\#]/.test(uri)) return null;

  const schemeMatch = MONGODB_SCHEME_PATTERN.exec(uri);
  if (!schemeMatch) return null;
  const scheme = schemeMatch[1].toLowerCase();
  const isSrv = scheme === 'mongodb+srv';
  const remainder = uri.slice(schemeMatch[0].length);
  const slashIndex = remainder.indexOf('/');
  if (slashIndex <= 0) return null;

  const authority = remainder.slice(0, slashIndex);
  const pathAndQuery = remainder.slice(slashIndex + 1);
  const queryIndex = pathAndQuery.indexOf('?');
  const encodedDatabaseName = queryIndex < 0
    ? pathAndQuery
    : pathAndQuery.slice(0, queryIndex);
  const query = queryIndex < 0 ? null : pathAndQuery.slice(queryIndex + 1);

  if (
    !encodedDatabaseName ||
    encodedDatabaseName.includes('/') ||
    (query !== null && (!query || query.includes('?')))
  ) return null;

  if (query !== null) {
    for (const option of query.split('&')) {
      const separator = option.indexOf('=');
      if (!option || separator <= 0 || separator === option.length - 1) return null;
      try {
        if (!decodeURIComponent(option.slice(0, separator)) || !decodeURIComponent(option.slice(separator + 1))) {
          return null;
        }
      } catch {
        return null;
      }
    }
  }

  const atIndex = authority.lastIndexOf('@');
  const hostList = atIndex < 0 ? authority : authority.slice(atIndex + 1);
  if (atIndex >= 0) {
    if (authority.indexOf('@') !== atIndex) return null;
    const userInfo = authority.slice(0, atIndex);
    const separator = userInfo.indexOf(':');
    if (separator <= 0 || separator === userInfo.length - 1 || userInfo.indexOf(':', separator + 1) >= 0) {
      return null;
    }
    try {
      if (!decodeURIComponent(userInfo.slice(0, separator)) || !decodeURIComponent(userInfo.slice(separator + 1))) {
        return null;
      }
    } catch {
      return null;
    }
  }

  const hosts = hostList.split(',');
  if (hosts.some((host) => !isValidHostPort(host, { srv: isSrv }))) return null;
  if (isSrv && hosts.length !== 1) return null;

  let databaseName;
  try {
    databaseName = decodeURIComponent(encodedDatabaseName);
  } catch {
    return null;
  }

  if (!/^[a-z\d_-]{1,63}$/i.test(databaseName)) return null;
  return databaseName;
}

/**
 * Resolve only the explicitly supplied integration-test URI. This deliberately
 * does not consult MONGODB_URI or load dotenv configuration.
 */
export function getDedicatedTestMongoUri(env = process.env) {
  const uri = typeof env.MONGODB_TEST_URI === 'string' ? env.MONGODB_TEST_URI.trim() : '';
  if (!uri) {
    throw new Error('MONGODB_TEST_URI is required for database integration tests.');
  }

  assertDedicatedTestMongoUri(uri);
  return uri;
}

export function assertDedicatedTestMongoUri(uri) {
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new Error('Refusing database access: MONGODB_TEST_URI is not configured.');
  }

  const databaseName = parseMongoUriDatabase(uri.trim());
  if (!databaseName) {
    throw new Error('Refusing database access: MONGODB_TEST_URI is not a valid MongoDB URI.');
  }
  if (!TEST_DATABASE_MARKER.test(databaseName)) {
    throw new Error('Refusing database access: MONGODB_TEST_URI must target a database explicitly named for testing.');
  }

  return databaseName;
}
