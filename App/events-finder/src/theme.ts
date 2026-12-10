import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { Category } from './types';

export type ColorScheme = 'light' | 'dark';

export type ThemeColors = {
  background: string;
  /** Grouped sections, inputs and tags. */
  surface: string;
  /** Things floating over the map: the search bar and the selected event card. */
  elevated: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  /** Text and icons on a `primary` background. */
  onPrimary: string;
  /** Secondary highlight, used sparingly: the location button and links. */
  accent: string;
  danger: string;
  /** Text on a category-colored background, like a selected chip or a map pin. */
  onCategory: string;
  /** Outline around map pins, like the white ring on Apple Maps markers. */
  pinRing: string;
  /** Category colors for labels, chips and stripes; neon in dark mode. */
  categories: Record<Category, string>;
};

// Nightlife palette: near-black backgrounds with neon accents in dark mode,
// and deeper versions of the same hues in light mode so they stay readable on white.
const lightColors: ThemeColors = {
  background: '#faf9fc',
  surface: '#f0eef6',
  elevated: '#ffffff',
  text: '#14111f',
  textMuted: '#5e5a70',
  border: '#e0dcea',
  primary: '#d1105f',
  onPrimary: '#ffffff',
  accent: '#0b84a5',
  danger: '#c81e3a',
  onCategory: '#ffffff',
  pinRing: '#ffffff',
  categories: {
    party: '#d1105f',
    music: '#7432e0',
    food: '#c94f06',
    sports: '#0e8a4f',
    arts: '#0b74b5',
    other: '#5e5a70',
  },
};

const darkColors: ThemeColors = {
  background: '#0a0a10',
  surface: '#15151f',
  elevated: '#1c1c29',
  text: '#f5f3ff',
  textMuted: '#9b98b0',
  border: '#2a2938',
  primary: '#ff2e88',
  onPrimary: '#ffffff',
  accent: '#22d3ee',
  danger: '#ff5470',
  onCategory: '#0a0a10',
  pinRing: '#f5f3ff',
  categories: {
    party: '#ff3d9a',
    music: '#b26bff',
    food: '#ff9f1c',
    sports: '#39e58c',
    arts: '#2fc4ff',
    other: '#a3a1b8',
  },
};

export const themes: Record<ColorScheme, ThemeColors> = { light: lightColors, dark: darkColors };

export const categoryLabels: Record<Category, string> = {
  party: 'Party',
  music: 'Music',
  food: 'Food & Drink',
  sports: 'Sports',
  arts: 'Arts',
  other: 'Other',
};

export const categories = Object.keys(categoryLabels) as Category[];

/** Icon for each category, from the MaterialCommunityIcons set. */
export const categoryIcons: Record<Category, ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  party: 'party-popper',
  music: 'music',
  food: 'silverware-fork-knife',
  sports: 'basketball',
  arts: 'palette',
  other: 'star-four-points',
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  full: 999,
} as const;

/** "#ff3d9a" at the given opacity (0–1), for tints and glows. Expects a 6-digit hex color. */
export function withAlpha(hex: string, alpha: number): string {
  const channel = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `${hex}${channel}`;
}
