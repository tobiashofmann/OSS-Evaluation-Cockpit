// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { setTheme } from '@ui5/webcomponents-base/dist/config/Theme.js';

/** User choice: follow the system, or force light or dark. */
export type ThemePreference = 'auto' | 'light' | 'dark';
export const THEMES: readonly ThemePreference[] = ['auto', 'light', 'dark'];

const STORAGE_KEY = 'cockpit.theme';
let media: MediaQueryList | undefined;

/**
 * Maps a preference and the system setting to a Fiori Horizon theme name.
 * @param pref user preference
 * @param systemDark whether the system prefers dark
 */
export function themeName(pref: ThemePreference, systemDark: boolean): 'sap_horizon' | 'sap_horizon_dark' {
  return pref === 'dark' || (pref === 'auto' && systemDark) ? 'sap_horizon_dark' : 'sap_horizon';
}

/**
 * Reads the stored preference.
 */
export function storedTheme(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(v as ThemePreference) ? (v as ThemePreference) : 'auto';
  } catch {
    return 'auto'; // storage may be blocked
  }
}

/**
 * Applies a theme preference and remembers it. With `auto` the theme follows later system changes.
 * @param pref user preference
 * @param persist remember the choice (not on startup)
 */
export function applyTheme(pref: ThemePreference, persist = true): void {
  media ??= window.matchMedia('(prefers-color-scheme: dark)');
  const apply = (): void => {
    const name = themeName(pref, media!.matches);
    void setTheme(name);
    document.documentElement.dataset.theme = name === 'sap_horizon_dark' ? 'dark' : 'light';
    document.documentElement.style.colorScheme = name === 'sap_horizon_dark' ? 'dark' : 'light';
  };
  media.onchange = pref === 'auto' ? apply : null;
  apply();
  if (!persist) return;
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    /* storage may be blocked */
  }
}
