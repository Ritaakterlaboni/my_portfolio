import { assertIntegrationTestDnsConfigured } from './testDnsSetup.js';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { validateAuthConfig } from '../config/auth.js';
import { getAllowedOrigins } from '../config/origins.js';
import { getNodeEnv } from '../config/environment.js';
import {
  getAuthRateLimitKey,
  LOGIN_RATE_LIMIT,
  loginRateLimiter,
  REFRESH_RATE_LIMIT,
  refreshRateLimiter,
} from '../middleware/authRateLimiters.js';
import {
  assertDedicatedTestDatabaseName,
  cleanDedicatedTestDatabase,
} from './testDatabaseCleanup.js';
import { getDedicatedTestMongoUri } from './testDatabaseConfig.js';

assertIntegrationTestDnsConfigured();
const testUri = getDedicatedTestMongoUri();
process.env.NODE_ENV = 'development';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'none';

const testDatabaseName = `p3_${randomUUID().replaceAll('-', '')}`;
const temporaryEmail = `phase3-${randomUUID()}@example.test`;
const testPassword = `T-${randomBytes(24).toString('base64url')}`;
let testServer;
let User;
let admin;
let serverOrigin;
let testSocketAddress;
let testDatabaseReady = false;

function cookiePair(headers, name) {
  const cookieHeaders = headers.getSetCookie?.() ?? [headers.get('set-cookie') ?? ''];
  for (const header of cookieHeaders) {
    const match = new RegExp(`(?:^|,\\s*)${name}=([^;,]*)`).exec(header);
    if (match) return `${name}=${match[1]}`;
  }
  return null;
}

function cookieAttribute(headers, name, attribute) {
  const cookieHeaders = headers.getSetCookie?.() ?? [headers.get('set-cookie') ?? ''];
  const header = cookieHeaders.find((value) => value.startsWith(`${name}=`));
  return header?.toLowerCase().includes(attribute.toLowerCase()) ?? false;
}

function cookieIsExpired(headers, name) {
  const cookieHeaders = headers.getSetCookie?.() ?? [headers.get('set-cookie') ?? ''];
  const header = cookieHeaders.find((value) => value.startsWith(`${name}=`));
  const expiresValue = header?.match(/(?:^|;)\s*expires=([^;]+)/i)?.[1];
  return Boolean(expiresValue && Date.parse(expiresValue) <= Date.now());
}

function assertAuthCookiesCleared(response) {
  for (const [name, path] of [
    ['portfolio_access', 'path=/'],
    ['portfolio_refresh', 'path=/api/auth'],
  ]) {
    assert.ok(cookiePair(response.headers, name));
    assert.equal(cookieAttribute(response.headers, name, 'httponly'), true);
    assert.equal(cookieAttribute(response.headers, name, 'secure'), true);
    assert.equal(cookieAttribute(response.headers, name, 'samesite=none'), true);
    assert.equal(cookieAttribute(response.headers, name, path), true);
    assert.equal(cookieIsExpired(response.headers, name), true);
  }
}

