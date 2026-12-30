import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import { createAnalyticsService, getSafeAnalyticsError } from './analyticsService.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('analytics service calls GET /api/admin/analytics with credentials and returns normalized payload', async () => {
  const requests = [];
  const sample = {
    projects: { total: 6, published: 4, draft: 2 },
    blogPosts: { total: 5, published: 3, draft: 2 },
    messages: { total: 9, read: 7, unread: 2 },
    recentContent: [
      { id: 'p1', type: 'project', title: 'Portfolio CMS', status: 'published', timestamp: '2026-12-28T10:00:00.000Z' },
    ],
  };

  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true, data: sample });
    },
  });

  const response = await createAnalyticsService(client).getAdminAnalytics();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.example.test/api/admin/analytics');
  assert.equal(requests[0].options.method, 'GET');
  assert.equal(requests[0].options.credentials, 'include');
  assert.deepEqual(response.data, sample);
});

test('concurrent identical analytics requests share one API request and support 401 refresh', async () => {
  let analyticsCalls = 0;
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({ success: true, data: { admin: { id: 'a1', role: 'admin' } } });
      }
      analyticsCalls += 1;
      if (analyticsCalls === 1) {
        return jsonResponse({ success: false, error: { code: 'ACCESS_TOKEN_EXPIRED' } }, 401);
      }
      return jsonResponse({
        success: true,
        data: {
          projects: { total: 0, published: 0, draft: 0 },
          blogPosts: { total: 0, published: 0, draft: 0 },
          messages: { total: 0, read: 0, unread: 0 },
          recentContent: [],
        },
      });
    },
  });

  const service = createAnalyticsService(client);
  const [first, second] = await Promise.all([
    service.getAdminAnalytics(),
    service.getAdminAnalytics(),
  ]);

  assert.equal(first, second);
  assert.equal(analyticsCalls, 2);
  assert.equal(refreshCalls, 1);
});

test('analytics errors never expose internal backend details', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'sensitive mongo stack leaked' },
    }, 500),
  });

  await assert.rejects(createAnalyticsService(client).getAdminAnalytics(), (error) => {
    const message = getSafeAnalyticsError(error);
    assert.match(message, /try again/i);
    assert.equal(message.includes('sensitive mongo stack'), false);
    return true;
  });

  assert.match(
    getSafeAnalyticsError(new AuthApiError('AUTH_REQUIRED', 'raw session details')),
    /sign in again/i
  );
  assert.match(
    getSafeAnalyticsError(new AuthApiError('NETWORK_ERROR', 'ECONNREFUSED', { transient: true })),
    /temporarily unavailable/i
  );
});
