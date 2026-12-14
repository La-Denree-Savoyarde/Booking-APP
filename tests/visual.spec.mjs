import { test, expect } from '@playwright/test'
import { fixture } from './fixture.mjs'
import { site, built, panel } from './servers.mjs'

// Compare on the same engine and OS so native fonts and controls are identical.
async function checkPixels(name, before, after) {
  if (before.equals(after)) return
  for (const [label, body] of [
    ['before', before],
    ['after', after],
  ]) {
    await test.info().attach(name + '-' + label, { body, contentType: 'image/png' })
  }
  expect(after.equals(before), name + ' changed between renders').toBe(true)
}

for (const width of [320, 390, 768, 1440]) {
  test('visual consistency of public and staff controls at ' + width, async ({ page }) => {
    await fixture(page)
    await page.setViewportSize({ width, height: 900 })
    async function capture(selector) {
      const target = page.locator(selector)
      await expect(target).toBeVisible()
      await page.mouse.move(0, 0)
      // The PWA focuses its heading on return. Compare both views without a focus ring.
      await page.evaluate(() => {
        document.activeElement?.blur()
        return document.fonts.ready
      })
      return target.screenshot({ animations: 'disabled' })
    }

    async function booking(origin) {
      await page.goto(origin + '/reserver/')
      await expect(page.getByRole('button', { name: 'Continuer' })).toBeEnabled()
      return capture('.public-booking form')
    }
    await checkPixels('booking', await booking(site), await booking(built))

    await page.goto(panel)
    const refresh = page.getByRole('button', { name: 'Actualiser', exact: true })
    await expect(refresh).toBeEnabled()
    const initial = await capture('.booking-view .title')
    await page.getByRole('link', { name: 'Horaires' }).click()
    await expect(page.getByRole('heading', { name: 'Mes horaires' })).toBeVisible()
    await page.getByRole('link', { name: 'Réservations' }).click()
    await expect(refresh).toBeEnabled()
    await checkPixels('staff-actions', initial, await capture('.booking-view .title'))
  })
}
