/**
 * Coordinates native file picker completion across browsers. Some browsers do
 * not dispatch `change` when the picker is cancelled, so focus/visibility
 * return is a bounded fallback. Completion is idempotent per picker opening.
 */
export function createNativeFilePickerLifecycle({
  windowObject,
  documentObject,
  input,
  onStart = () => {},
  onComplete = () => {},
  focusSettleMs = 120,
  emptySelectionSettleMs = 500,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let active = false;
  let focusTimer = null;
  let emptySelectionTimer = null;

  const finish = () => {
    if (!active) return;
    active = false;
    if (focusTimer !== null) clearTimer(focusTimer);
    if (emptySelectionTimer !== null) clearTimer(emptySelectionTimer);
    focusTimer = null;
    emptySelectionTimer = null;
    windowObject.removeEventListener('focus', onWindowFocus);
    documentObject.removeEventListener('visibilitychange', onVisibilityChange);
    input.removeEventListener('change', finish);
    input.removeEventListener('cancel', finish);
    const files = Array.from(input.files ?? []);
    try {
      input.value = '';
    } catch {
      // The input may already have been detached during modal teardown.
    }
    onComplete(files);
  };

  const onWindowFocus = () => {
    if (!active || focusTimer !== null || emptySelectionTimer !== null) return;
    focusTimer = setTimer(() => {
      focusTimer = null;
      if (!active) return;
      if (input.files?.length) {
        finish();
        return;
      }

      // Some native pickers return focus before their delayed `change` event.
      // Keep its listener attached and the input intact through this grace
      // window so a valid first selection cannot be consumed as a cancel.
      emptySelectionTimer = setTimer(finish, emptySelectionSettleMs);
    }, focusSettleMs);
  };

  const onVisibilityChange = () => {
    if (documentObject.visibilityState === 'visible') onWindowFocus();
  };

  return {
    open() {
      if (active) return false;
      active = true;
      onStart();
      input.addEventListener('change', finish);
      input.addEventListener('cancel', finish);
      windowObject.addEventListener('focus', onWindowFocus);
      documentObject.addEventListener('visibilitychange', onVisibilityChange);
      try {
        input.click();
      } catch (error) {
        finish();
        throw error;
      }
      return true;
    },
    dispose() {
      if (!active) return;
      active = false;
      if (focusTimer !== null) clearTimer(focusTimer);
      if (emptySelectionTimer !== null) clearTimer(emptySelectionTimer);
      focusTimer = null;
      emptySelectionTimer = null;
      windowObject.removeEventListener('focus', onWindowFocus);
      documentObject.removeEventListener('visibilitychange', onVisibilityChange);
      input.removeEventListener('change', finish);
      input.removeEventListener('cancel', finish);
    },
  };
}
