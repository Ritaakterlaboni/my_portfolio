import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import {
  createThemeStateAfterSystemChange,
  persistThemePreference,
  readInitialThemeState,
  subscribeToSystemTheme,
} from '../services/themePreference.js';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeState, setThemeState] = useState(readInitialThemeState);
  const { theme, hasManualPreference } = themeState;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (hasManualPreference) persistThemePreference(theme);
  }, [theme, hasManualPreference]);

  useEffect(() => {
    return subscribeToSystemTheme(window, (systemPrefersDark) => {
      setThemeState((currentState) => createThemeStateAfterSystemChange(currentState, systemPrefersDark));
    });
  }, []);

  const toggleTheme = () => {
    setThemeState((currentState) => ({
      theme: currentState.theme === 'dark' ? 'light' : 'dark',
      hasManualPreference: true,
    }));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
