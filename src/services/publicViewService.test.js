import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient } from './apiClient.js';
import {
  createPageViewTracker,
  createProjectViewTracker,
  isTrackablePublicPagePath,
  normalizePublicPagePath,
} from './publicViewService.js';

test('public route classifier includes the portfolio and blog pages but excludes admin and login', () => {
  assert.equal(isTrackablePublicPagePath('/'), true);
  assert.equal(isTrackablePublicPagePath('/blog'), true);
  assert.equal(isTrackablePublicPagePath('/blog/example-post'), true);
  assert.equal(isTrackablePublicPagePath('/admin/dashboard'), false);
  assert.equal(isTrackablePublicPagePath('/login'), false);
  assert.equal(normalizePublicPagePath('/blog/example-post/'), '/blog/example-post');
  assert.equal(normalizePublicPagePath('/blog/example-post?private=value'), '');
});

test('page tracker counts a route once through duplicate renders and counts a later revisit', async () => {
  const calls = [];
  const tracker = createPageViewTracker({
    requestPublic: async (...args) => { calls.push(args); return { success: true }; },
  });

  const first = await tracker.track('/');
  const duplicate = await tracker.track('/');
  await tracker.track('/admin/dashboard');
  await tracker.track('/blog');
  const homeAgain = await tracker.track('/');

  assert.deepEqual(first, { tracked: true });
  assert.deepEqual(duplicate, { tracked: false, reason: 'duplicate' });
  assert.deepEqual(homeAgain, { tracked: true });
  assert.deepEqual(calls.map(([path, options]) => [path, options.body.path]), [
    ['/api/analytics/page-view', '/'],
    ['/api/analytics/page-view', '/blog'],
    ['/api/analytics/page-view', '/'],
  ]);
});

test('project view tracker deduplicates the same open modal and allows a later reopening', async () => {
  const calls = [];
  const tracker = createProjectViewTracker({
    requestPublic: async (...args) => { calls.push(args); return { success: true }; },
  });

  await tracker.record('portfolio-cms');
  const duplicate = await tracker.record('portfolio-cms');
  tracker.record(null);
  await tracker.record('portfolio-cms');
  const invalid = await tracker.record('bad_slug');

  assert.deepEqual(duplicate, { tracked: false, reason: 'duplicate' });
  assert.deepEqual(invalid, { tracked: false, reason: 'invalid' });
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], '/api/projects/portfolio-cms/view');
  assert.deepEqual(calls[0][1], { method: 'POST' });
});

test('tracking uses credential-free API requests and does not expose visitor data in its body', async () => {
  let requestOptions;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (_url, options) => {
      requestOptions = options;
      return new Response(JSON.stringify({ success: true }), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  const tracker = createPageViewTracker(client);
  await tracker.track('/blog/example-post');

  assert.equal(requestOptions.credentials, 'omit');
  assert.equal(requestOptions.method, 'POST');
  assert.deepEqual(JSON.parse(requestOptions.body), { path: '/blog/example-post' });
});

test('failed public tracking requests do not throw into route rendering', async () => {
  const tracker = createPageViewTracker({
    requestPublic: async () => { throw new Error('upstream detail'); },
  });
  assert.deepEqual(await tracker.track('/'), { tracked: false, reason: 'unavailable' });
});
