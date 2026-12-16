/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // The 3D view (three.js, ~275 kB gzipped) is a lazily loaded chunk of its own;
    // the main bundle stays far below this limit.
    chunkSizeWarningLimit: 1100,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  test: {
    environment: 'jsdom',
  },
});
