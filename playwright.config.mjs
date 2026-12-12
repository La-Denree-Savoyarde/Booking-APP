import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  timeout: 50000,
  expect: { timeout: 10000 },
  workers: process.env.CI ? 2 : 1,
  use: {
    viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York',
    reducedMotion: 'reduce', trace: 'retain-on-failure', serviceWorkers: 'block',
  },
  projects: ['chromium','firefox','webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: [
    { command: 'node node_modules/vite/bin/vite.js apps/site --host 127.0.0.1 --port 5393 --strictPort',
      url: 'http://127.0.0.1:5393/', env: { VITE_BOOKING_API_BASE_URL: '/api/v1', VITE_TURNSTILE_SITE_KEY: 'test-only' } },
    { command: 'node node_modules/vite/bin/vite.js preview apps/pwa --host 127.0.0.1 --port 5394 --strictPort',
      url: 'http://127.0.0.1:5394/' },
    { command: 'node node_modules/vite/bin/vite.js preview apps/site --host 127.0.0.1 --port 5395 --strictPort',
      url: 'http://127.0.0.1:5395/' },
  ],
})
