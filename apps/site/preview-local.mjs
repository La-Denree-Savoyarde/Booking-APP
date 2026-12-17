import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(resolve('package.json'))
const { createServer } = await import(
  pathToFileURL(require.resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')).href
)
const menu = [
  ['Salade savoyarde', 1200, 100000000],
  ['Fondue savoyarde', 2500, 104000000],
  ['Tartiflette', 2100, 101000001],
  ['Assiette de charcuterie', 950, 102000000],
  ['Tarte aux myrtilles', 800, 103000000],
].map(([title, price_cents, display_order], index) => ({
  id: String(index),
  title,
  price_cents,
  display_order,
  is_visible: true,
}))
const hours = [0, 3, 4, 5, 6].flatMap((day_of_week) => [
  { day_of_week, open_time: '12:00', close_time: '13:30' },
  { day_of_week, open_time: '13:30', close_time: '15:00' },
])
hours.push(...[5, 6].map((day_of_week) => ({ day_of_week, open_time: '19:00', close_time: '21:30' })))
const server = await createServer({
  mode: 'local-preview',
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  plugins: [
    {
      name: 'local-preview-data',
      configureServer({ middlewares }) {
        middlewares.use('/api/v1', (req, res) => {
          res.setHeader('Content-Type', 'application/json')
          if (req.method === 'GET' && req.url === '/menu') return res.end(JSON.stringify({ items: menu }))
          if (req.method === 'GET' && req.url === '/schedule/status')
            return res.end(JSON.stringify({ weekly_hours: hours, upcoming_closures: [] }))
          res.statusCode = 503
          res.end(JSON.stringify({ error: 'Aperçu local, réservations désactivées.' }))
        })
      },
      transformIndexHtml() {
        return [
          {
            tag: 'div',
            attrs: {
              style:
                'position:fixed;z-index:9999;right:0;top:0;background:#29201b;color:white;padding:3px 8px;font:11px system-ui;pointer-events:none',
            },
            children: 'Aperçu · données fictives',
            injectTo: 'body',
          },
        ]
      },
    },
  ],
})
await server.listen()
server.printUrls()
