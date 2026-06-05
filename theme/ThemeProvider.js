// theme/ThemeProvider.js
//
// Theme state for the app. Exposes useTheme() returning the active palette plus
// controls. Mode is 'light' | 'dark' | 'system' and is persisted with
// AsyncStorage (already used by Supabase auth — no new native dependency).
// When mode is 'system' we follow the device color scheme live.

import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import { DefaultTheme, DarkTheme } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { palettes } from './palettes';

const STORAGE_KEY = 'theme_mode';

const ThemeContext = createContext({
  colors: palettes.light,
  isDark: false,
  mode: 'system',
  scheme: 'light',
  setMode: () => {},
  toggle: () => {},
});

export function ThemeProvider({ children }) {
  // Device scheme — updates live when the OS theme changes.
  const deviceScheme = useColorScheme();
  // User preference: 'light' | 'dark' | 'system'. Default to 'system'.
  const [mode, setModeState] = useState('system');
  const [hydrated, setHydrated] = useState(false);

  // Load the persisted preference once.
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setModeState(saved);
        }
      } catch {}
      setHydrated(true);
    })();
  }, []);

  const setMode = useCallback((next) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  // Resolve the effective scheme.
  const scheme = mode === 'system' ? (deviceScheme || 'light') : mode;
  const isDark = scheme === 'dark';
  const colors = isDark ? palettes.dark : palettes.light;

  // Quick toggle: flips to an explicit light/dark, overriding 'system'.
  const toggle = useCallback(() => {
    setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const value = useMemo(
    () => ({ colors, isDark, mode, scheme, setMode, toggle, hydrated }),
    [colors, isDark, mode, scheme, setMode, toggle, hydrated]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

// Build a React Navigation theme from the active palette so headers, card
// backgrounds, and borders adapt. Preserves the base theme's `fonts`.
export function navigationTheme(colors, isDark) {
  const base = isDark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.green,
      background: colors.bg,
      card: colors.surface,
      text: colors.ink,
      border: colors.border,
      notification: colors.red,
    },
  };
}
