import { getSafeMessageError } from './messageService.js';

export function createSubmissionGate() {
  let pending = false;
  return {
    isPending() {
      return pending;
    },
    async run(operation) {
      if (pending) return { started: false };
      pending = true;
      try {
        return { started: true, value: await operation() };
      } finally {
        pending = false;
      }
    },
  };
}

export async function runContactSubmission(fields, submit) {
  try {
    await submit({
      name: fields.name,
      email: fields.email,
      subject: fields.subject,
      message: fields.message,
    });
    return { status: 'success' };
  } catch (error) {
    return {
      status: 'error',
      message: getSafeMessageError(error, 'Your message could not be sent. Please try again.'),
    };
  }
}

export function applyContactSubmissionOutcome(fields, outcome) {
  if (outcome.status === 'success') {
    return {
      formData: { name: '', email: '', subject: '', message: '' },
      submitStatus: 'success',
      submitError: '',
    };
  }

  return {
    formData: fields,
    submitStatus: 'error',
    submitError: outcome.message,
  };
}

export function getMessagePageView({ isLoading, error, messages }) {
  if (isLoading) return 'loading';
  if (error) return 'error';
  if (!messages?.length) return 'empty';
  return 'list';
}

export function getMessagePaginationState(page, totalPages) {
  return {
    canPrevious: page > 1,
    canNext: page < totalPages,
  };
}

export function getNextMessageReadState(message) {
  return !message.isRead;
}

export function createLatestRequestSequence() {
  let sequence = 0;
  return {
    begin() {
      sequence += 1;
      return sequence;
    },
    isCurrent(requestId) {
      return requestId === sequence;
    },
    invalidate() {
      sequence += 1;
    },
  };
}

export function clampMessagePage(page, totalPages) {
  return Math.min(page, Math.max(1, totalPages));
}

export function applyMessageActionError(state, actionError) {
  return { ...state, actionError };
}

export function dismissMessageActionError(state) {
  return { ...state, actionError: '' };
}
