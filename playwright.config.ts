import { defineConfig, devices } from '@playwright/test';
import { LOGIN_DATA_DIR, LOGIN_ORIGIN } from './e2e/loginServer';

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
    // Requests of a service worker cannot be replaced in tests; offline.spec.ts and push.spec.ts turn it on.
    serviceWorkers: 'block',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'seed', testMatch: 'seed.setup.ts' },
    { name: 'phone-375', use: { ...phone, viewport: { width: 375, height: 812 } }, testMatch: 'responsive.spec.ts', dependencies: ['seed'] },
    { name: 'phone-393', use: { ...phone, viewport: { width: 393, height: 852 } }, testIgnore: 'login.spec.ts', dependencies: ['seed'] },
    { name: 'tablet-768', use: { ...phone, viewport: { width: 768, height: 1024 } }, testMatch: 'responsive.spec.ts', dependencies: ['seed'] },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } }, testMatch: ['accessibility.spec.ts', 'charts.spec.ts', 'line.spec.ts'], dependencies: ['seed'] },
    // Uses the second server, which has the login turned on.
    { name: 'login', use: { ...phone, viewport: { width: 393, height: 852 }, baseURL: LOGIN_ORIGIN }, testMatch: 'login.spec.ts' },
    // The engine of every iPhone browser. Only installed in CI.
    ...(process.env.CI ? [{ name: 'iphone-webkit', use: devices['iPhone 15'], testMatch: ['responsive.spec.ts', 'overlays.spec.ts'], dependencies: ['seed'] }] : []),
  ],
  // Tests run against the production build with an empty database.
  webServer: [
    {
      command: 'node e2e/server.mjs',
      env: { PORT: String(PORT) },
      url: `http://localhost:${PORT}/api/health`,
      reuseExistingServer: false,
    },
    {
      command: 'node e2e/server.mjs',
      env: { PORT: new URL(LOGIN_ORIGIN).port, APP_ORIGIN: LOGIN_ORIGIN, E2E_DATA_DIR: LOGIN_DATA_DIR },
      url: `${LOGIN_ORIGIN}/api/health`,
      reuseExistingServer: false,
    },
  ],
});
