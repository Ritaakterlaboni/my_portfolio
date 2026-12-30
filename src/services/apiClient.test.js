import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import {
  createAuthOperationTracker,
  createRouteSessionInitializer,
  createSessionRestoreCache,
  getAdminLoginDestination,
  getInitializationFailureState,
  getProtectedRouteDecision,
} from '../context/authRouting.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('auth requests use credentialed cookies and expose no token storage API', async () => {
  let observedRequest;
  const client = createApiClient({
    baseUrl: 'https://api.example.test/',
    fetchImpl: async (url, options) => {
      observedRequest = { url, options };
      return jsonResponse({ success: true, data: { admin: { id: 'admin-1', role: 'admin' } } });
    },
  });

  await client.login('admin@example.test', 'a secure password');

  assert.equal(observedRequest.url, 'https://api.example.test/api/auth/login');
  assert.equal(observedRequest.options.credentials, 'include');
  assert.equal(observedRequest.options.method, 'POST');
  assert.equal(observedRequest.options.headers.get('content-type'), 'application/json');
  assert.deepEqual(JSON.parse(observedRequest.options.body), {
    email: 'admin@example.test',
    password: 'a secure password',
  });
  assert.deepEqual(Object.keys(client).sort(), [
    'getCurrentAdmin',
    'login',
    'logout',
    'refreshSession',
    'request',
    'requestPublic',
    'subscribeAuthFailure',
  ]);
});

test('public requests omit auth cookies and do not use protected-session refresh behavior', async () => {
  let observedRequest;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      observedRequest = { url, options };
      return jsonResponse({ success: true }, 202);
    },
  });

  await client.requestPublic('/api/analytics/page-view', { method: 'POST', body: { path: '/' } });
  assert.equal(observedRequest.url, 'https://api.example.test/api/analytics/page-view');
  assert.equal(observedRequest.options.credentials, 'omit');
  assert.equal(observedRequest.options.method, 'POST');
  assert.deepEqual(JSON.parse(observedRequest.options.body), { path: '/' });
});

test('session restoration calls refresh with credentials and reads the safe admin response', async () => {
  let observedRequest;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      observedRequest = { url, options };
      return jsonResponse({
        success: true,
        data: { admin: { id: 'admin-1', name: 'Admin', email: 'admin@example.test', role: 'admin' } },
      });
    },
  });

  const response = await client.refreshSession();
  assert.equal(observedRequest.url, 'https://api.example.test/api/auth/refresh');
  assert.equal(observedRequest.options.credentials, 'include');
  assert.equal(observedRequest.options.method, 'POST');
  assert.equal(response.data.admin.role, 'admin');
  assert.equal(Object.hasOwn(response.data, 'accessToken'), false);
});

test('successful logout posts with credentials and leaves cookie clearing to the backend', async () => {
  let observedRequest;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      observedRequest = { url, options };
      return jsonResponse({ success: true, message: 'Logged out.' });
    },
  });

  await client.logout();
  assert.equal(observedRequest.url, 'https://api.example.test/api/auth/logout');
  assert.equal(observedRequest.options.credentials, 'include');
  assert.equal(observedRequest.options.method, 'POST');
  assert.equal(observedRequest.options.body, undefined);
});

test('a protected 401 refreshes once and retries the original request once', async () => {
  let protectedCalls = 0;
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({ success: true, data: { admin: { id: 'admin-1', role: 'admin' } } });
      }
      protectedCalls += 1;
      if (protectedCalls === 1) {
        return jsonResponse({ success: false, error: { code: 'ACCESS_TOKEN_EXPIRED' } }, 401);
      }
      return jsonResponse({ success: true, data: { ok: true } });
    },
  });

  const result = await client.getCurrentAdmin();
  assert.equal(result.data.ok, true);
  assert.equal(protectedCalls, 2);
  assert.equal(refreshCalls, 1);
});

