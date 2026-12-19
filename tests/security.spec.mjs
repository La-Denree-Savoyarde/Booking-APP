import { test, expect } from '@playwright/test'
import { built, panel } from './servers.mjs'
import { fixture } from './fixture.mjs'

for (const [app, url] of [
  ['site', built],
  ['staff', panel],
]) {
  test(app + ' production CSP blocks inline scripts', async ({ page }) => {
    await fixture(page)
    await page.goto(url)
    await expect(page.locator('[data-v-app]')).toBeAttached()
    const executed = await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.inlineRan = true'
      document.head.append(script)
      return Boolean(window.inlineRan)
    })
    expect(executed).toBe(false)
  })
}

test('public CSP allows the menu and excludes staff API calls', async ({ page }) => {
  await fixture(page)
  await page.goto(built + '/plats/')
  await expect(page.locator('[data-v-app] .menu-section').first()).toBeVisible()
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  const connections = policy.split('; ').find((rule) => rule.startsWith('connect-src '))
  const menu = connections.split(' ').find((source) => source.endsWith('/menu'))
  if (menu) {
    const base = menu.slice(0, -5)
    expect(connections.split(' ').slice(2)).toEqual(
      ['/menu', '/schedule/status', '/bookings', '/bookings/'].map((path) => base + path),
    )
  } else {
    expect(connections).toBe("connect-src 'self'")
  }
})
