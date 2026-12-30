import { apiClient } from './apiClient';

const authErrorMessages = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  INVALID_INPUT: 'Check the email and password and try again.',
  LOGIN_RATE_LIMITED: 'Too many sign-in attempts. Wait a little and try again.',
  REFRESH_RATE_LIMITED: 'Session checking is temporarily rate limited. Try again shortly.',
  CSRF_REJECTED: 'The request could not be verified. Reload the page and try again.',
  NETWORK_ERROR: 'Could not reach the backend. Check your connection and try again.',
  API_URL_MISSING: 'The backend URL is not configured for this frontend.',
  API_URL_INVALID: 'The backend URL configuration is invalid.',
  ADMIN_REQUIRED: 'This account does not have administrator access.',
};

export function getAuthErrorMessage(error, action = 'sign in') {
  if (authErrorMessages[error?.code]) return authErrorMessages[error.code];
  if (error?.transient) return 'The authentication service is temporarily unavailable. Try again shortly.';
  return `Unable to ${action}. Please try again.`;
}

export function signInAdmin(email, password) {
  return apiClient.login(email, password);
}

export function signOutUser() {
  return apiClient.logout();
}

export function refreshAdminSession() {
  return apiClient.refreshSession();
}

export function getCurrentAdmin() {
  return apiClient.getCurrentAdmin();
}

export function subscribeToAuthFailures(listener) {
  return apiClient.subscribeAuthFailure(listener);
}
