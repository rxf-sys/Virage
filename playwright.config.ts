import { defineConfig, devices } from '@playwright/test';

const PORT = 3210;
const phone = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.output',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'de-DE',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'seed', testMatch: 'seed.setup.ts' },
    { name: 'phone-375', use: { ...phone, viewport: { width: 375, height: 812 } }, testMatch: 'responsive.spec.ts', dependencies: ['seed'] },
    { name: 'phone-393', use: { ...phone, viewport: { width: 393, height: 852 } }, dependencies: ['seed'] },
    { name: 'tablet-768', use: { ...phone, viewport: { width: 768, height: 1024 } }, testMatch: 'responsive.spec.ts', dependencies: ['seed'] },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } }, testMatch: 'accessibility.spec.ts', dependencies: ['seed'] },
    // The engine of every iPhone browser. Only installed in CI.
    ...(process.env.CI ? [{ name: 'iphone-webkit', use: devices['iPhone 15'], testMatch: 'responsive.spec.ts', dependencies: ['seed'] }] : []),
  ],
  webServer: {
    // Tests run against the production build with an empty database.
    command: 'node e2e/server.mjs',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
  },
});
