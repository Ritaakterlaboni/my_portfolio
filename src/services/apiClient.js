const configuredApiBaseUrl = import.meta.env?.VITE_API_BASE_URL ?? '';

const terminalAuthCodes = new Set([
  'AUTH_REQUIRED',
  'ACCESS_TOKEN_EXPIRED',
  'ACCESS_TOKEN_INVALID',
  'REFRESH_TOKEN_REQUIRED',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_INVALID',
  'REFRESH_TOKEN_REVOKED',
  'REFRESH_TOKEN_REUSED',
]);

const authEndpointPaths = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/refresh',
]);

const errorMessages = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  INVALID_INPUT: 'Check the email and password and try again.',
  LOGIN_RATE_LIMITED: 'Too many sign-in attempts. Wait a little and try again.',
  REFRESH_RATE_LIMITED: 'Session checking is temporarily rate limited. Try again shortly.',
  CSRF_REJECTED: 'The request could not be verified. Reload the page and try again.',
  INTERNAL_ERROR: 'The backend could not complete the request. Try again shortly.',
  CONTACT_RATE_LIMITED: 'Too many messages were submitted. Please wait 15 minutes before trying again.',
  INVALID_MESSAGE: 'Check the required fields and try again.',
  INVALID_QUERY: 'The message list request is invalid. Reload the page and try again.',
  INVALID_MESSAGE_ID: 'That message could not be identified. Refresh the list and try again.',
  INVALID_MESSAGE_UPDATE: 'The read status request was invalid. Try again.',
  MESSAGE_NOT_FOUND: 'That message no longer exists. Refresh the list.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
};

export class AuthApiError extends Error {
  constructor(code, message, { status = null, transient = false, terminalAuth = false } = {}) {
    super(message);
    this.name = 'AuthApiError';
    this.code = code;
    this.status = status;
    this.transient = transient;
    this.terminalAuth = terminalAuth;
  }
}

function getResponseMessage(code, status) {
  if (errorMessages[code]) return errorMessages[code];
  if (status >= 500) return 'The backend is temporarily unavailable. Try again shortly.';
  if (status === 429) return 'Too many attempts. Wait a little and try again.';
  if (terminalAuthCodes.has(code)) return 'Your administrator session is no longer active. Sign in again.';
  return 'The request could not be completed. Please try again.';
}

async function readResponseBody(response) {
  if (response.status === 204) return null;
  const contentType = response.headers?.get('content-type') ?? '';
  if (contentType.toLowerCase().includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  try {
    return await response.text();
  } catch {
    return null;
  }
}

function normalizeBaseUrl(value) {
  const baseUrl = String(value ?? '').trim();
  if (!baseUrl) {
    throw new AuthApiError(
      'API_URL_MISSING',
      'The backend URL is not configured for this frontend.',
      { transient: true }
    );
  }

  let parsed;
  try {
    parsed = new URL(baseUrl);
    // API paths are assembled by this client; configuration accepts only an origin.
    if (
      !['http:', 'https:'].includes(parsed.protocol)
      || parsed.username
      || parsed.password
      || baseUrl.includes('?')
      || baseUrl.includes('#')
      || parsed.search
      || parsed.hash
      || parsed.pathname !== '/'
    ) {
      throw new Error('invalid backend URL');
    }
  } catch {
    throw new AuthApiError(
      'API_URL_INVALID',
      'The backend URL configuration is invalid.',
      { transient: true }
    );
  }
  return parsed.origin;
}

export function createApiClient({ baseUrl = configuredApiBaseUrl, fetchImpl = globalThis.fetch } = {}) {
  const listeners = new Set();
  // One in-flight refresh is shared by all callers of this client in this tab.
  // Refresh cookies are HttpOnly; separate tabs are not coordinated here.
  let sharedRefreshPromise = null;

  function notifyTerminalAuthFailure(error) {
    if (!error?.terminalAuth) return;
    for (const listener of listeners) {
      try {
        listener(error);
      } catch {
        // Auth state listeners must not break request handling.
      }
    }
  }

  async function send(path, options = {}) {
    const normalizedBase = normalizeBaseUrl(baseUrl);

    const method = (options.method ?? 'GET').toUpperCase();
    const headers = new Headers(options.headers ?? {});
    headers.set('Accept', 'application/json');
    let body;
    if (options.body !== undefined && options.body !== null) {
      if (
        typeof options.body === 'string'
        || (typeof FormData !== 'undefined' && options.body instanceof FormData)
      ) {
        body = options.body;
      } else {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(options.body);
      }
    }

    let response;
    try {
      response = await fetchImpl(`${normalizedBase}${path}`, {
        method,
        headers,
        credentials: options.credentials ?? 'include',
        ...(body !== undefined ? { body } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
      });
    } catch {
      throw new AuthApiError(
        'NETWORK_ERROR',
        'Could not reach the backend. Check your connection and try again.',
        { transient: true }
      );
    }

    const payload = await readResponseBody(response);
    if (!response.ok) {
      const code = typeof payload?.error?.code === 'string'
        ? payload.error.code
        : `HTTP_${response.status}`;
      throw new AuthApiError(code, getResponseMessage(code, response.status), {
        status: response.status,
        transient: response.status >= 500 || response.status === 429,
        terminalAuth: terminalAuthCodes.has(code),
      });
    }
    return payload;
  }

  function refreshSession() {
    if (!sharedRefreshPromise) {
      const refreshOperation = send('/api/auth/refresh', { method: 'POST' });
      sharedRefreshPromise = refreshOperation.finally(() => {
        sharedRefreshPromise = null;
      });
    }
    return sharedRefreshPromise;
  }

  async function request(path, options = {}) {
    const method = (options.method ?? 'GET').toUpperCase();
    const isAuthEndpoint = authEndpointPaths.has(path.split('?')[0]);
    try {
      return await send(path, options);
    } catch (error) {
      if (error?.status !== 401 || isAuthEndpoint || options.retryAuth === false) throw error;

      try {
        await refreshSession();
      } catch (refreshError) {
        notifyTerminalAuthFailure(refreshError);
        throw refreshError;
      }
      try {
        return await send(path, { ...options, method });
      } catch (retryError) {
        if (retryError?.terminalAuth) notifyTerminalAuthFailure(retryError);
        throw retryError;
      }
    }
  }

  return {
    request,
    requestPublic(path, options = {}) {
      return send(path, { ...options, credentials: 'omit' });
    },
    login(email, password) {
      return request('/api/auth/login', { method: 'POST', body: { email, password } });
    },
    logout() {
      return request('/api/auth/logout', { method: 'POST' });
    },
    refreshSession,
    getCurrentAdmin() {
      return request('/api/auth/me');
    },
    subscribeAuthFailure(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const apiClient = createApiClient();
