import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { site, panel, built } from './servers.mjs'
import { date, fixture } from './fixture.mjs'

async function checkAxe(page) {
  if (await page.locator('.site-header').count()) {
    const audit = await new AxeBuilder({ page })
      .withRules([
        'landmark-banner-is-top-level',
        'landmark-contentinfo-is-top-level',
        'landmark-main-is-top-level',
        'landmark-no-duplicate-main',
        'landmark-unique',
        'role-img-alt',
        'label-content-name-mismatch',
        'color-contrast',
      ])
      .analyze()
    expect.soft(audit.violations.map((rule) => [rule.id, rule.nodes.map((node) => node.target)])).toEqual([])
  }
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const violations = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
  expect.soft(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])).toEqual([])
}
test('home links to booking and the bilingual FAQ', async ({ page }) => {
  await fixture(page)
  await page.goto(built)
  const booking = page.locator('.hero .cta')
  await expect(booking).toBeInViewport()
  await booking.click()
  await expect(page).toHaveURL(built + '/reserver/')
  await page.goBack()
  await page.locator('.faq-more').click()
  await expect(page).toHaveURL(built + '/faq/')
  const first = page.locator('.faq-page details').first()
  await first.locator('summary').press('Enter')
  await expect(first.locator('p')).toBeVisible()
  await page.locator('.header-actions [hreflang]').click()
  await expect(page).toHaveURL(built + '/en/faq/')
  await expect(page.locator('h1')).toHaveText('Frequently asked questions')
  await page.locator('.faq-page .cta').click()
  await expect(page).toHaveURL(built + '/en/book/')
})

test('season, technical failure, language and advance booking', async ({ page }) => {
  const state = await fixture(page)
  const hours = state.hours
  state.hours = []
  await page.goto(site)
  await expect(page.locator('.daily-hours')).toContainText('fêtes')
  await expect(page.locator('.dock .cta')).toHaveText('Réserver')
  await expect(page.locator('.hero .cta')).toHaveAttribute('href', '/reserver/')
  await expect(page.locator('.dock .cta')).toHaveAttribute('href', '/reserver/')
  await page.locator('.header-actions [hreflang]').click()
  await expect(page.locator('.daily-hours')).toContainText('holidays')
  await expect(page.locator('.dock .cta')).toHaveAttribute('href', '/en/book/')
  await expect(page.locator('.hero .cta')).toHaveAttribute('href', '/en/book/')
  await page.clock.setFixedTime(new Date('2027-01-20T09:00:00Z'))
  await page.reload()
  await expect(page.locator('.daily-hours')).toContainText('February')
  state.hours = hours
  state.closures = [{ start_date: '2027-01-01', end_date: '2027-02-03', reason: 'Congés' }]
  await page.reload()
  await expect(page.locator('.daily-hours')).toContainText(/Feb 4|4 Feb/)
  await page.locator('.dock .cta').click()
  await page.locator('form button:not([type])').click()
  await expect(page.locator('.calendar-header strong')).toContainText('February')
  await expect(page.locator('.calendar-grid button:enabled').first()).toHaveText('4')
  state.breakHours = true
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('unavailable')
  state.breakHours = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.locator('.guest-count')).toBeVisible()
})
test('50 photos, hidden and text-only dishes, lightbox and stale refresh', async ({ page }) => {
  const state = await fixture(page, { photos: true, delay: 350 })
  await page.goto(site + '/plats/')
  await expect(page.locator('.dish-photo')).toHaveCount(50)
  await expect(page.locator('.menu-section article')).toHaveCount(51)
  await expect(page.getByText('Fondue 51', { exact: true })).toHaveCount(0)
  const photo = page.locator('.dish-photo').first()
  await photo.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(photo).toBeFocused()
  await page.locator('.menu-links a').last().click()
  await expect(page.locator('.menu-section h2').last()).toBeFocused()
  state.breakMenu = true
  await page.locator('.dock a').nth(1).click()
  await page.locator('.dock a').first().click()
  await expect(page.getByRole('alert')).toContainText('Dernière mise à jour')
  await expect(page.locator('.dish-photo')).toHaveCount(50)
})
for (const status of ['confirmed', 'pending'])
  test('four steps, correction, receipt and cancel · ' + status, async ({ page }) => {
    await fixture(page, { status })
    await page.goto(site + '/en/book/')
    const submit = page.locator('form button:not([type])').last()
    async function choose() {
      await submit.click()
      const buttons = page.locator('.calendar-grid button:enabled')
      await buttons.first().press('ArrowRight')
      await expect(buttons.nth(1)).toBeFocused()
      await buttons.first().click()
      await submit.click()
    }
    await choose()
    await page.locator('[autocomplete=name]').fill('Test Martin')
    await page.locator('[type=email]').fill('demo@example.test')
    await page.locator('.booking-summary button').first().click()
    await choose()
    await expect(page.locator('[autocomplete=name]')).toHaveValue('Test Martin')
    await submit.click()
    await expect(page.locator('.receipt h1')).toHaveText(
      status === 'confirmed' ? 'Table confirmed' : 'Request received',
    )
    if (status === 'confirmed') {
      await page.getByRole('button', { name: 'Share details' }).click()
      expect(await page.evaluate(() => window.shared)).not.toMatch(/Martin|example.test/)
      expect(decodeURIComponent(await page.locator('[download]').getAttribute('href'))).toContain(
        'DTSTART:20261219T110000Z',
      )
    } else await expect(page.locator('[download]')).toHaveCount(0)
    await page.goto(site + '/cancel/mock')
    await page.getByRole('button', { name: 'Confirmer l’annulation' }).click()
    await expect(page.getByRole('status')).toContainText('annulée')
  })
