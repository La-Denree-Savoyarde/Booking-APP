import { build } from 'vite'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

await build({
  build: {
    ssr: 'render.mjs',
    outDir: 'node_modules/.prerender',
    copyPublicDir: false,
    rollupOptions: { output: { entryFileNames: 'render.mjs' } },
  },
  ssr: { noExternal: ['ionicons'] },
})
const { phone, visitingAddress, pages, origin, head, render, snapshot, brand, faq } =
  await import('./node_modules/.prerender/render.mjs')
const template = await readFile('dist/index.html', 'utf8')
const data = process.env.PRERENDER_OFFLINE === '1' ? { updated: Date.now(), items: [] } : await snapshot()
// Overwrite the old staff manifest on hosts where deployment only copies files.
await copyFile('dist/site.webmanifest', 'dist/manifest.webmanifest')
const urls = []
async function save(path, lang, metadata, content, page) {
  const initial =
    page === 'home' || page === 'dishes'
      ? JSON.stringify({
          schedule: data.schedule,
          items: page === 'dishes' ? data.items : undefined,
          updated: data.updated,
        }).replaceAll('<', '\\u003c')
      : ''

  const html = template
    .replace('lang="fr"', 'lang="' + lang + '"')
    .replace(/<title>.*?<\/title>/, () => metadata)
    .replace(
      '<div id="app"></div>',
      () => `<style>
#app:not([data-v-app]){background:#f5eddf;color:#292017;min-height:100vh}
.static-booking{max-width:42rem;margin:auto;padding:3rem 1.5rem;line-height:1.6}
</style><div id="app">${content}</div>${initial ? '<script id="public-data" data-path="' + path + '" type="application/json">' + initial + '</script>' : ''}`,
    )
  assert(html.includes(content))
  await mkdir('dist' + path, { recursive: true })
  await writeFile('dist' + path + 'index.html', html)
}
for (const page of Object.keys(pages)) {
  for (const lang of ['fr', 'en']) {
    const path = pages[page][lang][0]
    const content = await render(page, lang, data)
    assert(content.includes('<h1') && content.includes('La Denrée Savoyarde'))
    await save(path, lang, head(page, lang), content, page)
    if (page === 'home') {
      const overview = [
        '# ' + brand,
        pages.home[lang][2],
        visitingAddress,
        phone.international,
        ...faq[lang].map(([question, answer]) => '## ' + question + '\n\n' + answer),
        ...Object.values(pages).map((entry) => '- [' + entry[lang][1] + '](' + origin + entry[lang][0] + ')'),
      ]
      await writeFile('dist' + path + 'index.md', overview.join('\n\n') + '\n')
    }
    urls.push(origin + path)
  }
}
await save(
  '/cancel/',
  'fr',
  head('cancel', 'fr'),
  '<main class="static-booking">Activez JavaScript pour gérer votre réservation. Enable JavaScript to manage your booking.</main>',
)
await writeFile(
  'dist/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((url) => '  <url><loc>' + url + '</loc></url>').join('\n') +
    '\n</urlset>\n',
)
console.log('Prerendered', urls.length, 'public pages')
await writeFile(
  'dist/AGENTS.md',
  [
    '# ' + brand,
    'Use /index.md for French or /en/index.md for English. See /llms.txt for the public pages.',
    'Check the live menu and opening hours before quoting prices or service times.',
    'Direct visitors to /reserver/ or /en/book/ for booking requests. Only the restaurant can confirm a table.',
    'Keep personal booking details and cancellation links private.',
  ].join('\n') + '\n',
)
await writeFile(
  'dist/llms.txt',
  [
    '# La Denrée Savoyarde',
    '',
    `> Restaurant savoyard au ${visitingAddress}. Téléphone ${phone.international}.`,
    '',
    '## Pages publiques / Public pages',
    ...Object.values(pages).flatMap((page) =>
      Object.values(page).map(([path, title]) => '- [' + title + '](' + origin + path + ')'),
    ),
    '',
  ].join('\n'),
)
