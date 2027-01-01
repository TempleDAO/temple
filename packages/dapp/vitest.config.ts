import { mergeConfig } from 'vite';
import { defineConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: { include: ['src/**/*.test.{ts,tsx}'], env: { VITE_ENV: 'preview' } },
  })
);
