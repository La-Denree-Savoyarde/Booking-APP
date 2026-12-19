import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'
const origin = 'https://ladenreesavoyarde.fr'
const previewArgument = process.argv.find((argument) => argument.startsWith('--preview='))
const httpOrigin = previewArgument
  ? new URL(previewArgument.slice('--preview='.length)).origin
  : process.argv.includes('--published')
    ? origin
    : undefined
const fetchPage = (path) =>
  fetch(httpOrigin + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) })

async function read(path) {
  if (!httpOrigin) return readFile('dist/' + path, 'utf8')
  const publicPath = '/' + path.replace(/(^|\/)index\.html$/, '$1')
  const response = await fetchPage(publicPath)
  assert.equal(response.status, 200, 'HTTP status for ' + publicPath)
  if (path.endsWith('index.html')) {
    assert.match(response.headers.get('content-type') ?? '', /^text\/html\b/i, publicPath)
  }
  return response.text()
}
const sitemap = await read('sitemap.xml')
const pairs = [
  ['/', '/en/'],
  ['/plats/', '/en/menu/'],
  ['/reserver/', '/en/book/'],
  ['/mentions-legales/', '/en/legal-notice/'],
  ['/confidentialite/', '/en/privacy/'],
  ['/faq/', '/en/faq/'],
]
const variants = pairs.flatMap(([fr, en]) => [
  { path: fr, lang: 'fr', fr, en, alternate: en },
  { path: en, lang: 'en', fr, en, alternate: fr },
])
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)
assert.deepEqual(sitemapUrls.sort(), variants.map(({ path }) => origin + path).sort())
for (const { path, lang, fr, en, alternate } of variants) {
  const html = await read(path.slice(1) + 'index.html')
  const [head, body] = html.split('</head>')
  assert.equal(head.match(/<html\s+lang="([^"]+)"/)?.[1], lang, 'HTML language for ' + path)
  assert.deepEqual(
    [...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(([, url]) => url),
    [origin + path],
    path,
  )
  const languageLinks = [...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(
    ([, code, url]) => [code, url],
  )
  assert.deepEqual(
    languageLinks,
    [
      ['fr', origin + fr],
      ['en', origin + en],
      ['x-default', origin + fr],
    ],
    path,
  )
  assert(body.includes('href="' + alternate + '"'), 'Missing language link on ' + path)
  assert(body.includes('href="' + pairs[3][lang === 'fr' ? 0 : 1] + '"'), 'Missing legal link on ' + path)
  assert(body.includes('href="' + pairs[4][lang === 'fr' ? 0 : 1] + '"'), 'Missing privacy link on ' + path)
  assert(!body.includes('<iframe'), 'Map loaded before consent on ' + path)
  assert.equal(html.match(/<h1[ >]/g)?.length, 1)
  assert.equal(body.match(/<main\b/g)?.length, 1, path)
  assert.doesNotMatch(body, /<main\b[^>]*>(?:(?!<\/main>)[\s\S])*<(header|footer)\b/, path)
  assert.match(html, /name="description"/)
  assert(!html.includes('noindex'))
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])
  assert.equal(schema['@graph'][0]['@type'], 'Restaurant')
  assert.equal(schema['@graph'][1].url, origin + path)
  if (path === '/' || path === '/en/') {
    const hero = body.split('class="hero-copy"')[1].split('</section>')[0]
    assert(hero.includes('href="' + (lang === 'fr' ? '/reserver/' : '/en/book/') + '"'))
    assert(body.includes('href="' + (lang === 'fr' ? '/faq/' : '/en/faq/') + '"'))
    const questions = schema['@graph'].find((node) => node['@type'] === 'FAQPage')
    assert.equal(questions.mainEntity.length, 3)
    for (const question of questions.mainEntity) assert(body.includes(question.name))
    assert(schema['@graph'].some((node) => node['@type'] === 'Organization' && node.email))
    assert.match(await read(path.slice(1) + 'index.md'), /La Denrée Savoyarde/)
  }
  if (path.endsWith('/faq/')) {
    const questions = schema['@graph'].find((node) => node['@type'] === 'FAQPage').mainEntity
    const summaries = [...body.matchAll(/<details\b[^>]*>\s*<summary[^>]*>([^<]+)<\/summary>/g)]
    assert.deepEqual(
      summaries.map((match) => match[1]),
      questions.map((question) => question.name),
    )
    // Cloudflare masks public email addresses until its browser script runs.
    const visibleBody = body.replace(/<a\b[^>]*data-cfemail="([\da-f]+)"[^>]*>[^<]*<\/a>/gi, (_, hex) => {
      const [key, ...bytes] = Buffer.from(hex, 'hex')
      return Buffer.from(bytes.map((byte) => byte ^ key)).toString('utf8')
    })
    for (const question of questions)
      assert(visibleBody.includes(question.acceptedAnswer.text), question.name)
  }
  if (httpOrigin) {
    const title = head.match(/<title>([^<]+)<\/title>/)?.[1]
    assert(title, 'Missing title on ' + path)
    console.log(`200  ${lang}  ${path}  ${origin + path}  ${title}`)
    continue
  }
  for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
    const file = url.split('#')[0]
    await access('dist' + file + (file.endsWith('/') ? 'index.html' : ''))
  }
}
assert.match(await read('cancel/index.html'), /noindex/)
assert.deepEqual(JSON.parse(await read('manifest.webmanifest')), JSON.parse(await read('site.webmanifest')))
assert((await read('robots.txt')).split(/\r?\n/).includes('Sitemap: ' + origin + '/sitemap.xml'))

