/**
 * Vite plugin for Omanative apps.
 *
 *   import { omanative } from '@omanative/core/vite';
 *   plugins: [...omanative()]
 *
 * - Fixes @nativescript/core's Linux app config lookup. `require('~/package.json')`
 *   comes back as an ES module namespace under Vite, so core never saw the app id:
 *   windows got the Wayland app_id "GTK Application" and `linux.window` options were
 *   ignored. With the fix the app id is the window class Hyprland matches on.
 * - Lets the Omarchy theme pin core's light/dark appearance, and uses GTK 4.20's
 *   `gtk-interface-color-scheme` instead of the deprecated prefer-dark flag.
 * - Dedupes @nativescript/core and React, so a linked @omanative/core (from `omanative new`)
 *   shares the app's copies instead of resolving its own.
 */
const CORE_CONFIG = /@nativescript[\\/]core[\\/]application[\\/]window-helper\.linux\.[jt]s$/;

function coreConfigFix() {
  return {
    name: 'omanative:core-app-config',
    enforce: 'pre',
    transform(code, id) {
      if (!CORE_CONFIG.test(id.split('?')[0])) return null;
      let out = code;
      // 1. The config's ES module namespace -> the config.
      out = out.replace(
        "return require('~/package.json');",
        "const __omanativeConfig = require('~/package.json'); return (__omanativeConfig && __omanativeConfig.default) || __omanativeConfig;",
      );
      // 2. Appearance pinned by the Omarchy theme (omarchy.init sets it, live).
      out = out.replace(
        'const mode = getAppConfig().linux?.appearance;',
        'const mode = globalThis.__omanativeAppearance ?? getAppConfig().linux?.appearance;',
      );
      // 3. GTK 4.20+ deprecates prefer-dark-theme: let omanative pick the right setting.
      out = out.replace(
        "g_object_set(settings, 'gtk-application-prefer-dark-theme', mode === 'dark' ? 1 : 0, null);",
        "if (globalThis.__omanativeSetColorScheme) { globalThis.__omanativeSetColorScheme(mode); } else { g_object_set(settings, 'gtk-application-prefer-dark-theme', mode === 'dark' ? 1 : 0, null); }",
      );
      return out === code ? null : { code: out, map: null };
    },
  };
}

function dedupe() {
  return {
    name: 'omanative:dedupe',
    config() {
      return {
        resolve: {
          dedupe: ['@nativescript/core', 'react', 'react-dom', '@nativescript-community/react', 'dominative', '@triniwiz/nativescript-masonkit'],
        },
      };
    },
  };
}

/** @returns {import('vite').Plugin[]} */
export function omanative() {
  return [coreConfigFix(), dedupe()];
}

export default omanative;
