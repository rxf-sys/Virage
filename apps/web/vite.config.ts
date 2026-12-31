/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { precompress } from './build/precompress';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // Registered in src/lib/serviceWorker.ts; the manifest is in public/.
      injectRegister: false,
      manifest: false,
      injectManifest: {
        globPatterns: ['index.html', 'assets/*.{js,css,woff2}', 'icons/*.png', 'favicon.svg'],
        // The 3D view needs the models of the server anyway.
        globIgnores: ['assets/VehicleScene-*', 'assets/draco*'],
      },
    }),
    precompress(),
  ],
  // Use the TypeScript source of @virage/shared instead of its build.
  resolve: { conditions: ['@virage/source', ...defaultClientConditions] },
  build: {
    // The 3D view (three.js, ~275 kB gzipped) is a lazily loaded chunk of its own;
    // everything else stays far below this limit.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: {
      output: {
        // Libraries rarely change, so browsers keep these files across updates of the app.
        codeSplitting: {
          groups: [
            { name: 'framework', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            // What only the search or a single page needs of it stays with them.
            { name: 'overlays', test: /node_modules[\\/](react-aria|react-aria-components|react-stately|@react-aria|@react-stately|@internationalized)[\\/]/, minShareCount: 4 },
            // What several pages share, in one file: many small ones would be larger and need a request each.
            { name: 'common', minShareCount: 4 },
          ],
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