test('simultaneous protected failures share one refresh request', async () => {
  let protectedCalls = 0;
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return jsonResponse({ success: true, data: { admin: { id: 'admin-1', role: 'admin' } } });
      }
      protectedCalls += 1;
      if (protectedCalls <= 2) {
        return jsonResponse({ success: false, error: { code: 'ACCESS_TOKEN_EXPIRED' } }, 401);
      }
      return jsonResponse({ success: true, data: { ok: true } });
    },
  });

  const results = await Promise.all([client.getCurrentAdmin(), client.getCurrentAdmin()]);
  assert.equal(results.length, 2);
  assert.equal(protectedCalls, 4);
  assert.equal(refreshCalls, 1);
});

test('login, logout and refresh errors do not recursively start another refresh', async () => {
  let refreshCalls = 0;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      if (url.endsWith('/api/auth/refresh')) refreshCalls += 1;
      return jsonResponse({ success: false, error: { code: 'INVALID_CREDENTIALS' } }, 401);
    },
  });

  await assert.rejects(client.login('admin@example.test', 'wrong password'));
  await assert.rejects(client.logout());
  await assert.rejects(client.refreshSession());
  assert.equal(refreshCalls, 1);
});

test('terminal refresh failures notify auth state listeners and stay sanitized', async (t) => {
  const codes = [
    'REFRESH_TOKEN_REUSED',
    'REFRESH_TOKEN_REVOKED',
    'REFRESH_TOKEN_EXPIRED',
    'REFRESH_TOKEN_INVALID',
  ];

  for (const code of codes) {
    await t.test(code, async () => {
      const client = createApiClient({
        baseUrl: 'https://api.example.test',
        fetchImpl: async (url) => {
          if (url.endsWith('/api/auth/refresh')) {
            return jsonResponse({ success: false, error: { code, message: 'private details' } }, 401);
          }
          return jsonResponse({ success: false, error: { code: 'ACCESS_TOKEN_EXPIRED' } }, 401);
        },
      });
      const failures = [];
      client.subscribeAuthFailure((error) => failures.push(error));

      await assert.rejects(client.getCurrentAdmin(), (error) => {
        assert.equal(error.code, code);
        assert.equal(error.terminalAuth, true);
        assert.equal(error.message.includes('private details'), false);
        return true;
      });
      assert.equal(failures.length, 1);
      assert.equal(failures[0].code, code);
    });
  }
});

test('transient refresh failures do not notify terminal auth listeners', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => url.endsWith('/api/auth/refresh')
      ? jsonResponse({ success: false, error: { code: 'INTERNAL_ERROR' } }, 503)
      : jsonResponse({ success: false, error: { code: 'ACCESS_TOKEN_EXPIRED' } }, 401),
  });
  let notified = false;
  client.subscribeAuthFailure(() => { notified = true; });

  await assert.rejects(client.getCurrentAdmin(), (error) => {
    assert.equal(error.transient, true);
    assert.equal(error.terminalAuth, false);
    return true;
  });
  assert.equal(notified, false);
});

test('invalid backend URLs fail without making a request', async () => {
  let requests = 0;
  const client = createApiClient({
    baseUrl: 'javascript:alert(1)',
    fetchImpl: async () => {
      requests += 1;
      return jsonResponse({});
    },
  });

  await assert.rejects(client.getCurrentAdmin(), (error) => {
    assert.ok(error instanceof AuthApiError);
    assert.equal(error.code, 'API_URL_INVALID');
    return true;
  });
  assert.equal(requests, 0);
});

test('API base URLs accept local and production origins, including a trailing slash', async (t) => {
  const validOrigins = [
    ['http://localhost:5000', 'http://localhost:5000/api/health'],
    ['http://localhost:5000/', 'http://localhost:5000/api/health'],
    ['https://portfolio-api.example.test', 'https://portfolio-api.example.test/api/health'],
    ['https://portfolio-api.example.test/', 'https://portfolio-api.example.test/api/health'],
  ];

  for (const [baseUrl, expectedUrl] of validOrigins) {
    await t.test(baseUrl, async () => {
      let requestUrl;
      const client = createApiClient({
        baseUrl,
        fetchImpl: async (url) => {
          requestUrl = url;
          return jsonResponse({ success: true });
        },
      });
      await client.request('/api/health');
      assert.equal(requestUrl, expectedUrl);
    });
  }
});

