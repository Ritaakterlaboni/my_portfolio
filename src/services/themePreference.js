export const THEME_STORAGE_KEY = 'portfolio-theme';
export const SYSTEM_THEME_QUERY = '(prefers-color-scheme: dark)';

function isTheme(value) {
  return value === 'light' || value === 'dark';
}

export function createInitialThemeState(savedTheme, systemPrefersDark) {
  const hasManualPreference = isTheme(savedTheme);
  return {
    theme: hasManualPreference ? savedTheme : (systemPrefersDark ? 'dark' : 'light'),
    hasManualPreference,
  };
}

export function createThemeStateAfterSystemChange(currentState, systemPrefersDark) {
  if (currentState.hasManualPreference) return currentState;
  return { ...currentState, theme: systemPrefersDark ? 'dark' : 'light' };
}

export function readInitialThemeState(windowLike = globalThis.window) {
  let savedTheme = null;
  let systemPrefersDark = true;

  try {
    const candidate = windowLike?.localStorage?.getItem(THEME_STORAGE_KEY);
    savedTheme = isTheme(candidate) ? candidate : null;
  } catch {
    // Storage may be unavailable in private or restricted browsing contexts.
  }

  try {
    if (typeof windowLike?.matchMedia === 'function') {
      systemPrefersDark = Boolean(windowLike.matchMedia(SYSTEM_THEME_QUERY).matches);
    }
  } catch {
    // Keep the existing dark default if matchMedia is unavailable.
  }

  return createInitialThemeState(savedTheme, systemPrefersDark);
}

export function persistThemePreference(theme, windowLike = globalThis.window) {
  try {
    windowLike?.localStorage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Keep the in-memory choice even when browser storage is restricted.
  }
}

export function subscribeToSystemTheme(windowLike, onChange) {
  let mediaQuery;
  try {
    mediaQuery = windowLike?.matchMedia?.(SYSTEM_THEME_QUERY);
  } catch {
    return () => {};
  }
  if (!mediaQuery) return () => {};

  const handleChange = (event) => onChange(Boolean(event.matches));
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }

  mediaQuery.addListener?.(handleChange);
  return () => mediaQuery.removeListener?.(handleChange);
}
