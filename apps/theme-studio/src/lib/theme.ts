import { Application } from '@nativescript/core';
import { useOmarchyTheme } from '@omanative/core/react';

/**
 * The app's appearance follows the Omarchy theme: `omarchy-theme-set` (or the
 * Appearance menu) re-skins every open Omanative app live, light or dark.
 *
 *   const { appearance, theme, palette } = useTheme();
 *   <span style={{ color: palette?.green }}>✓</span>
 *
 * Off Omarchy (no theme state) it falls back to the system appearance.
 */
export function useTheme() {
  const theme = useOmarchyTheme();
  const appearance: 'light' | 'dark' = theme?.mode ?? (Application.systemAppearance() === 'dark' ? 'dark' : 'light');
  return {
    appearance,
    theme,
    palette: theme?.palette ?? null,
    /** Changes on every theme switch, also between two dark themes. */
    themeKey: theme?.slug ?? appearance,
  };
}
