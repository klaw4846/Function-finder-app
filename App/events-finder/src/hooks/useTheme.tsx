import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, ImageStyle, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import { ColorScheme, ThemeColors, themes } from '../theme';

/** "system" follows the phone's light/dark setting. */
export type ThemePreference = 'system' | ColorScheme;

const STORAGE_KEY = 'theme-preference';

type ThemeState = {
  scheme: ColorScheme;
  colors: ThemeColors;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeState | null>(null);

export function ThemePreferenceProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark') setPreferenceState(saved);
      })
      .catch(() => {});
  }, []);

  // Native controls (pickers, switches, alerts, the keyboard) follow the app's override too.
  useEffect(() => {
    // Not available in web browsers, where the page's own colors are all that matter.
    if (typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(preference === 'system' ? 'auto' : preference);
    }
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const scheme: ColorScheme = preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;
  const colors = themes[scheme];

  // Avoids a white flash behind screens during transitions in dark mode.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  const value = useMemo(() => ({ scheme, colors, preference, setPreference }), [scheme, colors, preference, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemePreferenceProvider>.');
  return theme;
}

/**
 * Like StyleSheet.create, but the styles can use the current theme's colors.
 * Call the returned hook inside a component: `const styles = useStyles();`
 */
export function createThemedStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(
  factory: (colors: ThemeColors) => T,
) {
  const cache = new Map<ThemeColors, T>();
  return function useStyles(): T {
    const { colors } = useTheme();
    let styles = cache.get(colors);
    if (!styles) {
      styles = StyleSheet.create(factory(colors));
      cache.set(colors, styles);
    }
    return styles;
  };
}
