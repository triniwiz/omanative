import { defineConfig, mergeConfig } from 'vite';
import { reactConfig } from '@nativescript/vite/react';
import { omanative } from '@omanative/core/vite';
import { protect, restore } from './postcss-masonkit.mjs';
import { nativeColors } from './postcss-native-colors.mjs';
import { nativescriptReact } from './react-workarounds.mjs';
import { dynamicImportsToEsm } from './canvas-workarounds.mjs';

export default defineConfig(({ mode }) =>
  mergeConfig(reactConfig({ mode }), {
    // omanative(): the app id becomes the Hyprland window class, and a linked
    // @omanative/core shares this app's @nativescript/core and React.
    plugins: [...omanative(), ...nativescriptReact(), dynamicImportsToEsm()],
    optimizeDeps: {
      exclude: ['@triniwiz/nativescript-masonkit', '@triniwiz/nativescript-masonkit/web', '@triniwiz/nativescript-masonkit/elements'],
    },
    css: {
      postcss: {
        plugins: [protect(), restore(), nativeColors()],
      },
    },
  }),
);
