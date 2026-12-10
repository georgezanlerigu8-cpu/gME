/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// The site is served from https://<user>.github.io/<repo>/, so assets need that base path.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [preact()],
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
