const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getDialogFocusableElements(dialog) {
  return dialog ? [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)] : [];
}

export function focusDialogStart(dialog) {
  if (!dialog) return;
  const [firstFocusable] = getDialogFocusableElements(dialog);
  (firstFocusable ?? dialog).focus();
}

export function keepFocusInsideDialog(dialog, target) {
  if (!dialog || dialog.contains(target)) return false;
  focusDialogStart(dialog);
  return true;
}

export function restoreDialogTriggerFocus(trigger) {
  if (!trigger) return;
  try {
    trigger.focus({ preventScroll: true });
  } catch {
    trigger.focus();
  }
}

export function trapDialogKeyboard(event, dialog, activeElement, onEscape) {
  if (!dialog) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    onEscape?.();
    return;
  }

  if (event.key !== 'Tab') return;

  const focusable = getDialogFocusableElements(dialog);
  if (focusable.length === 0) {
    event.preventDefault();
    dialog.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const focusIsOutsideDialog = !dialog.contains(activeElement);

  if (focusIsOutsideDialog || activeElement === dialog) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
