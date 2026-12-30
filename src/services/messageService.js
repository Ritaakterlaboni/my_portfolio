import { apiClient } from './apiClient.js';

export function createMessageService(client = apiClient) {
  return {
    submitContactMessage({ name, email, subject, message }) {
      return client.request('/api/messages', {
        method: 'POST',
        body: { name, email, subject, message },
        retryAuth: false,
      });
    },

    getAdminMessages({ page = 1, limit = 10, isRead } = {}) {
      const query = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (typeof isRead === 'boolean') query.set('isRead', String(isRead));
      return client.request(`/api/admin/messages?${query.toString()}`);
    },

    getAdminMessageStats() {
      return client.request('/api/admin/messages/stats');
    },

    setMessageReadState(id, isRead) {
      return client.request(`/api/admin/messages/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
        body: { isRead },
      });
    },

    deleteAdminMessage(id) {
      return client.request(`/api/admin/messages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}

export const messageService = createMessageService();

export const submitContactMessage = (fields) => messageService.submitContactMessage(fields);
export const getAdminMessages = (options) => messageService.getAdminMessages(options);
export const getAdminMessageStats = () => messageService.getAdminMessageStats();
export const setMessageReadState = (id, isRead) => messageService.setMessageReadState(id, isRead);
export const deleteAdminMessage = (id) => messageService.deleteAdminMessage(id);

const messageErrorMessages = {
  CONTACT_RATE_LIMITED: 'Too many messages were submitted. Please wait 15 minutes before trying again.',
  INVALID_MESSAGE: 'Check the required fields and try again.',
  INVALID_QUERY: 'The message list request is invalid. Reload the page and try again.',
  INVALID_MESSAGE_ID: 'That message could not be identified. Refresh the list and try again.',
  INVALID_MESSAGE_UPDATE: 'The read status request was invalid. Try again.',
  MESSAGE_NOT_FOUND: 'That message no longer exists. Refresh the list.',
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  INTERNAL_ERROR: 'The message request could not be completed. Try again shortly.',
};

export function getSafeMessageError(error, fallback = 'The message request could not be completed. Try again.') {
  if (messageErrorMessages[error?.code]) return messageErrorMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'The message service is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}
