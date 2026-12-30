import assert from 'node:assert/strict';
import test from 'node:test';
import { AuthApiError, createApiClient } from './apiClient.js';
import { createMessageService, getSafeMessageError } from './messageService.js';
import {
  applyContactSubmissionOutcome,
  applyMessageActionError,
  clampMessagePage,
  createSubmissionGate,
  createLatestRequestSequence,
  dismissMessageActionError,
  getMessagePageView,
  getMessagePaginationState,
  getNextMessageReadState,
  runContactSubmission,
} from './messageUiState.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('contact submission sends only the four allowed fields with cookie credentials', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true });
    },
  });
  const service = createMessageService(client);

  await service.submitContactMessage({
    name: 'Ada', email: 'ada@example.test', subject: 'Inquiry', message: 'Hello', isRead: true, createdAt: 'ignored',
  });

  assert.equal(request.url, 'https://api.example.test/api/messages');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.credentials, 'include');
  assert.deepEqual(JSON.parse(request.options.body), {
    name: 'Ada', email: 'ada@example.test', subject: 'Inquiry', message: 'Hello',
  });
});

test('a contact POST 401 is sent once without an auth refresh or retry', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: false, error: { code: 'AUTH_REQUIRED' } }, 401);
    },
  });

  await assert.rejects(createMessageService(client).submitContactMessage({
    name: 'Ada', email: 'ada@example.test', subject: 'Inquiry', message: 'Hello there.',
  }));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.example.test/api/messages');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests.some(({ url }) => url.endsWith('/api/auth/refresh')), false);
});

test('admin message service builds pagination/filter requests and read-state patches', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return jsonResponse({ success: true, data: {} });
    },
  });
  const service = createMessageService(client);

  await service.getAdminMessages({ page: 3, limit: 8, isRead: false });
  await service.getAdminMessageStats();
  await service.setMessageReadState('message-id', true);

  assert.equal(requests[0].url, 'https://api.example.test/api/admin/messages?page=3&limit=8&isRead=false');
  assert.equal(requests[0].options.credentials, 'include');
  assert.equal(requests[1].url, 'https://api.example.test/api/admin/messages/stats');
  assert.equal(requests[2].url, 'https://api.example.test/api/admin/messages/message-id/read');
  assert.equal(requests[2].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[2].options.body), { isRead: true });
});

test('admin message deletion uses the authenticated DELETE endpoint with credentials', async () => {
  let request;
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return jsonResponse({ success: true, data: { id: 'message-id' } });
    },
  });

  await createMessageService(client).deleteAdminMessage('message id');

  assert.equal(request.url, 'https://api.example.test/api/admin/messages/message%20id');
  assert.equal(request.options.method, 'DELETE');
  assert.equal(request.options.credentials, 'include');
  assert.equal(request.options.body, undefined);
});

test('admin message deletion reports safe API errors', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test',
    fetchImpl: async () => jsonResponse({
      success: false,
      error: { code: 'MESSAGE_NOT_FOUND', message: 'private database detail' },
    }, 404),
  });

  await assert.rejects(
    createMessageService(client).deleteAdminMessage('message-id'),
    (error) => {
      assert.equal(error.code, 'MESSAGE_NOT_FOUND');
      assert.match(getSafeMessageError(error), /no longer exists/i);
      assert.equal(getSafeMessageError(error).includes('private database detail'), false);
      return true;
    }
  );
});

test('contact submission reports success and clears only on successful response', async () => {
  const fields = { name: 'Ada', email: 'ada@example.test', subject: 'Inquiry', message: 'Hello there.' };
  let sentFields;
  const outcome = await runContactSubmission(fields, async (payload) => {
    sentFields = payload;
    return { success: true };
  });
  assert.deepEqual(sentFields, fields);
  assert.deepEqual(outcome, { status: 'success' });
  assert.deepEqual(applyContactSubmissionOutcome(fields, outcome), {
    formData: { name: '', email: '', subject: '', message: '' },
    submitStatus: 'success',
    submitError: '',
  });
});

