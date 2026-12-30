import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialThemeState,
  createThemeStateAfterSystemChange,
  readInitialThemeState,
  persistThemePreference,
  subscribeToSystemTheme,
  THEME_STORAGE_KEY,
} from './themePreference.js';

test('initial theme follows the operating system when no saved preference exists', () => {
  assert.deepEqual(createInitialThemeState(null, true), { theme: 'dark', hasManualPreference: false });
  assert.deepEqual(createInitialThemeState(null, false), { theme: 'light', hasManualPreference: false });
});

test('saved manual light or dark selection takes priority over the operating system', () => {
  assert.deepEqual(createInitialThemeState('light', true), { theme: 'light', hasManualPreference: true });
  assert.deepEqual(createInitialThemeState('dark', false), { theme: 'dark', hasManualPreference: true });
});

test('system changes update an automatic theme but never override a manual selection', () => {
  const automatic = createInitialThemeState(null, false);
  const changedAutomatic = createThemeStateAfterSystemChange(automatic, true);
  const manual = createInitialThemeState('light', false);
  const unchangedManual = createThemeStateAfterSystemChange(manual, true);

  assert.equal(changedAutomatic.theme, 'dark');
  assert.equal(changedAutomatic.hasManualPreference, false);
  assert.equal(unchangedManual.theme, 'light');
  assert.equal(unchangedManual.hasManualPreference, true);
});

test('system preference subscription applies changes and removes its listener', () => {
  let registeredListener;
  let removedListener;
  const mediaQuery = {
    matches: false,
    addEventListener(type, listener) {
      assert.equal(type, 'change');
      registeredListener = listener;
    },
    removeEventListener(type, listener) {
      assert.equal(type, 'change');
      removedListener = listener;
    },
  };
  const changes = [];
  const cleanup = subscribeToSystemTheme({ matchMedia: () => mediaQuery }, (isDark) => changes.push(isDark));

  registeredListener({ matches: true });
  cleanup();

  assert.deepEqual(changes, [true]);
  assert.equal(removedListener, registeredListener);
});

test('initial theme safely reads browser storage and media preference', () => {
  const fakeWindow = {
    localStorage: { getItem: (key) => (key === THEME_STORAGE_KEY ? 'light' : null) },
    matchMedia: () => ({ matches: true }),
  };
  assert.deepEqual(readInitialThemeState(fakeWindow), { theme: 'light', hasManualPreference: true });

  const restrictedStorageWindow = {
    get localStorage() { throw new Error('storage blocked'); },
    matchMedia: () => ({ matches: false }),
  };
  assert.deepEqual(readInitialThemeState(restrictedStorageWindow), { theme: 'light', hasManualPreference: false });
});

test('theme persistence failures are safely ignored', () => {
  const restrictedStorageWindow = {
    get localStorage() { throw new Error('storage blocked'); },
  };
  assert.doesNotThrow(() => persistThemePreference('dark', restrictedStorageWindow));
});
