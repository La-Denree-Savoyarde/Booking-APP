import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'
const read = path => readFile('dist/' + path, 'utf8')
const origin = 'https://ladenreesavoyarde.fr'
const sitemap = await read('sitemap.xml')
const paths = ['/', '/plats/', '/reserver/', '/en/', '/en/menu/', '/en/book/']
assert.equal(sitemap.match(/<loc>/g)?.length, paths.length)
for (const path of paths) {
  const html = await read(path.slice(1) + 'index.html')
  assert(sitemap.includes('<loc>' + origin + path + '</loc>'))
  assert(html.includes('<html lang="' + (path.startsWith('/en/') ? 'en' : 'fr') + '"'))
  assert(html.includes('rel="canonical" href="' + origin + path + '"'))
  assert.equal(html.match(/<h1[ >]/g)?.length, 1)
  assert.match(html, /hreflang="fr"/)
  assert.match(html, /hreflang="en"/)
  assert.match(html, /name="description"/)
  assert(!html.includes('noindex'))
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
  assert.equal(schema['@graph'][0]['@type'], 'Restaurant')
  assert.equal(schema['@graph'][1].url, origin + path)
  for (const [,url] of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
    const file = url.split('#')[0]
    await access('dist' + file + (file.endsWith('/') ? 'index.html' : ''))
  }
}
assert.match(await read('cancel/index.html'), /noindex/)
assert.match(await read('robots.txt'), /Sitemap:/)
const manifest = JSON.parse(await read('site.webmanifest'))
for (const icon of manifest.icons) await access('dist' + icon.src)
console.log('Verified public HTML, links, sitemap, metadata, cancellation exclusion and manifest.')
assert.match(await read('llms.txt'), /La Denrée Savoyarde/)
for (const [fr, en] of [['/', '/en/'], ['/plats/', '/en/menu/'], ['/reserver/', '/en/book/']]) {
  for (const [from, to] of [[fr,en], [en,fr]]) {
    const body = (await read(from.slice(1) + 'index.html')).split('<body>')[1]
    assert(body.includes('href="' + to + '"'), 'Missing language link on ' + from)
  }
}

// Exercise populated pages even when the live restaurant has not published its menu.
const { render } = await import('./node_modules/.prerender/render.mjs')
const sample = {
  items: [{ id: 'test', title: 'Test <plat>', price_cents: 1234, is_visible: true }],
  schedule: { weekly_hours: [{ day_of_week: 1, open_time: '12:00', close_time: '14:30' }], upcoming_closures: [] },
}
assert.match(await render('dishes', 'fr', sample), /Test &lt;plat&gt;/)
assert.match(await render('home', 'en', sample), /12:00 – 14:30/)
