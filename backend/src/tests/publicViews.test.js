import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import express from 'express';
import test from 'node:test';
import AnalyticsCounter, { PUBLIC_PAGE_VIEW_COUNTER_KEY } from '../models/AnalyticsCounter.js';
import Project from '../models/Project.js';
import { validateProjectPayload } from '../controllers/projectController.js';
import { incrementPageViewCounter, validatePublicPageViewInput } from '../controllers/publicAnalyticsController.js';
import { errorHandler } from '../middleware/errorHandler.js';
import {
  createPublicViewRateLimiter,
  PUBLIC_PAGE_VIEW_LIMIT,
  PUBLIC_PROJECT_VIEW_LIMIT,
  PUBLIC_VIEW_RATE_LIMIT_WINDOW_MS,
} from '../middleware/publicViewRateLimiters.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;

async function startServer(targetApp = app) {
  let server;
  await new Promise((resolve, reject) => {
    server = targetApp.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  return {
    server,
    origin: `http://127.0.0.1:${server.address().port}`,
    async close() { await new Promise((resolve) => server.close(resolve)); },
  };
}

test('page-view validation accepts only supported public paths and the path field', () => {
  assert.deepEqual(validatePublicPageViewInput({ path: '/' }), { path: '/' });
  assert.deepEqual(validatePublicPageViewInput({ path: '/blog/safe-public-slug' }), { path: '/blog/safe-public-slug' });
  assert.throws(() => validatePublicPageViewInput({ path: '/admin/dashboard' }), (error) => error.code === 'INVALID_PAGE_VIEW');
  assert.throws(() => validatePublicPageViewInput({ path: '/login' }), (error) => error.code === 'INVALID_PAGE_VIEW');
  assert.throws(() => validatePublicPageViewInput({ path: '/blog/a?email=private' }), (error) => error.code === 'INVALID_PAGE_VIEW');
  assert.throws(() => validatePublicPageViewInput({ path: '/', email: 'private@example.test' }), (error) => error.code === 'INVALID_PAGE_VIEW');
  assert.throws(() => validatePublicPageViewInput({ path: 5 }), (error) => error.code === 'INVALID_PAGE_VIEW');
});

test('public page-view endpoint increments one aggregate and returns no visitor data', async () => {
  const originalUpdateOne = AnalyticsCounter.updateOne;
  const calls = [];
  AnalyticsCounter.updateOne = async (...args) => { calls.push(args); return { acknowledged: true, modifiedCount: 1 }; };
  const running = await startServer();
  try {
    const response = await fetch(`${running.origin}/api/analytics/page-view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: '/blog/example-post' }),
    });
    const body = await response.json();

    assert.equal(response.status, 202);
    assert.deepEqual(body, { success: true });
    assert.deepEqual(calls, [[
      { key: PUBLIC_PAGE_VIEW_COUNTER_KEY },
      { $inc: { total: 1 } },
      { upsert: true, setDefaultsOnInsert: false },
    ]]);
  } finally {
    AnalyticsCounter.updateOne = originalUpdateOne;
    await running.close();
  }
});

test('concurrent singleton-counter upsert collision retries as an update', async () => {
  const originalUpdateOne = AnalyticsCounter.updateOne;
  const calls = [];
  AnalyticsCounter.updateOne = async (...args) => {
    calls.push(args);
    if (calls.length === 1) throw Object.assign(new Error('duplicate key'), { code: 11000 });
    return { acknowledged: true, modifiedCount: 1 };
  };
  try {
    await incrementPageViewCounter();
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0][0], { key: PUBLIC_PAGE_VIEW_COUNTER_KEY });
    assert.deepEqual(calls[1][0], { key: PUBLIC_PAGE_VIEW_COUNTER_KEY });
    assert.deepEqual(calls[1][1], { $inc: { total: 1 } });
    assert.equal(calls[1][2], undefined);
  } finally {
    AnalyticsCounter.updateOne = originalUpdateOne;
  }
});

test('published project view route increments only a published project', async () => {
  const originalFindOneAndUpdate = Project.findOneAndUpdate;
  const calls = [];
  let projectPublished = true;
  Project.findOneAndUpdate = (...args) => {
    calls.push(args);
    return { lean: async () => (projectPublished ? { _id: 'published-project' } : null) };
  };
  const running = await startServer();
  try {
    const response = await fetch(`${running.origin}/api/projects/published-project/view`, { method: 'POST' });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { success: true });
    assert.deepEqual(calls[0][0], { slug: 'published-project', status: 'published' });
    assert.deepEqual(calls[0][1], { $inc: { viewCount: 1 } });
    assert.equal(calls[0][2].timestamps, false);

    projectPublished = false;
    const missing = await fetch(`${running.origin}/api/projects/draft-project/view`, { method: 'POST' });
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'PROJECT_NOT_FOUND');
    assert.deepEqual(calls[1][0], { slug: 'draft-project', status: 'published' });

    const invalid = await fetch(`${running.origin}/api/projects/bad_slug/view`, { method: 'POST' });
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 2);
  } finally {
    Project.findOneAndUpdate = originalFindOneAndUpdate;
    await running.close();
  }
});

test('view counter schema is aggregate-only and clients cannot submit Project viewCount', () => {
  assert.equal(new Project().viewCount, 0);
  assert.ok(Project.schema.indexes().some(([fields]) => fields.status === 1 && fields.viewCount === -1));
  assert.ok(AnalyticsCounter.schema.indexes().some(([fields, options]) => fields.key === 1 && options.unique));
  assert.throws(
    () => validateProjectPayload({ viewCount: 100 }, { partial: true }),
    (error) => error.code === 'INVALID_PROJECT'
  );
});

test('public view limiter rejects requests over its configured per-client window', async () => {
  assert.equal(PUBLIC_PAGE_VIEW_LIMIT, 120);
  assert.equal(PUBLIC_PROJECT_VIEW_LIMIT, 60);
  assert.equal(PUBLIC_VIEW_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);
  const limiterApp = express();
  limiterApp.set('trust proxy', false);
  limiterApp.post('/', createPublicViewRateLimiter({
    limit: 1,
    code: 'TEST_RATE_LIMIT',
    message: 'Rate limited.',
  }), (_request, response) => response.status(202).json({ success: true }));
  limiterApp.use(errorHandler);
  const running = await startServer(limiterApp);
  try {
    const first = await fetch(`${running.origin}/`, { method: 'POST' });
    const second = await fetch(`${running.origin}/`, { method: 'POST' });
    assert.equal(first.status, 202);
    assert.equal(second.status, 429);
    assert.equal((await second.json()).error.code, 'TEST_RATE_LIMIT');
  } finally {
    await running.close();
  }
});