test('an expired sitting needs an explicit new choice when the tab resumes', async ({ page }) => {
  const state = await fixture(page, { services: { 6: ['12:00', '13:30'] } })
  await page.goto(site + '/reserver/')
  const submit = page.locator('form button:not([type])')
  await submit.click()
  await page.locator('.calendar-grid button:enabled').first().click()
  await submit.click()
  await page.locator('[autocomplete=name]').fill('Test Martin')
  await page.clock.setFixedTime(new Date('2026-12-19T11:01:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('alert')).toContainText('passé')
  await expect(page.getByRole('radio')).not.toBeChecked()
  await expect(submit).toBeDisabled()
  await page.getByRole('radio').check()
  await submit.click()
  await expect(page.locator('[autocomplete=name]')).toHaveValue('Test Martin')
  expect(state.writes).toEqual([])
})

test('an open booking expires at the next minute without another schedule request', async ({ page }) => {
  const state = await fixture(page, { liveClock: true, services: { 6: ['13:30', '12:00', '12:00'] } })
  await page.clock.install({ time: new Date('2026-12-19T10:59:05Z') })
  await page.goto(site + '/reserver/')
  const submit = page.getByRole('button', { name: 'Continuer' })
  await submit.click()
  await page.locator('.calendar-grid button:enabled').first().click()
  await expect(page.getByRole('radio')).toHaveCount(2)
  await expect(page.getByRole('radio').first()).toHaveValue('12:00')
  await submit.click()
  await page.locator('[autocomplete=name]').fill('Test Martin')
  await page.clock.fastForward(56000)
  await expect(page.getByRole('alert')).toContainText('passé')
  await expect(page.getByRole('radio')).toHaveValue('13:30')
  await expect(page.getByRole('radio')).not.toBeChecked()
  await expect(submit).toBeDisabled()
  await page.getByRole('radio').check()
  await submit.click()
  await expect(page.locator('[autocomplete=name]')).toHaveValue('Test Martin')
  expect(state.scheduleReads).toBe(1)
  expect(state.writes).toEqual([])
})

test('published sittings without weekly hours agree across the public site and the staff calendar', async ({
  page,
}) => {
  await fixture(page, { hours: [], services: { 6: ['19:30'] } })
  await page.goto(panel)
  await expect(page.locator('.segments')).toContainText('19:30')
  await expect(page.locator('.date-grid .selected')).not.toHaveAccessibleName(/Fermé/)
  // An older booking remains visible even when that sitting is no longer offered.
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.locator('dialog[open] select option')).toHaveText(['19:30'])
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.locator('dialog[open] select')).toHaveValue('19:30')
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await page.getByRole('link', { name: 'Horaires' }).click()
  await expect(page.locator('.today')).toContainText('19:30')
  await page.goto(site)
  await expect(page.locator('.daily-hours')).toContainText('19 h 30')
  await page.locator('.hero .cta').click()
  await page.getByRole('button', { name: 'Continuer' }).click()
  await page.getByRole('button', { name: /19 décembre 2026/ }).click()
  await expect(page.getByRole('radio')).toHaveCount(1)
  await expect(page.getByRole('radio')).toHaveValue('19:30')
})

test('staff booking respects explicit empty sittings and exceptional closures with legacy hours', async ({
  page,
}) => {
  const state = await fixture(page, { services: { 6: [] } })
  await page.goto(panel)
  const add = page.getByRole('button', { name: 'Ajouter', exact: true })
  await add.click()
  const times = page.locator('dialog[open] select option')
  await expect(times).toHaveText(['Aucun service disponible'])
  await expect(page.locator('.date-grid .selected')).not.toHaveAttribute('aria-label', /Fermé/)
  await page.getByRole('dialog').getByLabel('Nom', { exact: true }).fill('Test Martin')
  await expect(page.getByRole('button', { name: 'Ajouter et confirmer' })).toBeDisabled()
  state.services = undefined
  state.closures = [{ start_date: date, end_date: date, reason: 'Congés' }]
  await page.reload()
  await expect(page.locator('.date-grid .selected')).toHaveAccessibleName(/Fermé/)
  await add.click()
  await expect(times).toHaveText(['Aucun service disponible'])
  await page.locator('dialog[open] input[type=date]').fill('2026-12-20')
  await expect(times).toHaveText(['12:00'])
  await page.getByRole('dialog').getByLabel('Nom', { exact: true }).fill('Test Martin')
  await expect(page.getByRole('button', { name: 'Ajouter et confirmer' })).toBeEnabled()
  expect(state.writes).toEqual([])
})

test('a phone booking never moves silently to the next sitting', async ({ page }) => {
  const state = await fixture(page, { liveClock: true, services: { 6: ['12:00', '13:30'] } })
  await page.clock.install({ time: new Date('2026-12-19T10:59:05Z') })
  await page.goto(panel)
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const times = dialog.getByRole('combobox')
  const submit = dialog.getByRole('button', { name: 'Ajouter et confirmer' })
  await expect(times).toHaveValue('12:00')
  await dialog.getByLabel('Nom', { exact: true }).fill('Martin')
  await page.clock.fastForward(56000)
  await expect(times).toHaveValue('')
  await expect(times.locator('option:enabled')).toHaveText(['13:30'])
  await expect(submit).toBeDisabled()
  await times.selectOption('13:30')
  await expect(submit).toBeEnabled()
  expect(state.writes).toEqual([])
})

