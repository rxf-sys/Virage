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
      // The server compares the Host header with the page's origin, so keep it.
      '/api': { target: 'http://localhost:3000', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
  },
});
