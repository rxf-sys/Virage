/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Use the TypeScript source of @virage/shared instead of its build.
  resolve: { conditions: ['@virage/source', ...defaultClientConditions] },
  build: {
    // The 3D view (three.js, ~275 kB gzipped) is a lazily loaded chunk of its own;
    // everything else stays far below this limit.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        // React and the router rarely change, so browsers keep this file across updates of the app.
        codeSplitting: {
          groups: [{ name: 'framework', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ }],
        },
      },
    },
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
