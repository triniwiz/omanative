import type { NativeScriptConfig } from '@nativescript/core';

export default {
  id: '__APP_ID__',
  appPath: 'src',
  appResourcesPath: 'App_Resources',
  bundler: 'vite',
  bundlerConfigPath: 'vite.config.mts',
  // Project code is imported from the edge at runtime.
  security: { allowRemoteModules: true },
  linux: {
    window: { width: __WIDTH__, height: __HEIGHT__, title: '__APP_NAME__' },
  },
} as NativeScriptConfig & { linux?: unknown };
