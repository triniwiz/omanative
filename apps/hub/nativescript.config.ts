import type { NativeScriptConfig } from '@nativescript/core';

export default {
  // The app id is also the Wayland app_id: Hyprland window rules, the dock and
  // `omarchy-launch-or-focus` match on it. `omanative install` registers it.
  id: 'dev.omanative.hub',
  appPath: 'src',
  appResourcesPath: 'App_Resources',
  bundler: 'vite',
  bundlerConfigPath: 'vite.config.mts',
  linux: {
    window: { width: 1100, height: 720, title: 'Omarchy Hub' },
  },
} as NativeScriptConfig & { linux?: unknown };
