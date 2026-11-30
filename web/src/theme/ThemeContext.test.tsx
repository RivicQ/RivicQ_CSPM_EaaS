import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { ThemeModeProvider, useThemeMode } from './ThemeContext';

const STORAGE_KEY = 'rivicq.theme.mode.test';

describe('ThemeModeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to dark, toggles, and persists the selected mode', () => {
    const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
      <ThemeModeProvider storageKey={STORAGE_KEY}>{children}</ThemeModeProvider>
    );
    const { result } = renderHook(() => useThemeMode(), { wrapper });

    expect(result.current.mode).toBe('dark');

    act(() => {
      result.current.toggleMode();
    });

    expect(result.current.mode).toBe('light');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
