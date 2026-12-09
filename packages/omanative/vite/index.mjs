/**
 * Vite plugin for Omanative apps.
 *
 *   import { omanative } from '@omanative/core/vite';
 *   plugins: [...omanative()]
 *
 * - Patches older @nativescript/core Linux builds: the app config lookup, and an appearance
 *   pin the Omarchy theme can drive. Newer core needs neither and is left untouched.
 * - Dedupes @nativescript/core and React, so a linked @omanative/core (from `omanative new`)
 *   shares the app's copies instead of resolving its own.
 */
const CORE_WINDOW_HELPER = /@nativescript[\\/]core[\\/]application[\\/]window-helper\.linux\.[jt]s$/;

function coreLinuxFixes() {
  return {
    name: 'omanative:core-linux-fixes',
    enforce: 'pre',
    transform(code, id) {
      if (!CORE_WINDOW_HELPER.test(id.split('?')[0])) return null;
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
  return [coreLinuxFixes(), dedupe()];
}

export default omanative;
