import { defineConfig } from '@playwright/test'
import { site, panel, built } from './tests/servers.mjs'

function server(url, app, env = {}) {
  const port = new URL(url).port
  return {
    command:
      'node node_modules/vite/bin/vite.js ' + app + ' --host 127.0.0.1 --port ' + port + ' --strictPort',
    url: url + '/',
    env: { VITE_BOOKING_API_PROXY_TARGET: 'http://127.0.0.1:1', ...env },
  }
}

export default defineConfig({
  testDir: './tests',
  timeout: 50000,
  expect: { timeout: 10000 },
  workers: process.env.CI ? 2 : 1,
  use: {
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/New_York',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
  },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: [
    server(site, 'apps/site', { VITE_BOOKING_API_BASE_URL: '/api/v1', VITE_TURNSTILE_SITE_KEY: 'test-only' }),
    server(panel, 'preview apps/pwa'),
    server(built, 'preview apps/site'),
  ],
})
