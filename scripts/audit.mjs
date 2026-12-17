import { chromium } from '@playwright/test'
import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import { gzipSync } from 'node:zlib'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { preview } from 'vite'

await mkdir('.lighthouse', { recursive: true })
const servers = []
const metrics = []
const failures = []
function budget(key, value, max) {
  console.log(key, value)
  if (value > max) failures.push(key + ' exceeded ' + max)
}
async function start(app, port) {
  const server = await preview({
    root: 'apps/' + app,
    configFile: false,
    preview: { host: '127.0.0.1', port, strictPort: true },
  })
  servers.push(server)
  return 'http://127.0.0.1:' + port
}
async function measure(app, origin, path, width) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
  })
  const files = new Set()
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.origin === origin && url.pathname.endsWith('.js')) files.add(url.pathname)
  })
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const json = path.endsWith('/auth/me')
      ? { role: 'admin', user_id: 'fixture' }
      : path.endsWith('/staff/bookings')
        ? { bookings: [] }
        : { weekly_hours: [], upcoming_closures: [] }
    return route.fulfill({
      json,
      headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' },
    })
  })
  await page.goto(origin + path)
  await page.locator(app === 'pwa' ? '.service-entry' : '[data-v-app] .hero').waitFor()
  await page.waitForLoadState('networkidle')
  let bytes = 0
  for (const file of files) bytes += gzipSync(await readFile('apps/' + app + '/dist' + file)).length
  budget(app + ' JS gzip (' + width + ')', bytes, app === 'site' ? 99999 : 129999)
  if (app === 'site') {
    await page.evaluate(async () => {
      const images = [...document.images]
      for (const img of images) img.loading = 'eager'
      await Promise.all(images.map((img) => img.decode()))
    })
    const images = await page.evaluate(() => [
      ...new Set([...document.images].map((img) => new URL(img.currentSrc).pathname)),
    ])
    let size = 0
    for (const file of images) size += (await readFile('apps/site/dist' + file)).length
    budget('Home images (' + width + ')', size, 499999)
  }
  await page.close()
}
const browser = await chromium.launch()
let chrome
try {
  const site = await start('site', 5493)
  const panel = await start('pwa', 5494)
  for (const width of [390, 1440]) await measure('site', site, '/', width)
  await measure('pwa', panel, '/', 390)
  // Use the runner's system Chrome with its OS sandbox profile on GitHub Actions.
  const chromePath = process.env.GITHUB_ACTIONS ? undefined : chromium.executablePath()
  chrome = await launch({ chromePath, chromeFlags: ['--headless', '--disable-gpu', '--no-first-run'] })
  for (const [label, url] of [
    ['home', site + '/'],
    ['menu', site + '/plats/'],
    ['panel', panel + '/'],
  ]) {
    const samples = []
    for (let run = 1; run <= 3; run++) {
      const { lhr, report } = await lighthouse(url, {
        port: chrome.port,
        output: 'html',
        logLevel: 'error',
        onlyCategories: ['performance', 'accessibility', 'seo'],
      })
      await writeFile('.lighthouse/' + label + '-' + run + '.html', report)
      const scores = Object.fromEntries(
        Object.entries(lhr.categories).map(([name, c]) => [name, Math.round(c.score * 100)]),
      )
      const lcp = lhr.audits['largest-contentful-paint'].numericValue
      const cls = lhr.audits['cumulative-layout-shift'].numericValue
      if (!Number.isFinite(lcp) || !lcp || !Number.isFinite(cls))
        throw new Error('Incomplete measurement for ' + url)
      console.log(label, run, scores, 'LCP', Math.round(lcp), 'CLS', cls)
      samples.push({ scores, lcp, cls })
    }
    const median = (get) => samples.map(get).sort((a, b) => a - b)[1]
    const performance = median((row) => row.scores.performance)
    const lcp = median((row) => row.lcp)
    const cls = median((row) => row.cls)
    metrics.push({ label, performance, lcp, cls, samples })
    if (
      performance < 90 ||
      lcp > 2500 ||
      cls > 0.1 ||
      samples.some(({ scores }) => scores.accessibility < 95 || (label !== 'panel' && scores.seo < 95))
    ) {
      failures.push(label + ' outside its Lighthouse targets')
    }
  }
  await writeFile('.lighthouse/results.json', JSON.stringify(metrics, null, 2))
  if (failures.length) throw new Error(failures.join(', '))
} finally {
  await chrome?.kill()
  await browser.close()
  for (const server of servers) await server.close()
}