test('rejected reservations stay in history but are excluded from daily service', async ({ page }) => {
  const state = await fixture(page, { status: 'rejected' })
  await page.goto(panel)
  await expect(page.locator('.booking-list')).toContainText('Refusée')
  await expect(page.locator('.counts')).toContainText('0 dossiers actifs')
  await page.locator('.booking-list button').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Annuler la réservation' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await page.locator('.service-entry').click()
  await expect(page.locator('.daily-service')).toContainText('Aucune réservation active')
  await expect(page.locator('.service-list')).toHaveCount(0)
  expect(state.writes).toEqual([])
})

test('completed reservations keep their covers without offering cancellation', async ({ page }) => {
  const state = await fixture(page, { status: 'completed' })
  await page.goto(panel)
  await expect(page.locator('.counts')).toContainText('4 couverts')
  await page.locator('.booking-list button').click()
  await expect(page.getByRole('dialog')).toContainText('Terminée')
  await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(1)
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await page.locator('.service-entry').click()
  await page.locator('.service-list button').click()
  await expect(page.getByRole('dialog')).toContainText('Terminée')
  await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(1)
  expect(state.writes).toEqual([])
})

test('a service refresh removes obsolete actions from an open reservation', async ({ page }) => {
  const state = await fixture(page, { liveClock: true, status: 'pending' })
  await page.clock.install({ time: new Date('2026-12-19T09:00:05Z') })
  await page.goto(panel)
  await page.locator('.service-entry').click()
  await page.locator('.service-list button').click()
  await expect(page.getByRole('button', { name: 'Confirmer', exact: true })).toBeVisible()
  state.status = 'completed'
  await page.clock.fastForward(56000)
  await expect(page.getByRole('dialog')).toContainText('Terminée')
  await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(1)
  expect(state.writes).toEqual([])
})

test('a failed calendar day distinguishes missing, cached and empty bookings', async ({ page }) => {
  const state = await fixture(page, { failDay: date })
  await page.goto(panel)
  const refresh = page.getByRole('button', { name: 'Actualiser', exact: true })
  await expect(page.getByText(/Réservations indisponibles pour cette date/)).toBeVisible()
  await expect(page.locator('.counts')).toHaveCount(0)
  await expect(page.getByText(/Aucune réservation pour cette sélection/)).toHaveCount(0)
  state.failDay = undefined
  await refresh.click()
  await expect(page.locator('.counts')).toContainText('4 couverts')
  state.failDay = date
  await refresh.click()
  await expect(page.getByText(/Données en mémoire, actualisation impossible/)).toBeVisible()
  await expect(page.locator('.counts')).toContainText('4 couverts')
  await page.getByRole('button', { name: /18 décembre 2026/ }).click()
  await expect(page.locator('.counts')).toContainText('0 couverts')
  await expect(page.getByText(/Aucune réservation pour cette sélection/)).toBeVisible()
  await page.context().setOffline(true)
  await expect(page.locator('.connection')).toContainText('Hors connexion')
  await page.getByRole('button', { name: 'Semaine suivante' }).click()
  await expect(page.getByText(/Aucune donnée en mémoire/)).toBeVisible()
  await expect(page.locator('.counts')).toHaveCount(0)
})

test('service reads the day on every minute even with a warm cache', async ({ page }) => {
  const state = await fixture(page, { liveClock: true })
  await page.clock.install({ time: new Date('2026-12-19T09:00:15Z') })
  await page.goto(panel)
  await page.locator('.booking-list').waitFor()
  await page.locator('.service-entry').click()
  await page.locator('.service-list').waitFor()
  for (const count of [2, 3]) {
    await page.clock.fastForward(count === 2 ? 46000 : 60000)
    await expect.poll(() => state.reads.filter((day) => day === date).length).toBe(count)
    await expect(page.locator('.sync button')).toBeEnabled()
  }
})

test('calendar caching, service focus, partial network failure and session expiry', async ({ page }) => {
  const state = await fixture(page, { failDay: '2026-12-18' })
  await page.goto(panel)
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await expect(page.getByRole('alert')).toContainText('incomplet')
  expect(state.reads[0]).toBe(date)
  await page.locator('.view-choice').click()
  await expect.poll(() => new Set(state.reads).size).toBe(31)
  await expect(page.locator('.month [data-day]')).toHaveCount(31)
  await expect(page.locator('.month .selected')).toHaveAccessibleName(/19 décembre 2026 · Réservations/)
  await expect(page.locator('.month .selected .dot')).toBeVisible()
  await page.locator('.service-entry').click()
  await expect(page.locator('.daily-service h1')).toBeFocused()
  expect(state.reads.filter((d) => d === date)).toHaveLength(1)
  await page.getByRole('button', { name: 'Rechercher une réservation' }).click()
  await page.getByRole('searchbox').fill('s03')
  await expect(page.locator('.service-list')).toContainText('Martin')
  await page.context().setOffline(true)
  await expect(page.locator('.connection')).toContainText('Hors connexion')
  await expect(page.locator('.service-list')).toContainText('Martin')
  await page.context().setOffline(false)
  await expect.poll(() => state.reads.filter((d) => d === date).length).toBeGreaterThan(1)
  await page.getByRole('button', { name: 'Calendrier' }).click()
  await expect(page.locator('.service-entry')).toBeFocused()
  await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled()
  // Expire the session after background reads so the explicit refresh triggers the 401.
  await expect(page.locator('.date-grid')).toHaveAttribute('aria-busy', 'false')
  state.expired = true
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click({ timeout: 8000 })
  await expect(page.locator('h1')).toHaveText('Connexion')
  await expect(page.getByText(/Martin/)).toHaveCount(0)
})
test('employee cannot edit menu or hours', async ({ page }) => {
  await fixture(page, { role: 'employee' })
  await page.goto(panel + '/#/carte')
  await expect(page.locator('.service-entry')).toBeVisible()
  await expect(page.locator('.service-nav')).not.toContainText('Carte')
  await page.getByRole('link', { name: 'Horaires' }).click()
  await expect(page.locator('h1')).toHaveText('Mes horaires')
  await expect(page.getByRole('button', { name: /Modifier/ })).toHaveCount(0)
})
test('the staff preview matches public menu sections and dish order', async ({ page }) => {
  await fixture(page)
  await page.goto(site + '/plats/')
  const headings = page.locator('.menu-section h2')
  await expect(headings).toHaveCount(2)
  const names = await headings.allTextContents()
  const titles = await page.locator('.menu-section article strong').allTextContents()
  expect(titles).toHaveLength(51)
  await page.goto(panel + '/#/carte')
  await page.getByRole('button', { name: 'Aperçu public' }).click()
  await expect(page.locator('section.note h3')).toHaveText(names)
  await expect(page.locator('section.note p strong')).toHaveText(titles)
})

