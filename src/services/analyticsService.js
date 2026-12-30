import { apiClient } from './apiClient.js';

const analyticsErrorMessages = {
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  INTERNAL_ERROR: 'Analytics could not be loaded right now. Try again shortly.',
};

export function getSafeAnalyticsError(
  error,
  fallback = 'Dashboard analytics could not be loaded. Try again.'
) {
  if (analyticsErrorMessages[error?.code]) return analyticsErrorMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'The analytics service is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}

export function createAnalyticsService(client = apiClient) {
  let inFlightOverview = null;

  return {
    getAdminAnalytics() {
      if (inFlightOverview) return inFlightOverview;

      const request = client.request('/api/admin/analytics').finally(() => {
        inFlightOverview = null;
      });
      inFlightOverview = request;
      return request;
    },
  };
}

export const analyticsService = createAnalyticsService();
export const getAdminAnalytics = () => analyticsService.getAdminAnalytics();