test('contact submission reports safe rate-limit and network failures without clearing fields', async () => {
  const fields = { name: 'Ada', email: 'ada@example.test', subject: 'Inquiry', message: 'Hello there.' };
  const limited = await runContactSubmission(fields, async () => {
    throw new AuthApiError('CONTACT_RATE_LIMITED', 'server detail', { status: 429 });
  });
  assert.equal(limited.status, 'error');
  assert.match(limited.message, /wait 15 minutes/i);
  assert.deepEqual(applyContactSubmissionOutcome(fields, limited), {
    formData: fields,
    submitStatus: 'error',
    submitError: limited.message,
  });

  const failure = await runContactSubmission(fields, async () => {
    throw new AuthApiError('NETWORK_ERROR', 'Could not reach the backend.', { transient: true });
  });
  assert.equal(failure.status, 'error');
  assert.match(failure.message, /temporarily unavailable/i);
});

test('submission gate ignores a duplicate while the original request is pending', async () => {
  const gate = createSubmissionGate();
  let finish;
  let calls = 0;
  const first = gate.run(() => {
    calls += 1;
    return new Promise((resolve) => { finish = resolve; });
  });
  const duplicate = await gate.run(async () => {
    calls += 1;
  });

  assert.equal(duplicate.started, false);
  assert.equal(gate.isPending(), true);
  assert.equal(calls, 1);
  finish('done');
  assert.deepEqual(await first, { started: true, value: 'done' });
  assert.equal(gate.isPending(), false);
});

test('admin messages expose loading, error, empty, and list states', () => {
  assert.equal(getMessagePageView({ isLoading: true, error: '', messages: [] }), 'loading');
  assert.equal(getMessagePageView({ isLoading: false, error: '', messages: [] }), 'empty');
  assert.equal(getMessagePageView({ isLoading: false, error: 'unavailable', messages: [] }), 'error');
  assert.equal(getMessagePageView({ isLoading: false, error: '', messages: [{ id: 'm1' }] }), 'list');
});

test('pagination and read/unread helpers support admin interactions', () => {
  assert.deepEqual(getMessagePaginationState(1, 3), { canPrevious: false, canNext: true });
  assert.deepEqual(getMessagePaginationState(3, 3), { canPrevious: true, canNext: false });
  assert.equal(getNextMessageReadState({ isRead: false }), true);
  assert.equal(getNextMessageReadState({ isRead: true }), false);
});

test('stale message loads cannot replace the latest response', async () => {
  const sequence = createLatestRequestSequence();
  let finishOld;
  let visibleMessages = [];
  const oldResult = new Promise((resolve) => { finishOld = resolve; });

  async function load(resultPromise) {
    const requestId = sequence.begin();
    const messages = await resultPromise;
    if (sequence.isCurrent(requestId)) visibleMessages = messages;
  }

  const oldLoad = load(oldResult);
  const newestLoad = load(Promise.resolve([{ id: 'new' }]));
  await newestLoad;
  finishOld([{ id: 'old' }]);
  await oldLoad;

  assert.deepEqual(visibleMessages, [{ id: 'new' }]);
  const pendingRequest = sequence.begin();
  sequence.invalidate();
  assert.equal(sequence.isCurrent(pendingRequest), false);
});

test('failed read-state action preserves inbox data and action error dismisses independently', () => {
  const inbox = {
    messages: [{ id: 'm1', isRead: false }],
    totalPages: 2,
    actionError: '',
  };
  const failed = applyMessageActionError(inbox, 'Could not update message.');
  assert.deepEqual(failed.messages, inbox.messages);
  assert.equal(failed.totalPages, 2);
  assert.equal(failed.actionError, 'Could not update message.');

  const dismissed = dismissMessageActionError(failed);
  assert.equal(dismissed.actionError, '');
  assert.deepEqual(dismissed.messages, inbox.messages);
  assert.equal(dismissed.totalPages, inbox.totalPages);
});

test('an empty filtered page clamps to the last valid page', () => {
  assert.equal(clampMessagePage(2, 1), 1);
  assert.equal(clampMessagePage(4, 3), 3);
  assert.equal(clampMessagePage(1, 0), 1);
});

test('message errors never display raw server details', () => {
  assert.match(getSafeMessageError(new AuthApiError('MESSAGE_NOT_FOUND', 'private detail')), /no longer exists/i);
  assert.match(getSafeMessageError(new Error('internal stack detail')), /could not be completed/i);
});
