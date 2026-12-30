import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativeFilePickerLifecycle } from './filePickerLifecycle.js';

function eventTarget(extra = {}) {
  const listeners = new Map();
  return {
    ...extra,
    addEventListener(name, handler) {
      const list = listeners.get(name) ?? new Set();
      list.add(handler);
      listeners.set(name, list);
    },
    removeEventListener(name, handler) { listeners.get(name)?.delete(handler); },
    dispatch(name) { for (const handler of [...(listeners.get(name) ?? [])]) handler(); },
    listenerCount(name) { return listeners.get(name)?.size ?? 0; },
  };
}

function setup(onSelected = () => {}) {
  let fileList = [];
  const input = eventTarget({
    click() {},
    select(files) { fileList = files; this.dispatch('change'); },
    setFiles(files) { fileList = files; },
    cancel() { this.dispatch('cancel'); },
  });
  Object.defineProperty(input, 'files', { get: () => fileList });
  Object.defineProperty(input, 'value', { set: (value) => { if (value === '') fileList = []; } });
  const windowObject = eventTarget();
  const documentObject = eventTarget({ visibilityState: 'hidden' });
  const timers = [];
  const completed = [];
  let starts = 0;
  const picker = createNativeFilePickerLifecycle({
    windowObject,
    documentObject,
    input,
    onStart: () => { starts += 1; },
    onComplete: (files) => {
      completed.push(files);
      if (files.length) onSelected(files);
    },
    setTimer: (callback) => { timers.push(callback); return timers.length; },
    clearTimer: () => {},
  });
  return { picker, input, windowObject, documentObject, timers, completed, starts: () => starts };
}

test('first native picker selection completes once and clears the input value', () => {
  const state = setup();
  const file = { name: 'thumbnail.png' };
  assert.equal(state.picker.open(), true);
  state.input.select([file]);
  state.windowObject.dispatch('focus');
  assert.equal(state.completed.length, 1);
  assert.deepEqual(state.completed[0], [file]);
  assert.equal(state.input.files.length, 0);
});

test('first thumbnail selection forwards exactly one file to its upload handler', () => {
  const uploads = [];
  const state = setup((files) => uploads.push(files[0]));
  const file = { name: 'thumbnail.png' };
  state.picker.open();
  state.windowObject.dispatch('focus');
  state.input.setFiles([file]);
  state.timers[0]();
  state.input.dispatch('change');
  assert.deepEqual(uploads, [file]);
});

test('first gallery selection forwards its selected files exactly once', () => {
  const uploads = [];
  const state = setup((files) => uploads.push(files));
  const files = [{ name: 'gallery-one.jpg' }, { name: 'gallery-two.jpg' }];
  state.picker.open();
  state.windowObject.dispatch('focus');
  state.timers[0]();
  state.input.setFiles(files);
  state.timers[1]();
  state.input.dispatch('change');
  assert.equal(uploads.length, 1);
  assert.deepEqual(uploads[0], files);
});

test('native picker cancellation completes without upload or premature staged cleanup', () => {
  let uploadCalls = 0;
  let stagedCleanupCalls = 0;
  const state = setup(() => {
    uploadCalls += 1;
    stagedCleanupCalls += 1;
  });
  state.picker.open();
  state.input.cancel();
  assert.equal(state.completed.length, 1);
  assert.deepEqual(state.completed[0], []);
  assert.equal(uploadCalls, 0);
  assert.equal(stagedCleanupCalls, 0);
});

test('focus return fallback completes picker lifecycle when cancellation event is absent', () => {
  const state = setup();
  state.picker.open();
  state.windowObject.dispatch('focus');
  assert.equal(state.completed.length, 0);
  state.timers[0]();
  assert.equal(state.completed.length, 0);
  state.timers[1]();
  assert.equal(state.completed.length, 1);
  assert.deepEqual(state.completed[0], []);
});

test('focus return does not mistake a delayed first selection for cancellation', () => {
  const state = setup();
  const file = { name: 'first-selection.webp' };
  state.picker.open();
  state.windowObject.dispatch('focus');
  state.timers[0](); // Focus returned before this browser exposed the file.
  assert.equal(state.completed.length, 0);

  state.input.setFiles([file]);
  state.timers[1](); // The bounded fallback re-reads input.files before settling.
  state.input.dispatch('change'); // A late event cannot dispatch it a second time.
  assert.equal(state.completed.length, 1);
  assert.deepEqual(state.completed[0], [file]);
});

test('a later selection of the same file works and native events do not duplicate it', () => {
  const state = setup();
  const file = { name: 'same-image.png' };
  state.picker.open();
  state.input.select([file]);
  state.windowObject.dispatch('focus');
  assert.equal(state.completed.length, 1);

  assert.equal(state.picker.open(), true);
  state.input.select([file]);
  state.documentObject.visibilityState = 'visible';
  state.documentObject.dispatch('visibilitychange');
  state.windowObject.dispatch('focus');
  assert.equal(state.completed.length, 2);
  assert.deepEqual(state.completed[1], [file]);
});

test('visibility return fallback and dispose do not duplicate completion', () => {
  const state = setup();
  state.picker.open();
  state.documentObject.visibilityState = 'visible';
  state.documentObject.dispatch('visibilitychange');
  state.timers[0]();
  state.input.cancel();
  assert.equal(state.completed.length, 1);
  assert.equal(state.windowObject.listenerCount('focus'), 0);
  assert.equal(state.documentObject.listenerCount('visibilitychange'), 0);
});
