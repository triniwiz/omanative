import type { NativeScriptConfig } from '@nativescript/core';

export default {
  // The app id is also the Wayland app_id: Hyprland window rules, the dock and
  // `omarchy-launch-or-focus` match on it. `omanative install` registers it.
  id: '__APP_ID__',
  appPath: 'src',
  appResourcesPath: 'App_Resources',
  bundler: 'vite',
  bundlerConfigPath: 'vite.config.mts',
  linux: {
    window: { width: __WIDTH__, height: __HEIGHT__, title: '__APP_NAME__' },
  },
} as NativeScriptConfig & { linux?: unknown };
