import React from 'react';
import type { PrismMode } from './prism';

const STORAGE_KEY = 'rivicq.theme.mode';

type ThemeContextType = {
  mode: PrismMode;
  setMode: (mode: PrismMode) => void;
  toggleMode: () => void;
};

const readInitialMode = (storageKey: string, defaultMode: PrismMode): PrismMode => {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    return defaultMode;
  }
  try {
    if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
  } catch {
    return defaultMode;
  }
  return defaultMode;
};

export const ThemeModeContext = React.createContext<ThemeContextType>({
  mode: 'dark',
  setMode: () => {},
  toggleMode: () => {},
});

export const ThemeModeProvider: React.FC<{
  children: React.ReactNode;
  defaultMode?: PrismMode;
  storageKey?: string;
}> = ({ children, defaultMode = 'dark', storageKey = STORAGE_KEY }) => {
  const [mode, setMode] = React.useState<PrismMode>(() => readInitialMode(storageKey, defaultMode));

  React.useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, mode);
    } catch {
      return;
    }
  }, [mode, storageKey]);

  React.useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  const toggleMode = React.useCallback(() => {
    setMode((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = React.useMemo(() => ({ mode, setMode, toggleMode }), [mode, toggleMode]);

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
};

export const useThemeMode = () => React.useContext(ThemeModeContext);

export default ThemeModeContext;
