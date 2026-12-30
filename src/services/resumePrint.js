export function triggerResumePrint(windowRef = globalThis.window) {
  if (typeof windowRef?.print === 'function') {
    windowRef.print();
    return true;
  }
  return false;
}

export const RESUME_PRINT_BUTTON_PROPS = Object.freeze({
  type: 'button',
  'aria-label': 'Print Resume Timeline',
});