test('a stale menu edit cannot overwrite a newer price', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(panel + '/#/carte')
  await page.getByRole('button', { name: 'Modifier Fondue 0', exact: true }).click()
  await page.getByLabel('Nom', { exact: true }).fill('Nouvelle fondue')
  state.price = 1900
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('a changé')
  expect(state.writes).toEqual([])
})

test('a lost receipt does not cause an automatic or accidental duplicate', async ({ page }) => {
  const state = await fixture(page, { lostReceipt: true })
  await page.goto(site + '/reserver/')
  const submit = page.locator('form button:not([type])')
  await submit.click()
  await page.locator('.calendar-grid button:enabled').first().click()
  await submit.click()
  await page.locator('[autocomplete=name]').fill('Test Martin')
  await page.locator('[type=email]').fill('demo@example.test')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Envoi non confirmé')
  page.once('dialog', (dialog) => dialog.dismiss())
  await submit.click()
  expect(state.writes).toEqual(['/bookings'])
  state.lostReceipt = false
  page.once('dialog', (dialog) => dialog.accept())
  await submit.click()
  await expect(page.locator('.receipt')).toBeVisible()
  expect(state.writes).toEqual(['/bookings', '/bookings'])
})

test('admin removes only the photo after confirmation and can retry', async ({ page }) => {
  const state = await fixture(page, { uploadId: '0', failPhoto: true })
  await page.route('**/uploads/plat.jpg', (route) => route.fulfill({ path: 'apps/site/public/icon-512.png' }))
  await page.goto(panel + '/#/carte')
  const dish = page.getByRole('button', { name: 'Modifier Fondue 0', exact: true })
  await dish.click()
  const remove = page.getByRole('button', { name: 'Supprimer la photo' })
  page.once('dialog', (dialog) => dialog.dismiss())
  await remove.click()
  expect(state.writes).toEqual([])
  page.once('dialog', (dialog) => dialog.accept())
  await remove.click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.locator('dialog img.preview')).toBeVisible()
  state.failPhoto = false
  page.once('dialog', (dialog) => dialog.accept())
  await remove.click()
  await expect(remove).toHaveCount(0)
  expect(state.writes).toEqual(['/admin/menu/0/photo', '/admin/menu/0/photo'])
  await page.reload()
  await expect(dish).toBeVisible()
  await expect(dish.locator('img')).toHaveCount(0)
})
test('admin retries a failed photo upload without duplicating the dish', async ({ page }) => {
  const state = await fixture(page, { failPhoto: true })
  await page.route('**/uploads/plat.jpg', (route) => route.fulfill({ path: 'apps/site/public/icon-512.png' }))
  await page.goto(panel + '/#/carte')
  await page
    .getByRole('button', { name: /Ajouter$/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nom').fill('Test')
  await dialog.locator('select').selectOption({ index: 1 })
  await dialog.getByLabel('Prix').fill('10')
  await dialog.locator('input[capture]').setInputFiles('apps/site/public/icon-512.png')
  const save = dialog.getByRole('button', { name: 'Enregistrer' })
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('Envoi de la photo non confirmé')
  state.failPhoto = false
  await save.click()
  await expect(dialog).toBeHidden()
  expect(state.writes).toEqual(['/admin/menu', '/admin/menu/new/photo', '/admin/menu/new/photo'])
})
test('large camera photos keep the 3:2 crop and release the preview on cancel', async ({ page }) => {
  await fixture(page)
  await page.goto(panel + '/#/carte')
  await page.getByRole('button', { name: 'Modifier Fondue 0', exact: true }).click()
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 4032
    canvas.height = 3024
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#105949'
    ctx.fillRect(0, 0, 4032, 3024)
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  await page
    .locator('input[capture]')
    .setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') })
  const frame = page.locator('dialog canvas')
  await expect(frame).toHaveAttribute('width', '900')
  await expect(frame).toHaveAttribute('height', '600')
  await page.getByRole('button', { name: 'Annuler le choix' }).click()
  await expect(frame).toHaveCount(0)
})

test('admin crops and uploads a dish photo and reviews published hours', async ({ page }) => {
  const state = await fixture(page)
  await page.route('**/uploads/plat.jpg', async (route) => {
    if (!state.image) {
      const data = await page.evaluate(() => window.uploadedPhoto)
      state.image = Buffer.from(data.split(',')[1], 'base64')
    }
    await route.fulfill({ contentType: 'image/jpeg', body: state.image })
  })
  // WebKit omits file bytes from intercepted multipart requests. Read the
  // browser's serialized request before Playwright intercepts it.
  await page.addInitScript(() => {
    const send = window.fetch
    window.fetch = async (url, options) => {
      if (options?.body instanceof FormData && String(url).endsWith('/photo')) {
        const request = new Request(url, options)
        const photo = (await request.clone().formData()).get('photo')
        window.uploadedPhoto = await new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.readAsDataURL(photo)
        })
        return send(request)
      }
      return send(url, options)
    }
  })
  await page.goto(panel + '/#/carte')
  await page.getByRole('button', { name: 'Modifier Fondue 0', exact: true }).click()
  await page.locator('input[type=file]:not([capture])').setInputFiles('apps/site/public/icon-512.png')
  await page.getByLabel('Zoom').fill('1.5')
  const frame = page.locator('dialog canvas')
  const pixels = () => frame.evaluate((canvas) => canvas.toDataURL())
  const before = await pixels()
  const box = await frame.boundingBox()
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + 80, box.y + 80)
  await page.mouse.up()
  await expect.poll(pixels).not.toEqual(before)
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await page.getByRole('button', { name: 'Aperçu public' }).click()
  await expect(page.locator('section.note img')).toHaveCount(1)
  expect(state.writes).toEqual(['/admin/menu/0/photo'])
  expect(state.menuReads).toBe(2) // Initial read and preflight. No reload after upload.
  expect(state.upload.method()).toBe('POST')
  expect(state.upload.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/)
  const data = await page.evaluate(() => window.uploadedPhoto)
  expect(data).toMatch(/^data:image\/jpeg;base64,.+/)
  await expect.poll(() => !!state.image).toBe(true)
  await page.reload()
  const image = page.locator('.admin img[src$="/uploads/plat.jpg"]').first()
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('link', { name: 'Horaires' }).click()
  await page.getByRole('button', { name: /Vendredi.*Modifier/ }).click()
  await page.locator('input[type=time]').last().fill('15:00')
  await expect(page.locator('dialog .note')).toContainText('15:00')
  await page.getByRole('button', { name: 'Publier ces horaires' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(state.writes).toEqual(['/admin/menu/0/photo', '/admin/schedule/hours'])
})
test('responsive layouts and axe', async ({ page }) => {
  test.setTimeout(100000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (/hydration/i.test(msg.text())) errors.push(msg.text())
  })
  await fixture(page)
  for (const [url, target] of [
    [built, '[data-v-app] .daily-hours'],
    [built + '/faq/', '.faq-page details'],
    [built + '/en/faq/', '.faq-page details'],
    [built + '/plats/', '[data-v-app] .menu-section'],
    [built + '/reserver/', '.guest-count'],
    [panel, '.service-entry'],
  ]) {
    await page.goto(url)
    await page.locator(target).first().waitFor()
    for (const [width, height] of [
      [320, 568],
      [360, 800],
      [390, 844],
      [393, 852],
      [412, 915],
      [440, 956],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth), url + ' at ' + width)
        .toBeLessThanOrEqual(width + 1)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    if (test.info().project.name === 'chromium') await checkAxe(page)
    const style = await page.addStyleTag({ content: 'html { font-size:200% !important }' })
    expect
      .soft(await page.evaluate(() => document.documentElement.scrollWidth), url + ' zoom')
      .toBeLessThanOrEqual(391)
    await style.evaluate((el) => el.remove())
  }
  expect(errors).toEqual([])
})
test('staff actions stay aligned and labels fit on narrow screens', async ({ page }) => {
  await fixture(page)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(panel)
  const refresh = page.getByRole('button', { name: 'Actualiser', exact: true })
  const add = page.getByRole('button', { name: 'Ajouter', exact: true })
  await expect(refresh).toBeEnabled()
  const centerY = async (locator) => {
    const box = await locator.boundingBox()
    return box.y + box.height / 2
  }
  const singleLine = async (locator) => {
    const lines = await locator.evaluate((el) => {
      const range = document.createRange()
      const label = [...el.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
      )
      range.selectNodeContents(label ?? el)
      return range.getClientRects().length
    })
    expect(lines).toBe(1)
  }
  await singleLine(page.locator('.booking-view h1'))
  await singleLine(add)
  expect(await centerY(add)).toBeCloseTo(await centerY(refresh), 0)
  await add.click()
  const close = page.getByRole('button', { name: 'Fermer', exact: true })
  await singleLine(close)
  const submit = page.getByRole('button', { name: 'Ajouter et confirmer' })
  await expect(submit).toBeDisabled()
  await expect(submit).toHaveCSS('background-color', 'rgb(16, 89, 73)')
  await expect(close).toHaveCSS('min-height', '44px')
  await close.click()
  await page.getByRole('link', { name: 'Horaires' }).click()
  await page.getByRole('button', { name: /Vendredi.*Modifier/ }).click()
  await page.getByRole('button', { name: /Ajouter un autre service/ }).click()
  const remove = page.getByRole('button', { name: 'Retirer le service 1' })
  expect(await centerY(remove)).toBeCloseTo(await centerY(page.locator('input[type=time]').first()), 0)
  await close.click()
  await page.getByRole('button', { name: /Fermer pour un jour/ }).click()
  await singleLine(close)
})

