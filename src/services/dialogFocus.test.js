import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  focusDialogStart,
  keepFocusInsideDialog,
  restoreDialogTriggerFocus,
  trapDialogKeyboard,
} from './dialogFocus.js';

function makeDialog() {
  const focusable = Array.from({ length: 3 }, (_, index) => ({
    name: `item-${index}`,
    focusCalls: 0,
    focus() { this.focusCalls += 1; },
  }));
  const dialog = {
    focusCalls: 0,
    querySelectorAll() { return focusable; },
    contains(target) { return target === this || focusable.includes(target); },
    focus() { this.focusCalls += 1; },
  };
  return { dialog, focusable };
}

function keyboardEvent(key, shiftKey = false) {
  return {
    key,
    shiftKey,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
  };
}

test('opening the drawer moves focus to its first focusable control', () => {
  const { dialog, focusable } = makeDialog();
  focusDialogStart(dialog);
  assert.equal(focusable[0].focusCalls, 1);
});

test('Tab and Shift+Tab stay inside the drawer at both boundaries', () => {
  const { dialog, focusable } = makeDialog();
  const forward = keyboardEvent('Tab');
  trapDialogKeyboard(forward, dialog, focusable[2]);
  assert.equal(forward.defaultPrevented, true);
  assert.equal(focusable[0].focusCalls, 1);

  const backward = keyboardEvent('Tab', true);
  trapDialogKeyboard(backward, dialog, focusable[0]);
  assert.equal(backward.defaultPrevented, true);
  assert.equal(focusable[2].focusCalls, 1);
});

test('focus entering outside the open drawer is returned to the drawer', () => {
  const { dialog, focusable } = makeDialog();
  const outside = {};
  assert.equal(keepFocusInsideDialog(dialog, outside), true);
  assert.equal(focusable[0].focusCalls, 1);
  assert.equal(keepFocusInsideDialog(dialog, focusable[1]), false);
});

test('Escape requests drawer close and prevents its default action', () => {
  const { dialog } = makeDialog();
  const event = keyboardEvent('Escape');
  let closed = false;
  trapDialogKeyboard(event, dialog, dialog, () => { closed = true; });
  assert.equal(event.defaultPrevented, true);
  assert.equal(closed, true);
});

test('closing the drawer restores focus to the trigger without scrolling', () => {
  let preventScrollWasRequested = false;
  const trigger = {
    focus(options) { preventScrollWasRequested = Boolean(options?.preventScroll); },
  };
  restoreDialogTriggerFocus(trigger);
  assert.equal(preventScrollWasRequested, true);
});

test('Navbar connects the focus trap to the labeled modal drawer and menu trigger', async () => {
  const source = await readFile(new URL('../components/Navbar.jsx', import.meta.url), 'utf8');

  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /aria-expanded=\{isMobileMenuOpen\}/);
  assert.match(source, /focusDialogStart\(drawer\)/);
  assert.match(source, /trapDialogKeyboard\(event, drawer, document\.activeElement/);
  assert.match(source, /keepFocusInsideDialog\(drawer, event\.target\)/);
  assert.match(source, /restoreDialogTriggerFocus\(mobileMenuTriggerRef\.current\)/);
});