async function request(path, { method = 'GET', body, cookies = [], origin = 'http://localhost:3000' } = {}) {
  const headers = {};
  if (origin !== null) headers.Origin = origin;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookies.length) headers.Cookie = cookies.join('; ');
  const response = await fetch(`${serverOrigin}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const responseBody = await response.json();
  return { response, body: responseBody };
}

function signedAccessToken(expiresIn, role = 'admin') {
  return jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    audience: 'my-portfolio-admin',
    expiresIn,
    issuer: 'my-portfolio-api',
    subject: String(admin._id),
  });
}

function signedRefreshToken(expiresIn) {
  return jwt.sign({ tokenUse: 'refresh', sid: randomUUID() }, process.env.JWT_REFRESH_SECRET, {
    algorithm: 'HS256',
    audience: 'my-portfolio-admin',
    expiresIn,
    issuer: 'my-portfolio-api',
    subject: String(admin._id),
  });
}

test('Phase 3 auth configuration, Atlas models, and HTTP flows', async (t) => {
  assert.doesNotThrow(() => validateAuthConfig());

  await t.test('rejects short or shared signing secrets and unsafe production cookies', () => {
    const accessSecret = randomBytes(48).toString('base64url');
    const refreshSecret = randomBytes(48).toString('base64url');
    const valid = {
      JWT_ACCESS_SECRET: accessSecret,
      JWT_REFRESH_SECRET: refreshSecret,
      ACCESS_TOKEN_EXPIRES_IN: '15m',
      REFRESH_TOKEN_EXPIRES_IN: '7d',
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
    };
    assert.doesNotThrow(() => validateAuthConfig(valid));
    assert.throws(() => validateAuthConfig({ ...valid, JWT_ACCESS_SECRET: 'short' }));
    assert.throws(() => validateAuthConfig({ ...valid, JWT_ACCESS_SECRET: 'a'.repeat(48) }));
    assert.throws(() => validateAuthConfig({ ...valid, JWT_REFRESH_SECRET: accessSecret }));
    assert.throws(() => validateAuthConfig({ ...valid, COOKIE_SECURE: 'false' }));
    assert.throws(() => validateAuthConfig({ ...valid, COOKIE_SAME_SITE: 'lax' }));
  });

  await t.test('rejects unsupported or incorrectly capitalized NODE_ENV values', () => {
    for (const value of ['Production', 'Development', 'prod', '']) {
      assert.throws(() => getNodeEnv({ NODE_ENV: value }));
      assert.throws(() => validateAuthConfig({ NODE_ENV: value }));
      assert.throws(() => getAllowedOrigins({ NODE_ENV: value, CLIENT_URL: 'https://portfolio.example' }));
    }
    assert.equal(getNodeEnv({ NODE_ENV: 'development' }), 'development');
    assert.equal(getNodeEnv({ NODE_ENV: 'test' }), 'test');
    assert.equal(getNodeEnv({ NODE_ENV: 'production' }), 'production');
    assert.throws(() => getNodeEnv({}));
    assert.throws(() => getAllowedOrigins({ CLIENT_URL: 'http://localhost:3000' }));
  });

  await t.test('allows only explicitly configured production origins and normalizes trailing slash', () => {
    const allowed = getAllowedOrigins({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://portfolio.example.vercel.app/,https://admin.example.vercel.app',
    });
    assert.deepEqual([...allowed].sort(), [
      'https://admin.example.vercel.app',
      'https://portfolio.example.vercel.app',
    ]);
    assert.equal(allowed.has('http://localhost:3000'), false);
    assert.equal(allowed.has('https://untrusted.example'), false);
  });

  await t.test('guards test database cleanup and does not trust spoofed forwarded IP headers', async () => {
    assert.equal(assertDedicatedTestDatabaseName(testDatabaseName), testDatabaseName);
    assert.throws(() => assertDedicatedTestDatabaseName(`p3_${'a'.repeat(32)}`));
    let createConnectionCalled = false;
    const fakeMongoose = {
      connection: {},
      createConnection() {
        createConnectionCalled = true;
        throw new Error('Must not connect for an invalid database name.');
      },
    };
    await assert.rejects(
      cleanDedicatedTestDatabase('my_portfolio', 'mongodb://unused.invalid', fakeMongoose),
      /generated UUID-scoped integration test database/
    );
    assert.equal(createConnectionCalled, false);

    let dropCalled = false;
    const unverifiedConnection = {
      readyState: 1,
      name: 'my_portfolio',
      db: { databaseName: 'my_portfolio' },
      asPromise: async () => {},
      dropDatabase: async () => { dropCalled = true; },
      close: async () => { unverifiedConnection.readyState = 0; },
    };
    await assert.rejects(
      cleanDedicatedTestDatabase(testDatabaseName, 'mongodb://unused.invalid/portfolio_test', {
        connection: {},
        createConnection: () => unverifiedConnection,
      }),
      /could not be verified/
    );
    assert.equal(dropCalled, false);

    const forwarded = {
      socket: { remoteAddress: '10.0.0.8' },
      get(name) {
        return name === 'cf-connecting-ip' ? '203.0.113.40' : '198.51.100.99';
      },
    };
    assert.equal(
      getAuthRateLimitKey(forwarded, 'production'),
      getAuthRateLimitKey({ socket: { remoteAddress: '203.0.113.40' } }, 'test')
    );
    assert.equal(
      getAuthRateLimitKey(forwarded, 'development'),
      getAuthRateLimitKey({ socket: { remoteAddress: '10.0.0.8' } }, 'test')
    );
  });

  const { default: Message } = await import('../models/Message.js');
  User = (await import('../models/User.js')).default;
  const { provisionAdmin } = await import('../services/adminBootstrap.js');
  const app = (await import('../app.js')).default;

  try {
    try {
      await mongoose.connect(testUri, {
        dbName: testDatabaseName,
        serverSelectionTimeoutMS: 10_000,
      });
    } catch (error) {
      const errorName = /^[A-Za-z0-9_]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
      const errorCode = /^[A-Z0-9_]{1,40}$/.test(error?.code ?? '') ? `, code ${error.code}` : '';
      throw new Error(`Dedicated integration test database connection failed (${errorName}${errorCode}).`);
    }
    assert.equal(mongoose.connection.name, testDatabaseName);
    assert.equal(mongoose.connection.db?.databaseName, testDatabaseName);
    testDatabaseReady = true;
    await Promise.all([User.init(), Message.init()]);

    await t.test('initializes the expected unique user and message indexes in an isolated Atlas database', async () => {
      const userIndexes = await User.collection.indexes();
      const messageIndexes = await Message.collection.indexes();
      assert.ok(userIndexes.some((index) => index.key.email === 1 && index.unique === true));
      assert.ok(userIndexes.some((index) => index.key.role === 1 && index.unique === true));
      assert.ok(messageIndexes.some((index) => index.key.createdAt === -1));
    });

    await t.test('provisions only one admin and hashes the test password', async () => {
      const profile = await provisionAdmin({
        name: 'Phase Three Test Admin',
        email: temporaryEmail,
        password: testPassword,
      });
      assert.equal(profile.role, 'admin');
      assert.equal(await User.countDocuments({ role: 'admin' }), 1);
      admin = await User.findOne({ email: temporaryEmail }).select('+passwordHash');
      assert.ok(admin.passwordHash);
      assert.notEqual(admin.passwordHash, testPassword);
      assert.match(admin.passwordHash, /^\$2[aby]\$/);
      assert.equal((await User.findById(admin._id)).passwordHash, undefined);
      await assert.rejects(
        provisionAdmin({ name: 'Second Admin', email: `second-${temporaryEmail}`, password: testPassword }),
        { code: 'ADMIN_ALREADY_EXISTS' }
      );
      assert.equal(await User.countDocuments({ role: 'admin' }), 1);
    });

    await new Promise((resolve, reject) => {
      testServer = app.listen(0, '127.0.0.1', resolve);
      testServer.once('error', reject);
    });
    assert.equal(app.get('trust proxy'), false);
    testServer.on('connection', (socket) => { testSocketAddress = socket.remoteAddress; });
    serverOrigin = `http://127.0.0.1:${testServer.address().port}`;

    await t.test('health endpoint works and unknown CORS origins receive no permission', async () => {
      const health = await request('/api/health');
      assert.equal(health.response.status, 200);
      assert.equal(health.body.success, true);
      assert.equal(health.response.headers.get('access-control-allow-origin'), 'http://localhost:3000');
      assert.equal(health.response.headers.get('access-control-allow-credentials'), 'true');
      const unknown = await fetch(`${serverOrigin}/api/health`, { headers: { Origin: 'https://unknown.invalid' } });
      assert.equal(unknown.status, 200);
      assert.equal(unknown.headers.get('access-control-allow-origin'), null);
      const noOrigin = await fetch(`${serverOrigin}/api/health`);
      assert.equal(noOrigin.status, 200);
      assert.equal(noOrigin.headers.get('access-control-allow-origin'), null);
    });

    await t.test('blocks CSRF requests without a trusted Origin or Referer', async () => {
      const noOrigin = await request('/api/auth/login', { method: 'POST', origin: null, body: {} });
      const unknownOrigin = await request('/api/auth/logout', {
        method: 'POST',
        origin: 'https://unknown.invalid',
      });
      assert.equal(noOrigin.response.status, 403);
      assert.equal(unknownOrigin.response.status, 403);
    });

    await t.test('rejects missing fields and malformed login input', async () => {
      const missing = await request('/api/auth/login', { method: 'POST', body: {} });
      const malformed = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'not-an-email', password: 'anything' },
      });
      assert.equal(missing.response.status, 400);
      assert.equal(malformed.response.status, 400);
    });

    await t.test('rejects incorrect passwords and unknown emails without account disclosure', async () => {
      const wrongPassword = await request('/api/auth/login', {
        method: 'POST',
        body: { email: temporaryEmail, password: 'incorrect-password' },
      });
      const unknownEmail = await request('/api/auth/login', {
        method: 'POST',
        body: { email: `unknown-${temporaryEmail}`, password: testPassword },
      });
      assert.equal(wrongPassword.response.status, 401);
      assert.equal(unknownEmail.response.status, 401);
      assert.equal(wrongPassword.body.error.code, unknownEmail.body.error.code);
    });

    let accessCookie;
    let refreshCookie;
    await t.test('logs in successfully with secure HttpOnly cookies and safe response DTO', async () => {
      await User.updateOne(
        { _id: admin._id },
        {
          $push: {
            refreshSessions: {
              sessionId: randomUUID(),
              tokenHash: '0'.repeat(64),
              expiresAt: new Date(Date.now() - 60_000),
              createdAt: new Date(Date.now() - 120_000),
            },
          },
        }
      );
      const result = await request('/api/auth/login', {
        method: 'POST',
        body: { email: temporaryEmail.toUpperCase(), password: testPassword },
      });
      assert.equal(result.response.status, 200);
      assert.equal(result.body.data.admin.email, temporaryEmail);
      assert.equal(JSON.stringify(result.body).includes('passwordHash'), false);
      accessCookie = cookiePair(result.response.headers, 'portfolio_access');
      refreshCookie = cookiePair(result.response.headers, 'portfolio_refresh');
      assert.ok(accessCookie);
      assert.ok(refreshCookie);
      assert.equal(JSON.stringify(result.body).includes(refreshCookie.slice('portfolio_refresh='.length)), false);
      const persistedUser = await User.findById(admin._id).select('+refreshSessions');
      assert.equal(persistedUser.refreshSessions.length, 1);
      assert.match(persistedUser.refreshSessions[0].tokenHash, /^[a-f\d]{64}$/i);
      assert.notEqual(
        persistedUser.refreshSessions[0].tokenHash,
        refreshCookie.slice('portfolio_refresh='.length)
      );
      for (const name of ['portfolio_access', 'portfolio_refresh']) {
        assert.equal(cookieAttribute(result.response.headers, name, 'httponly'), true);
        assert.equal(cookieAttribute(result.response.headers, name, 'secure'), true);
        assert.equal(cookieAttribute(result.response.headers, name, 'samesite=none'), true);
      }
      assert.equal(cookieAttribute(result.response.headers, 'portfolio_access', 'path=/'), true);
      assert.equal(cookieAttribute(result.response.headers, 'portfolio_refresh', 'path=/api/auth'), true);
    });

    await t.test('clears both cookies for an invalid refresh token', async () => {
      const invalid = await request('/api/auth/refresh', {
        method: 'POST',
        cookies: ['portfolio_refresh=not-a-valid-token'],
      });
      assert.equal(invalid.response.status, 401);
      assert.equal(invalid.body.error.code, 'REFRESH_TOKEN_INVALID');
      assertAuthCookiesCleared(invalid.response);
    });

    await t.test('protects /me against missing, invalid, and expired access tokens', async () => {
      const missing = await request('/api/auth/me');
      const invalid = await request('/api/auth/me', { cookies: ['portfolio_access=invalid'] });
      const expired = await request('/api/auth/me', {
        cookies: [`portfolio_access=${signedAccessToken(-1)}`],
      });
      assert.equal(missing.response.status, 401);
      assert.equal(invalid.response.status, 401);
      assert.equal(expired.body.error.code, 'ACCESS_TOKEN_EXPIRED');
    });

    await t.test('requires the admin role after access-token verification', async () => {
      const nonAdmin = await request('/api/auth/me', {
        cookies: [`portfolio_access=${signedAccessToken('5m', 'user')}`],
      });
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(nonAdmin.body.error.code, 'ADMIN_REQUIRED');
    });

    await t.test('returns a safe admin profile for a valid access token', async () => {
      const me = await request('/api/auth/me', { cookies: [accessCookie] });
      assert.equal(me.response.status, 200);
      assert.equal(me.body.data.admin.email, temporaryEmail);
      assert.equal(JSON.stringify(me.body).includes('passwordHash'), false);
      assert.equal(JSON.stringify(me.body).includes('refreshSessions'), false);
    });

    await t.test('rotates refresh tokens, rejects reuse, and revokes the session family', async () => {
      const rotated = await request('/api/auth/refresh', { method: 'POST', cookies: [refreshCookie] });
      assert.equal(rotated.response.status, 200);
      const rotatedRefreshCookie = cookiePair(rotated.response.headers, 'portfolio_refresh');
      assert.ok(rotatedRefreshCookie);

      const replay = await request('/api/auth/refresh', { method: 'POST', cookies: [refreshCookie] });
      assert.equal(replay.response.status, 401);
      assert.equal(replay.body.error.code, 'REFRESH_TOKEN_REUSED');
      assertAuthCookiesCleared(replay.response);
      const revokedRotated = await request('/api/auth/refresh', {
        method: 'POST',
        cookies: [rotatedRefreshCookie],
      });
      assert.equal(revokedRotated.response.status, 401);
      assert.equal(revokedRotated.body.error.code, 'REFRESH_TOKEN_REVOKED');
      assertAuthCookiesCleared(revokedRotated.response);
    });

    await t.test('rejects an expired refresh token', async () => {
      const expired = await request('/api/auth/refresh', {
        method: 'POST',
        cookies: [`portfolio_refresh=${signedRefreshToken(-1)}`],
      });
      assert.equal(expired.response.status, 401);
      assert.equal(expired.body.error.code, 'REFRESH_TOKEN_EXPIRED');
      assertAuthCookiesCleared(expired.response);
    });

    await t.test('does not clear cookies for transient database errors', async () => {
      const originalFindOne = User.findOne;
      User.findOne = () => ({
        select: async () => {
          throw Object.assign(new Error('sensitive database detail'), { name: 'TemporaryDatabaseError' });
        },
      });
      try {
        const transient = await request('/api/auth/refresh', {
          method: 'POST',
          cookies: [`portfolio_refresh=${signedRefreshToken('5m')}`],
        });
        assert.equal(transient.response.status, 500);
        assert.equal(transient.response.headers.get('set-cookie'), null);
      } finally {
        User.findOne = originalFindOne;
      }
    });

    await t.test('logs out, clears matching cookies, and revokes the refresh session', async () => {
      const freshLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { email: temporaryEmail, password: testPassword },
      });
      const freshRefresh = cookiePair(freshLogin.response.headers, 'portfolio_refresh');
      const logout = await request('/api/auth/logout', {
        method: 'POST',
        cookies: [cookiePair(freshLogin.response.headers, 'portfolio_access'), freshRefresh],
      });
      assert.equal(logout.response.status, 200);
      assert.ok(cookieAttribute(logout.response.headers, 'portfolio_access', 'path=/'));
      assert.ok(cookieAttribute(logout.response.headers, 'portfolio_refresh', 'path=/api/auth'));
      const afterLogout = await request('/api/auth/refresh', { method: 'POST', cookies: [freshRefresh] });
      assert.equal(afterLogout.response.status, 401);
      assert.equal(afterLogout.body.error.code, 'REFRESH_TOKEN_REVOKED');
      assertAuthCookiesCleared(afterLogout.response);
    });

    await t.test('enforces a strict login attempt limit without limiting health', async () => {
      const clientKey = getAuthRateLimitKey({ socket: { remoteAddress: testSocketAddress } }, 'development');
      loginRateLimiter.resetKey(clientKey);
      for (let attempt = 0; attempt < LOGIN_RATE_LIMIT; attempt += 1) {
        const result = await request('/api/auth/login', {
          method: 'POST',
          body: { email: 'bad-input', password: 'wrong' },
        });
        assert.equal(result.response.status, 400);
      }
      const limited = await request('/api/auth/login', {
        method: 'POST',
        body: { email: 'bad-input', password: 'wrong' },
      });
      assert.equal(limited.response.status, 429);
      assert.equal(limited.body.error.code, 'LOGIN_RATE_LIMITED');
      assert.equal((await request('/api/health')).response.status, 200);
      loginRateLimiter.resetKey(clientKey);
    });

    await t.test('enforces a separate refresh attempt limit', async () => {
      const clientKey = getAuthRateLimitKey({ socket: { remoteAddress: testSocketAddress } }, 'development');
      refreshRateLimiter.resetKey(clientKey);
      for (let attempt = 0; attempt < REFRESH_RATE_LIMIT; attempt += 1) {
        const result = await request('/api/auth/refresh', { method: 'POST' });
        assert.equal(result.response.status, 401);
      }
      const limited = await request('/api/auth/refresh', { method: 'POST' });
      assert.equal(limited.response.status, 429);
      assert.equal(limited.body.error.code, 'REFRESH_RATE_LIMITED');
      refreshRateLimiter.resetKey(clientKey);
    });
  } catch (error) {
    console.error(
      `Phase 3 integration setup failed (${error?.name ?? 'Error'}${error?.code ? `, code ${error.code}` : ''}).`
    );
    throw error;
  } finally {
    if (testServer) {
      await new Promise((resolve) => testServer.close(resolve));
      testServer = undefined;
    }
    try {
      if (testDatabaseReady) {
        if (
          mongoose.connection.readyState !== 1 ||
          mongoose.connection.name !== testDatabaseName ||
          mongoose.connection.db?.databaseName !== testDatabaseName
        ) {
          throw new Error('Refusing cleanup: the active test database connection could not be verified.');
        }
        const cleanup = await cleanDedicatedTestDatabase(testDatabaseName, testUri);
        console.info(
          `Dedicated integration test documents cleared (${cleanup.deletedDocuments} removed from ${cleanup.collections} collections).`
        );
      }
    } catch {
      console.error('Dedicated integration test data cleanup failed; records may remain in its isolated database.');
      throw new Error('Dedicated integration test data cleanup did not complete.');
    } finally {
      await mongoose.disconnect();
    }
  }
});

after(() => {
  delete process.env.JWT_ACCESS_SECRET;
  delete process.env.JWT_REFRESH_SECRET;
  delete process.env.ADMIN_PASSWORD;
});