test('booking controls are centered and recovery actions have space between them', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(site + '/reserver/')
  const guests = page.locator('.guest-count')
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    const minus = await guests.locator('button').first().boundingBox()
    const plus = await guests.locator('button').last().boundingBox()
    const next = await page.locator('form button:not([type])').boundingBox()
    expect(minus.x).toBeCloseTo(next.x, 0)
    expect(plus.x + plus.width).toBeCloseTo(next.x + next.width, 0)
    expect(plus.y).toBeCloseTo(minus.y, 0)
  }
  state.breakHours = true
  await page.setViewportSize({ width: 320, height: 640 })
  await page.reload()
  const retry = await page.getByRole('button', { name: 'Réessayer' }).boundingBox()
  const menu = await page.getByRole('link', { name: 'Consulter la carte' }).boundingBox()
  expect(Math.max(menu.x - retry.x - retry.width, menu.y - retry.y - retry.height)).toBeGreaterThanOrEqual(8)
})

test('navigation and account menus can be closed with Escape', async ({ page }) => {
  await fixture(page)
  for (const [url, selector] of [
    [site, '.site-menu'],
    [panel, '.account'],
  ]) {
    await page.goto(url)
    const trigger = page.locator(selector + ' summary')
    await trigger.press('Enter')
    await expect(page.locator(selector + ' div').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(selector + ' div').first()).not.toBeVisible()
    await expect(trigger).toBeFocused()
  }
})
test.describe('installed app', () => {
  test.use({ serviceWorkers: 'allow' })
  test('static shell starts offline, with no private API entries', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Service worker inspection uses Chromium')
    await fixture(page)
    await page.goto(panel)
    await page.locator('.service-entry').waitFor()
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await page.locator('.service-entry').waitFor()
    const keys = await page.evaluate(async () => {
      const entries = await Promise.all(
        (await caches.keys()).map(async (key) => (await caches.open(key)).keys()),
      )
      return entries.flat().map((r) => r.url)
    })
    expect(keys.some((url) => url.includes('index.html'))).toBeTruthy()
    expect(keys.some((url) => url.includes('/api/'))).toBeFalsy()
    await page.context().setOffline(true)
    await page.reload()
    await expect(page.locator('.connection')).toContainText('Hors connexion')
    await expect(page.getByText(/Martin/)).toHaveCount(0)
    await page.context().setOffline(false)
    await expect(page.locator('.service-entry')).toBeVisible()
  })
})
test('service releases wake lock and rolls over at Paris midnight', async ({ page }) => {
  const state = await fixture(page, { liveClock: true })
  await page.clock.install({ time: new Date('2026-12-19T22:59:25Z') })
  await page.addInitScript(() => {
    window.locksHeld = 0
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        async request() {
          const sentinel = new EventTarget()
          window.locksHeld++
          sentinel.release = async () => {
            window.locksHeld--
            sentinel.released = true
            sentinel.dispatchEvent(new Event('release'))
          }
          return sentinel
        },
      },
    })
  })
  await page.goto(panel)
  await page.locator('.service-entry').click()
  await page.getByLabel('Garder l’écran allumé').check()
  await expect.poll(() => page.evaluate(() => window.locksHeld)).toBe(1)
  await expect(page.locator('.service-list')).toContainText('Martin')
  state.reads.length = 0
  await page.clock.fastForward(42000)
  await expect(page.locator('.service-card p')).toContainText('20 décembre')
  await expect(page.locator('.service-list')).toHaveCount(0)
  await page.getByRole('button', { name: 'Calendrier' }).click()
  await expect.poll(() => page.evaluate(() => window.locksHeld)).toBe(0)
})
test('calendar search finds a loaded customer on another date without fetching more days', async ({
  page,
}) => {
  const state = await fixture(page, {
    extraBooking: {
      id: 'guest',
      customer_name: 'Inès Roy',
      customer_phone: '+33 6 12 34 56 78',
      booking_date: '2026-12-18',
      service_time: '12:00',
      party_size: 2,
      status: 'confirmed',
      source: 'phone',
    },
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(panel)
  await expect.poll(() => state.reads.length).toBe(7)
  await page.getByRole('button', { name: 'Rechercher une réservation' }).click()
  const search = page.getByRole('searchbox')
  await expect(search).toBeFocused()
  await search.fill('ines')
  const result = page.getByRole('button', { name: /Inès Roy/ })
  await expect(result).toContainText('18 déc.')
  await search.fill('0612345678')
  await result.click()
  await expect(page.getByRole('dialog')).toContainText('Inès Roy')
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await search.press('Escape')
  await expect(search).toHaveCount(0)
  await expect(page.locator('.booking-list')).toContainText('Inès Roy')
  expect(state.reads).toHaveLength(7)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('service overview separates current and next and groups guests by table', async ({ page }) => {
  await fixture(page, { services: { 6: ['12:00', '13:30'] } })
  await page.clock.setFixedTime(new Date(date + 'T11:01:00Z'))
  await page.goto(panel)
  await page.locator('.service-entry').click()
  await expect(page.locator('.sittings section').first()).toContainText('4 couverts confirmés')
  await expect(page.locator('.sittings section').first()).toContainText('Service en cours')
  await expect(page.locator('.sittings section').last()).toContainText('13:30')
  await page.getByRole('button', { name: 'Par table' }).click()
  await expect(page.getByRole('heading', { name: 'Table S03' })).toBeVisible()
  await expect(page.locator('.service-list')).toContainText('12:00')
  await page.getByRole('button', { name: 'Par heure' }).click()
  await expect(page.locator('.service-list')).toContainText('Table S03')
})

test('a lost phone response is checked against the submitted day before any retry', async ({ page }) => {
  const state = await fixture(page, { lostCreation: true })
  await page.goto(panel)
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nom', { exact: true }).fill('Inès Roy')
  await dialog.getByRole('button', { name: 'Ajouter et confirmer' }).click()
  await expect(dialog.getByRole('status')).toContainText('Doublon possible')
  state.failDay = date
  await dialog.getByRole('button', { name: 'Vérifier de nouveau' }).click()
  await expect(dialog.getByRole('status')).toContainText('Vérification impossible')
  await expect(dialog.getByRole('button', { name: 'Vérifier avant de renvoyer' })).toBeDisabled()
  await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Inès Roy')
  state.failDay = undefined
  await dialog.getByRole('button', { name: 'Vérifier de nouveau' }).click()
  await dialog.getByRole('button', { name: /Voir la journée/ }).click()
  await expect(page.locator('.booking-list')).toContainText('Inès Roy')
  expect(state.writes).toEqual(['/staff/bookings'])
})

test('calendar skeleton only replaces missing data and the service selector follows the active time', async ({
  page,
}) => {
  const { promise, resolve } = Promise.withResolvers()
  await fixture(page, { holdDay: date, dayReady: promise, services: { 6: ['12:00', '13:30', '19:00'] } })
  await page.goto(panel)
  try {
    await expect(page.locator('.loading-rows')).toBeVisible()
  } finally {
    resolve()
  }
  await expect(page.locator('.loading-rows')).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 680 })
  const service = page.getByRole('group', { name: 'Service', exact: true })
  const lunch = service.getByRole('button', { name: /^Midi/ })
  await lunch.click()
  await expect(page.locator('.booking-list')).toContainText('Martin')
  const times = page.getByRole('group', { name: 'Créneau', exact: true })
  await times.getByRole('button', { name: '13:30' }).click()
  await expect(page.locator('.booking-list')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.locator('dialog[open] select')).toHaveValue('13:30')
  await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await times.getByRole('button', { name: 'Tous' }).click()
  await expect(page.locator('.booking-list')).toContainText('Martin')
  const selected = service.getByRole('button', { name: /Soir.*19:00/ })
  await selected.click()
  await expect(times).toHaveCount(0)
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.booking-list')).toHaveCount(0)
  const marker = page.locator('.segments span')
  await expect(marker).toBeVisible()
  expect((await selected.boundingBox()).y).toBe(
    (await page.getByRole('button', { name: 'Journée', exact: true }).boundingBox()).y,
  )
  const bounds = await selected.boundingBox()
  const highlight = await marker.boundingBox()
  for (const key of ['x', 'y', 'width', 'height']) expect(highlight[key]).toBeCloseTo(bounds[key], 1)
  await page.getByRole('button', { name: 'Journée', exact: true }).click()
  await expect(page.locator('.booking-list')).toContainText('Martin')
})

test.describe('staff touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 780 } })

  test('navigation slides between tabs without a native tap overlay', async ({ page, browserName }) => {
    await fixture(page, { services: { 6: ['12:00', '19:00'] } })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(panel)
    const marker = page.locator('.nav-marker')
    const menu = page.getByRole('link', { name: 'Carte', exact: true })
    const hours = page.getByRole('link', { name: 'Horaires' })
    const lunch = page.getByRole('button', { name: /^Midi/ })
    await expect(lunch).toBeVisible()
    if (browserName === 'chromium') {
      for (const control of [menu, lunch, page.getByRole('button', { name: 'Ajouter', exact: true })]) {
        await expect(control).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)')
      }
    }
    await lunch.tap()
    await expect(lunch).toHaveAttribute('aria-pressed', 'true')
    await expect(marker).toHaveCSS('transition-property', 'transform')
    await expect(marker).not.toHaveCSS('transition-duration', '0s')
    for (const link of [menu, hours]) {
      await link.tap()
      await expect(link).toHaveAttribute('aria-current', 'page')
      await expect
        .poll(async () => Math.abs((await link.boundingBox()).x - (await marker.boundingBox()).x))
        .toBeLessThan(0.1)
      expect((await marker.boundingBox()).width).toBeCloseTo((await link.boundingBox()).width, 1)
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(marker).toHaveCSS('transition-duration', '0s')
    await expect(page.getByRole('heading', { name: 'Mes horaires' })).toBeVisible()
    await hours.focus()
    await page.keyboard.press('Shift+Tab')
    // WebKit can skip links during tab traversal. Check keyboard focus and activation there too.
    if (browserName === 'webkit') await menu.focus()
    await expect(menu).toBeFocused()
    await expect(menu).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('Enter')
    await expect(menu).toHaveAttribute('aria-current', 'page')
  })

  test('a slow visibility save leaves the menu in place and other switches usable', async ({ page }) => {
    const { promise, resolve } = Promise.withResolvers()
    const state = await fixture(page, { holdDish: '10', dishReady: promise, photos: true })
    await page.goto(panel + '/#/carte')
    const toggle = page.getByRole('switch', { name: 'Afficher Fondue 10 sur le site' })
    const next = page.getByRole('switch', { name: 'Afficher Fondue 11 sur le site' })
    const image = page.getByRole('button', { name: 'Modifier Fondue 10', exact: true }).locator('img')
    await expect(toggle).toBeEnabled()
    await toggle.evaluate((button) => button.scrollIntoView({ block: 'center' }))
    const before = await toggle.boundingBox()
    const scroll = await page.evaluate(() => window.scrollY)
    expect(scroll).toBeGreaterThan(0)
    try {
      await toggle.tap()
      await expect(toggle).toHaveAttribute('aria-checked', 'false')
      await expect(toggle).toHaveAttribute('aria-busy', 'true')
      await expect(page.getByText('Chargement…', { exact: true })).toHaveCount(0)
      await expect(next).toBeEnabled()
      await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeEnabled()
      await expect.poll(() => state.writes.length).toBe(1)
      await page.touchscreen.tap(before.x + 10, before.y + 10)
      await next.tap()
      await expect(next).toHaveText('Masqué')
      await expect(toggle).toHaveText('Envoi…')
      expect(await toggle.boundingBox()).toEqual(before)
    } finally {
      resolve()
    }
    await expect(toggle).toHaveText('Masqué')
    await expect(image).toHaveAttribute('src', '/icon-192.png?item=10')
    expect(await toggle.evaluate((button) => button.scrollWidth <= button.clientWidth)).toBe(true)
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll)
    expect(await toggle.boundingBox()).toEqual(before)
    expect(state.writes).toEqual(['/admin/menu/10', '/admin/menu/11'])
    expect(state.menuReads).toBe(3)
  })
})

