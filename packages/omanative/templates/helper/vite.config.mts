import { defineConfig, mergeConfig } from 'vite';
import { typescriptConfig } from '@nativescript/vite/typescript';
import { omanative } from '@omanative/core/vite';

export default defineConfig(({ mode }) =>
  mergeConfig(typescriptConfig({ mode }), {
    plugins: [...omanative()],
  }),
);
