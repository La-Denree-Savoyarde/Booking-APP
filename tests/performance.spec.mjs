import { expect, test } from '@playwright/test'
import { date, fixture } from './fixture.mjs'
import { panel } from './servers.mjs'

test.use({ viewport: { width: 360, height: 780 }, hasTouch: true })

const tab = (page, name) => page.getByRole('link', { name, exact: true })
const dish = (page, i) => page.getByRole('switch', { name: 'Afficher Fondue ' + i + ' sur le site' })

async function tapVisibleTab(page, name) {
  // Locator.tap() scrolls a sticky footer toward the viewport center before tapping.
  const link = tab(page, name)
  await expect(link).toBeInViewport()
  const box = await link.boundingBox()
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(link).toHaveAttribute('aria-current', 'page')
}

test('menu returns to the same dish while a stale refresh is pending', async ({ page }) => {
  const state = await fixture(page, { dishCount: 200 })
  await page.goto(panel + '/#/carte')
  const target = dish(page, 108)
  await expect(target).toBeEnabled()
  await target.evaluate((button) => button.scrollIntoView({ block: 'center' }))
  const y = await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY))),
      ),
  )
  expect(y).toBeGreaterThan(0)
  await tapVisibleTab(page, 'Horaires')
  await expect(page.locator('h1')).toHaveText('Mes horaires')
  await tapVisibleTab(page, 'Carte')
  await expect(target).toBeInViewport()
  // Browsers round fractional scroll offsets differently when restoring the same pixel.
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThan(1)
  expect(state.menuReads).toBe(1)
  await tapVisibleTab(page, 'Horaires')
  await page.clock.setFixedTime(new Date('2026-12-19T09:00:35Z'))
  const gate = Promise.withResolvers()
  state.menuReady = gate.promise
  state.price = 1990
  try {
    await tapVisibleTab(page, 'Carte')
    await expect.poll(() => state.menuReads).toBe(2)
    await expect(target).toBeInViewport()
    await expect(target).toBeEnabled()
    await expect(page.getByText('Chargement…', { exact: true })).toHaveCount(0)
  } finally {
    gate.resolve()
  }
  await expect(page.getByRole('button', { name: 'Modifier Fondue 108', exact: true })).toContainText('19,90')
})

test('concurrent dish switches share one fresh check and keep separate writes', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(panel + '/#/carte')
  await expect(dish(page, 0)).toBeEnabled()
  const gate = Promise.withResolvers()
  state.menuReady = gate.promise
  try {
    await dish(page, 0).tap()
    await dish(page, 1).tap()
    await expect(dish(page, 0)).toHaveText('Envoi…')
    await expect(dish(page, 1)).toHaveText('Envoi…')
    expect(state.writes).toEqual([])
  } finally {
    gate.resolve()
  }
  await expect(dish(page, 0)).toHaveText('Masqué')
  await expect(dish(page, 1)).toHaveText('Masqué')
  expect(state.menuReads).toBe(2)
  expect(state.writes.sort()).toEqual(['/admin/menu/0', '/admin/menu/1'])
  state.price = 2290
  await dish(page, 2).tap()
  await expect(page.getByRole('alert')).toContainText('a changé')
  expect(state.menuReads).toBe(3)
  expect(state.writes).toHaveLength(2)
})

test('tab switches keep filters and share a session check, then recover a failed refresh', async ({
  page,
}) => {
  const state = await fixture(page)
  await page.goto(panel + '/#/carte')
  const search = page.getByRole('searchbox')
  await expect(dish(page, 0)).toBeEnabled()
  await search.fill('fondue 22')
  await page.getByLabel('Visibilité', { exact: true }).selectOption('visible')
  await expect(page.locator('.admin .toggle')).toHaveCount(1)
  const gate = Promise.withResolvers()
  let checks = 0
  await page.route('**/api/v1/auth/me', async (route) => {
    checks++
    await gate.promise
    await route.fallback()
  })
  try {
    await tapVisibleTab(page, 'Horaires')
    await expect.poll(() => checks).toBe(1)
    await page.clock.setFixedTime(new Date('2026-12-19T09:00:35Z'))
    state.breakMenu = true
    await tapVisibleTab(page, 'Carte')
    await expect(page.getByText('Carte en mémoire.', { exact: false })).toBeVisible()
    await expect(search).toHaveValue('fondue 22')
    await expect(page.getByLabel('Visibilité', { exact: true })).toHaveValue('visible')
    await expect(dish(page, 22)).toBeEnabled()
    expect(checks).toBe(1)
  } finally {
    gate.resolve()
  }
  state.breakMenu = false
  await page.getByRole('button', { name: 'Actualiser', exact: true }).tap()
  await expect(page.getByRole('status').filter({ hasText: 'Carte actualisée.' })).toBeVisible()
  await expect(page.getByText('Carte en mémoire.', { exact: false })).toHaveCount(0)
  expect(state.menuReads).toBe(3)
})

