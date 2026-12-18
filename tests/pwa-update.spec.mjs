import { createServer } from 'node:http'
import { test, expect } from '@playwright/test'
import { panel } from './servers.mjs'

// Give each test its own service worker scope. Change the HTML and its Workbox
// revision together, without rebuilding or mutating the shared preview.
async function withReleases(page, run) {
  let release = 'first'
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, panel)
    if (url.origin !== panel || url.pathname.startsWith('/api/')) return res.writeHead(404).end()
    const asset = await fetch(url, { redirect: 'error' })
    res.writeHead(asset.status, {
      'Content-Type': asset.headers.get('content-type'),
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "connect-src 'self'",
    })
    if (url.pathname === '/sw.js') {
      const code = await asset.text()
      return res.end(code.replace(/(url:"index\.html",revision:")[^"]+/, '$1' + release))
    }
    if (['/', '/index.html'].includes(url.pathname)) {
      return res.end((await asset.text()).replace('<html ', '<html data-release="' + release + '" '))
    }
    res.end(Buffer.from(await asset.arrayBuffer()))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const url = origin + '/#/carte'
  try {
    // Service worker traffic can bypass Playwright's HTTP interception in WebKit.
    // Stub the three reads before dispatch, including for production API origins.
    await page.context().addInitScript(() => {
      const request = window.fetch
      window.fetch = async (input, init) => {
        const path = new URL(input, location.href).pathname
        if (!path.startsWith('/api/')) return request(input, init)
        if (init?.method !== 'GET') throw new Error('Read-only test')
        if (path.endsWith('/auth/me')) return Response.json({ role: 'admin', user_id: 'mock' })
        if (path.endsWith('/schedule/status'))
          return Response.json({ weekly_hours: [], upcoming_closures: [] })
        if (path.endsWith('/admin/menu'))
          return Response.json({
            items: [
              { id: 'mock', title: 'Glace', price_cents: 300, is_visible: true, photo_url: '/icon-192.png' },
            ],
          })
        throw new Error('Unexpected request')
      }
    })
    await page.goto(url)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
    await expect(page.locator('.dish').first()).toBeVisible()
    await expect(page.getByText('Nouvelle version disponible.')).toHaveCount(0)
    await run(url, (next = 'second') => {
      release = next
    })
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

test.use({ serviceWorkers: 'allow' })
test('a fresh launch picks up the new precached PWA without a hard refresh', async ({
  page,
  browserName,
}) => {
  await withReleases(page, async (url, publish) => {
    publish()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
    await expect(page.locator('.dish').first()).toBeVisible()
    await expect(page).toHaveURL(url)
    const cached = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find((name) => name.includes('precache')))
      const index = await cache.match('/index.html', { ignoreSearch: true })
      return index?.text()
    })
    expect(cached).toContain('data-release="second"')
    if (browserName === 'chromium') {
      await page.context().setOffline(true)
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
      await expect(page.locator('.connection')).toContainText('Hors connexion')
    }
  })
})

test('rapidly changing releases do not trigger a reload loop', async ({ page }) => {
  await withReleases(page, async (_url, publish) => {
    publish()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
    await expect(page.locator('.dish').first()).toBeVisible()
    publish('third')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Mettre à jour' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
  })
})

test('activating a waiting update in another tab preserves an open dish and its photo', async ({ page }) => {
  await withReleases(page, async (url, publish) => {
    await page.locator('.dish').first().click()
    const name = page.getByLabel('Nom', { exact: true })
    await name.fill('Brouillon')
    publish()
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await expect(page.locator('.update')).toContainText('Nouvelle version disponible.')
    const other = await page.context().newPage()
    await other.goto(url)
    await expect(other.locator('html')).toHaveAttribute('data-release', 'second')
    await other.close()
    await page.bringToFront()
    await expect(name).toHaveValue('Brouillon')
    await expect(page.getByRole('button', { name: 'Supprimer la photo' })).toBeVisible()
    await page.getByRole('button', { name: 'Fermer', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.getByRole('button', { name: 'Mettre à jour' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Mettre à jour' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
  })
})

test('a tab opened in the background checks a waiting release on visibility without a focus event', async ({
  page,
}) => {
  await withReleases(page, async (url, publish) => {
    await page.getByRole('searchbox').fill('Glace')
    publish()
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await expect(page.locator('.update')).toContainText('Nouvelle version disponible.')
    const other = await page.context().newPage()
    await other.addInitScript(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    })
    await other.goto(url)
    await expect(other.locator('.dish')).toBeVisible()
    await expect(other.locator('html')).toHaveAttribute('data-release', 'first')
    await other.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(other.locator('html')).toHaveAttribute('data-release', 'second')
    await other.close()
    await expect(page.getByRole('searchbox')).toHaveValue('Glace')
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
  })
})

test('reconnecting during use offers an update and waits for confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await withReleases(page, async (url, publish) => {
    const search = page.getByRole('searchbox')
    await search.fill('Glace')
    await page.context().setOffline(true)
    await expect(page.locator('.connection')).toContainText('Hors connexion')
    publish()
    await page.context().setOffline(false)
    const update = page.getByRole('button', { name: 'Mettre à jour' })
    await expect(update).toBeInViewport()
    expect(await update.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await expect(search).toHaveValue('Glace')
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
    page.once('dialog', (dialog) => dialog.accept())
    await update.click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
    await expect(page).toHaveURL(url)
  })
})

test('a long-running session discovers a release and can retry a stalled activation', async ({ page }) => {
  await page.clock.install()
  await withReleases(page, async (_url, publish) => {
    await page.getByRole('searchbox').fill('Glace')
    publish()
    await page.clock.fastForward(10 * 60_000)
    const update = page.getByRole('button', { name: 'Mettre à jour' })
    await expect(update).toBeVisible()
    await page.evaluate(() => {
      const post = ServiceWorker.prototype.postMessage
      ServiceWorker.prototype.postMessage = function (message, ...args) {
        if (message?.type !== 'SKIP_WAITING') return post.call(this, message, ...args)
        ServiceWorker.prototype.postMessage = post
      }
    })
    page.once('dialog', (dialog) => dialog.accept())
    await update.click()
    await expect(page.locator('.update')).toContainText('en cours')
    await page.clock.fastForward(11_000)
    await expect(page.locator('html')).toHaveAttribute('data-release', 'first')
    await expect(page.getByRole('searchbox')).toHaveValue('Glace')
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-release', 'second')
  })
})
