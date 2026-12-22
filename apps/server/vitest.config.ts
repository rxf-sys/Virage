import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Use the TypeScript source of @virage/shared, so tests need no build.
  ssr: { resolve: { conditions: ['@virage/source'] } },
});