test('API base URLs reject malformed URLs, query strings, fragments and paths', async (t) => {
  const invalidUrls = [
    'not a URL',
    'javascript:alert(1)',
    'https://api.example.test/?mode=admin',
    'https://api.example.test/?',
    'https://api.example.test/#section',
    'https://api.example.test/#',
    'https://api.example.test/backend',
    'https://user:password@api.example.test',
  ];

  for (const baseUrl of invalidUrls) {
    await t.test('invalid configured base URL', async () => {
      let requests = 0;
      const client = createApiClient({
        baseUrl,
        fetchImpl: async () => {
          requests += 1;
          return jsonResponse({ success: true });
        },
      });
      await assert.rejects(client.request('/api/health'), (error) => error.code === 'API_URL_INVALID');
      assert.equal(requests, 0);
    });
  }
});

test('public routes do not start session restoration', async () => {
  const requestedUrls = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      requestedUrls.push(url);
      return jsonResponse({ success: true, data: { admin: { id: 'admin-1', role: 'admin' } } });
    },
  });
  const initializeRoute = createRouteSessionInitializer(() => client.refreshSession());

  assert.equal(initializeRoute('/'), null);
  assert.equal(initializeRoute('/about'), null);
  assert.equal(initializeRoute('/projects/one'), null);
  assert.equal(requestedUrls.filter((url) => url.endsWith('/api/auth/refresh')).length, 0);
  assert.equal(requestedUrls.filter((url) => url.endsWith('/api/auth/me')).length, 0);
});

test('direct admin navigation restores once, including repeated route mounting', async () => {
  const requestedUrls = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url) => {
      requestedUrls.push(url);
      return jsonResponse({ success: true, data: { admin: { id: 'admin-1', role: 'admin' } } });
    },
  });
  const initializeRoute = createRouteSessionInitializer(() => client.refreshSession());

  const result = await initializeRoute('/admin/dashboard');
  assert.equal(result.data.admin.id, 'admin-1');
  assert.equal(initializeRoute('/admin/dashboard'), null);
  assert.deepEqual(requestedUrls, ['https://api.example.test/api/auth/refresh']);
});

test('unauthenticated admin visitors are redirected, while admins on login go to dashboard', () => {
  assert.equal(getProtectedRouteDecision({
    isLoading: true,
    authStatus: 'idle',
    user: null,
    isAdmin: false,
  }), 'loading');

  assert.equal(getProtectedRouteDecision({
    isLoading: false,
    authStatus: 'unauthenticated',
    user: null,
    isAdmin: false,
  }), 'login');

  assert.equal(getAdminLoginDestination({
    isLoading: false,
    user: { id: 'admin-1', role: 'admin' },
    isAdmin: true,
  }), '/admin/dashboard');
});

test('temporary session failure retains the unavailable and retry decision', () => {
  const failure = getInitializationFailureState(new AuthApiError(
    'NETWORK_ERROR',
    'temporary failure',
    { transient: true }
  ), null);
  assert.equal(failure.authStatus, 'unavailable');
  assert.equal(getProtectedRouteDecision({ ...failure, isLoading: false, isAdmin: false }), 'unavailable');
});

test('terminal auth failure invalidates pending login and session initialization operations', () => {
  const operations = createAuthOperationTracker();
  const pendingLogin = operations.begin();
  const pendingInitialization = operations.begin();

  operations.invalidate();

  assert.equal(operations.isCurrent(pendingLogin), false);
  assert.equal(operations.isCurrent(pendingInitialization), false);
});

test('repeated provider mounting shares one settled session restoration until an explicit retry', async () => {
  let restoreCalls = 0;
  const restoreCache = createSessionRestoreCache(async () => {
    restoreCalls += 1;
    return { success: true };
  });

  const firstMount = restoreCache.get();
  const repeatedMount = restoreCache.get();
  assert.equal(firstMount, repeatedMount);
  await firstMount;
  assert.equal(restoreCache.get(), firstMount);
  assert.equal(restoreCalls, 1);

  restoreCache.reset();
  await restoreCache.get();
  assert.equal(restoreCalls, 2);
});