test('visibility rolls back on refusal and reconciles a lost response without replay', async ({ page }) => {
  const state = await fixture(page, { refuseDish: '0' })
  await page.goto(panel + '/#/carte')
  const toggle = page.getByRole('switch', { name: 'Afficher Fondue 0 sur le site' })
  await toggle.click()
  await expect(page.getByRole('alert')).toContainText('refusé')
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  state.refuseDish = undefined
  state.loseDishResponse = '0'
  await toggle.click()
  await expect(toggle).toHaveText('Masqué')
  await expect(page.getByRole('alert')).toHaveCount(0)
  state.price = 1990
  await page.getByRole('switch', { name: 'Afficher Fondue 1 sur le site' }).click()
  await expect(page.getByRole('alert')).toContainText('a changé')
  await expect(page.getByRole('button', { name: 'Modifier Fondue 1', exact: true })).toContainText('19,90')
  expect(state.writes).toEqual(['/admin/menu/0', '/admin/menu/0'])
})

test('motion preferences govern the dish menu and the visibility switch', async ({ page }) => {
  const state = await fixture(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(panel + '/#/carte')
  const actions = page.getByRole('button', { name: 'Actions pour Fondue 0', exact: true })
  await actions.click()
  const menu = page.locator('.dish-actions')
  await expect(menu).toBeVisible()
  await expect(menu).not.toHaveCSS('animation-name', 'none')
  const toggle = page.getByRole('switch', { name: 'Afficher Fondue 0 sur le site' })
  await toggle.click()
  await expect(menu).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(toggle).toHaveText('Masqué')
  expect(state.writes).toEqual(['/admin/menu/0'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await actions.click()
  await expect(menu).toHaveCSS('animation-name', 'none')
  await expect(toggle.locator('span')).toHaveCSS('transition-duration', '0s')
})

test('dish actions support keyboard, interrupted hold and a single deliberate deletion', async ({ page }) => {
  const state = await fixture(page)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto(panel + '/#/carte')
  const more = page.getByRole('button', { name: 'Actions pour Fondue 0', exact: true })
  await more.click()
  const edit = page.getByRole('button', { name: 'Modifier', exact: true })
  await edit.press('Escape')
  await expect(more).toBeFocused()
  await more.click()
  await page.getByRole('button', { name: 'Supprimer…', exact: true }).click()
  const remove = page.getByRole('button', { name: 'Supprimer le plat', exact: true })
  await expect(remove).toBeFocused()
  page.once('dialog', (d) => d.dismiss())
  await remove.press('Enter')
  await remove.hover()
  await page.mouse.down()
  await page.mouse.move(0, 0)
  await page.mouse.up()
  expect(state.writes).toEqual([])
  await remove.hover()
  await page.mouse.down()
  await expect(remove).toContainText('Relâchez')
  expect(state.writes).toEqual([])
  await page.mouse.up()
  await expect(more).toHaveCount(0)
  expect(state.writes).toEqual(['/admin/menu/0'])
})

test('only the saved day is reloaded after confirming a reservation', async ({ page }) => {
  const state = await fixture(page, { status: 'pending' })
  await page.goto(panel)
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled()
  await expect(page.locator('.date-grid')).toHaveAttribute('aria-busy', 'false')
  state.reads.length = 0
  await page.locator('.booking-list button').click()
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click()
  await expect(page.locator('.booking-list')).toContainText('Confirm')
  expect(state.reads).toEqual([date])
})

test('the staff session requires the correct second factor and clears on logout', async ({ page }) => {
  const state = await fixture(page, { expired: true, mfa: true })
  await page.goto(panel)
  await page.getByLabel('Identifiant').fill('demo')
  await page.getByLabel('Mot de passe').fill('example')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  const code = page.getByLabel('Code de vérification')
  await code.fill('000000')
  await page.getByRole('button', { name: 'Vérifier le code' }).click()
  await expect(page.getByRole('alert')).toContainText('incorrect')
  expect(state.reads).toHaveLength(0)
  await code.fill('123456')
  await page.getByRole('button', { name: 'Vérifier le code' }).click()
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await page.locator('.account summary').click()
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page.getByLabel('Identifiant')).toBeVisible()
  await expect(page.getByText(/Martin/)).toHaveCount(0)
  expect(state.expired).toBe(true)
})