test('a late menu refresh cannot undo a confirmed visibility change', async ({ page }) => {
  const state = await fixture(page)
  await page.goto(panel + '/#/carte')
  await expect(dish(page, 0)).toBeEnabled()
  await tapVisibleTab(page, 'Horaires')
  await page.clock.setFixedTime(new Date('2026-12-19T09:00:35Z'))
  const gate = Promise.withResolvers()
  const started = Promise.withResolvers()
  await page.route(
    '**/api/v1/admin/menu',
    async (route) => {
      started.resolve()
      await gate.promise
      await route.fulfill({ json: { items: [] } })
    },
    { times: 1 },
  )
  try {
    await tapVisibleTab(page, 'Carte')
    await started.promise
    await dish(page, 0).tap()
    await expect(dish(page, 0)).toHaveText('Masqué')
    expect(state.writes).toEqual(['/admin/menu/0'])
  } finally {
    gate.resolve()
  }
  await page.waitForLoadState('networkidle')
  await expect(dish(page, 0)).toHaveText('Masqué')
})

test('idle preload respects role and keeps menu data private until navigation', async ({ page }) => {
  const modules = new Set()
  page.on('request', (request) => {
    const name = new URL(request.url()).pathname.match(/\/(MenuAdmin|ScheduleAdmin)-[^/]+\.js$/)?.[1]
    if (name) modules.add(name)
  })
  const state = await fixture(page, { role: 'employee' })
  await page.goto(panel)
  await expect(page.locator('.service-entry')).toBeVisible()
  await expect.poll(() => modules.has('ScheduleAdmin')).toBe(true)
  expect(modules.has('MenuAdmin')).toBe(false)
  state.role = 'admin'
  await page.reload()
  await expect.poll(() => modules.has('MenuAdmin')).toBe(true)
  expect(state.menuReads ?? 0).toBe(0)
})

test('large dish images use a small in-memory thumbnail and keep the original editor source', async ({
  page,
}) => {
  await fixture(page, { uploadId: '0' })
  let photoReads = 0
  await page.route('**/uploads/plat.jpg', (route) => {
    photoReads++
    return route.fulfill({ path: 'apps/site/public/icon-512.png', contentType: 'image/png' })
  })
  await page.goto(panel + '/#/carte')
  const row = page.getByRole('button', { name: 'Modifier Fondue 0', exact: true })
  const thumbnail = row.locator('canvas')
  await expect(thumbnail).toBeVisible()
  await expect(thumbnail).toHaveAttribute('width', '162')
  await expect(thumbnail).toHaveAttribute('height', '174')
  await expect(row.locator('img')).toHaveCount(0)
  const search = page.getByRole('searchbox')
  await search.fill('fondue 22')
  await expect(row).toHaveCount(0)
  await search.clear()
  await expect(thumbnail).toBeVisible()
  expect(photoReads).toBe(1)
  await row.tap()
  await expect(page.locator('dialog[open] img[src$="/uploads/plat.jpg"]')).toBeVisible()
})

test('selected day is usable before the rest of the month finishes', async ({ page }) => {
  const gate = Promise.withResolvers()
  const state = await fixture(page, { holdDay: '2026-12-18', dayReady: gate.promise })
  await page.goto(panel)
  try {
    await expect.poll(() => state.reads).toContain('2026-12-18')
    expect(state.reads[0]).toBe(date)
    await page.locator('.view-choice').tap()
    await expect(page.locator('.month')).toHaveAttribute('aria-busy', 'true')
    await expect(page.locator('.booking-list')).toContainText('Martin')
    await expect(page.getByRole('button', { name: 'Actualiser', exact: true })).toBeEnabled()
    await page.locator('.month button[aria-label*="20 décembre"]').tap()
    await expect(page.locator('.counts')).toContainText('0 couverts')
    await expect(page.locator('.month')).toHaveAttribute('aria-busy', 'true')
  } finally {
    gate.resolve()
  }
  await expect(page.locator('.month')).toHaveAttribute('aria-busy', 'false')
  expect(new Set(state.reads).size).toBe(31)
})

test('mobile search bounds rendering for 700 reservations and 200 dishes', async ({ page, browserName }) => {
  test.setTimeout(90000)
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  const state = await fixture(page, {
    dishCount: 200,
    delay: 300,
    bookingsForDay: (day) =>
      Array.from({ length: 100 }, (_, i) => ({
        id: day + '-' + i,
        booking_date: day,
        service_time: '12:00',
        customer_name: 'Hôte ' + i,
        customer_phone: '',
        table_label: 'T' + i,
        status: 'confirmed',
        party_size: 2,
        source: 'website',
      })),
  })
  await page.goto(panel)
  await expect(page.locator('.date-grid')).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('button', { name: 'Rechercher une réservation' }).tap()
  const input = page.getByRole('searchbox')
  await input.fill('hote')
  const results = page.locator('.calendar-search section')
  await expect(results.getByRole('status')).toContainText('700 résultats')
  await expect(results.locator('button:not(.more)')).toHaveCount(30)
  await results.getByRole('button', { name: 'Afficher plus de résultats' }).tap()
  await expect(results.locator('button:not(.more)')).toHaveCount(60)
  await input.fill('hote 98')
  await expect(results.locator('button')).toHaveCount(7)
  expect(state.reads).toHaveLength(7)
  await tab(page, 'Carte').tap()
  await expect(page.locator('.toggle')).toHaveCount(200)
  await page.getByRole('searchbox').fill('fondue 199')
  await expect(page.locator('.toggle')).toHaveCount(1)
  await expect(dish(page, 199)).toBeVisible()
  expect(state.menuReads).toBe(1)
  await tapVisibleTab(page, 'Réservations')
  await expect(input).toHaveValue('hote 98')
  await expect(results.locator('button')).toHaveCount(7)
  expect(state.reads).toHaveLength(7)
})