if (httpOrigin) {
  for (const path of ['/cancel/routing-check', '/en/cancel/routing-check']) {
    const response = await fetchPage(path)
    assert.equal(response.status, 200, path)
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/i, path)
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer', path)
    assert.match(await response.text(), /<meta name="robots" content="noindex, nofollow">/, path)
  }
  const missing = await fetchPage('/__routing-check-missing__/')
  assert.equal(missing.status, 404, 'An unknown path must return 404')
  await missing.body?.cancel()
  console.log('Verified cancellation protection and 404 for unknown paths.')
} else {
  const manifest = JSON.parse(await read('site.webmanifest'))
  for (const icon of manifest.icons) await access('dist' + icon.src)
  assert.match(await read('llms.txt'), /La Denrée Savoyarde/)

  // Exercise populated pages even when the live restaurant has not published its menu.
  const { render, phone, visitingAddress } = await import('./node_modules/.prerender/render.mjs')
  const home = await read('index.html')
  assert(home.includes(phone.href) && home.includes(phone.e164))
  const info = await read('llms.txt')
  assert(info.includes(phone.international) && info.includes(visitingAddress))
  const sample = {
    items: [
      { id: 'main', title: 'Test <plat>', price_cents: 1234, is_visible: true, display_order: 101_000_000 },
      {
        id: 'fondue',
        title: 'Fondue savoyarde',
        price_cents: 2345,
        is_visible: true,
        display_order: 104_000_000,
      },
      {
        id: 'special',
        title: 'Feuilleté',
        price_cents: 1200,
        is_visible: true,
        display_order: 105_000_000,
        customSection: 'Suggestions du chef',
      },
    ],
    schedule: {
      weekly_hours: [{ day_of_week: 1, open_time: '12:00', close_time: '14:30' }],
      upcoming_closures: [],
    },
  }
  const frenchMenu = (await render('dishes', 'fr', sample)).replaceAll(/<!--.*?-->/g, '')
  assert.match(frenchMenu, /<h1\b[^>]*>La carte<\/h1>/)
  assert.match(frenchMenu, /Les fondues<\/h2>\s*<article\b[^>]*>\s*<strong\b[^>]*>Fondue savoyarde/)
  assert.match(
    frenchMenu,
    /Les spécialités franco-suisses<\/h2>\s*<article\b[^>]*>\s*<strong\b[^>]*>Test &lt;plat&gt;/,
  )
  assert.match(frenchMenu, /Suggestions du chef<\/h2>\s*<article\b[^>]*>\s*<strong\b[^>]*>Feuilleté/)
  const englishMenu = (await render('dishes', 'en', sample)).replaceAll(/<!--.*?-->/g, '')
  assert.match(englishMenu, /Fondues<\/h2>\s*<article\b[^>]*>\s*<strong\b[^>]*>Fondue savoyarde/)
  assert.match(
    englishMenu,
    /French and Swiss specialities<\/h2>\s*<article\b[^>]*>\s*<strong\b[^>]*>Test &lt;plat&gt;/,
  )
  assert.match(await render('home', 'en', sample), /12:00 – 14:30/)
}
console.log(
  httpOrigin
    ? 'Verified HTTP pages, sitemap and language alternates on ' + httpOrigin
    : 'Verified generated pages, assets, sitemap and language alternates.',
)
