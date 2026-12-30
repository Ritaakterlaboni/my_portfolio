import { getAuthConfig } from './auth.js';

export const ACCESS_COOKIE_NAME = 'portfolio_access';
export const REFRESH_COOKIE_NAME = 'portfolio_refresh';

function sharedCookieOptions() {
  const config = getAuthConfig();
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
  };
}

export function setAuthCookies(response, tokens) {
  const config = getAuthConfig();
  response.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...sharedCookieOptions(),
    path: '/',
    maxAge: config.accessExpiresInSeconds * 1000,
  });
  response.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...sharedCookieOptions(),
    path: '/api/auth',
    maxAge: config.refreshExpiresInSeconds * 1000,
  });
}

export function clearAuthCookies(response) {
  const options = sharedCookieOptions();
  response.clearCookie(ACCESS_COOKIE_NAME, { ...options, path: '/' });
  response.clearCookie(REFRESH_COOKIE_NAME, { ...options, path: '/api/auth' });
}
