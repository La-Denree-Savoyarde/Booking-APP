import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

test('les photos publiées utilisent la racine du domaine API', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../../', import.meta.url)),
    configFile: false,
    envFile: false,
    define: { 'import.meta.env.VITE_BOOKING_API_BASE_URL': JSON.stringify('https://api.example.org/api/v1') },
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { publishedPhoto } = await server.ssrLoadModule('/packages/shared/menuApi.ts')
  for (const photo_url of ['/uploads/icon.png', 'uploads/icon.png']) {
    assert.equal(publishedPhoto({ photo_url }), 'https://api.example.org/uploads/icon.png')
  }
  for (const photo_url of ['/icon.png', 'https://cdn.example.org/photo.jpg']) {
    assert.equal(publishedPhoto({ photo_url }), photo_url)
  }
  assert.equal(publishedPhoto({ photo_url: '//example.org/icon.png' }), undefined)
})

test('la fiche préserve les centimes et le rang tant que la rubrique reste identique', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { useDishForm } = await server.ssrLoadModule('/src/useDishForm.ts')
  const { sameDish } = await server.ssrLoadModule('/src/menuApi.ts')
  const form = useDishForm({ value: '' }, () => {})
  const dish = { id: '1', title: 'Tarte', price_cents: 1299, display_order: 103_000_018, is_visible: true }
  await form.editItem(dish)
  assert.equal(sameDish(dish, form.dishInput([dish])), true)
  for (const price of ['12.9', '12,90']) {
    form.price.value = price
    const input = form.dishInput([dish])
    assert.equal(input.price_cents, 1290)
    assert.equal(input.display_order, dish.display_order)
    assert.equal(sameDish(dish, input), false)
  }
  form.category.value = 'Entrées'
  assert.equal(form.dishInput([dish]).display_order, 100_000_000)
  form.price.value = '12,995'
  assert.throws(() => form.dishInput([dish]), /deux décimales/)
})

test('une rubrique créée dans l’admin reste disponible et classe les plats publics', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { createMenuApi } = await server.ssrLoadModule('/src/menuApi.ts')
  const admin = createMenuApi()
  const stored = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const isAdmin = url.startsWith('/api/v1/admin/menu')
    assert.equal(options.credentials, isAdmin ? 'include' : 'omit')
    if (options.method === 'GET') {
      assert.equal(url, isAdmin ? '/api/v1/admin/menu' : '/api/v1/menu')
      return Response.json({ items: isAdmin ? stored : stored.filter((item) => item.is_visible) })
    }
    const body = JSON.parse(options.body)
    assert.equal(body.customSection, undefined, 'L’API reçoit uniquement les champs existants.')
    if (options.method === 'POST') {
      assert.equal(url, '/api/v1/admin/menu')
      const item = { ...body, id: String(stored.length + 1) }
      stored.push(item)
      return Response.json(item, { status: 201 })
    }
    assert.equal(options.method, 'PUT')
    const item = stored.find((item) => url === '/api/v1/admin/menu/' + item.id)
    assert.ok(item)
    Object.assign(item, body)
    return Response.json(item)
  })

  const name = 'Suggestions du chef'
  await admin.addSection(name)
  assert.equal(stored[0].is_visible, false)
  const otherDevice = createMenuApi()
  const menu = await otherDevice.list()
  assert.deepEqual([...menu.sections.values()], [name])
  assert.deepEqual(menu.items, [])
  assert.deepEqual(await otherDevice.listPublic(), [])

  const dish = await otherDevice.add({
    title: 'Feuilleté',
    description: 'Aux champignons',
    price_cents: 1200,
    is_visible: true,
    display_order: 105_000_000,
    customSection: name,
  })
  assert.equal(dish.description, 'Aux champignons')
  assert.deepEqual(await admin.listPublic(), [dish])

  const hidden = await admin.setVisibility(dish, false)
  assert.deepEqual(await admin.listPublic(), [])
  assert.deepEqual([...(await admin.list()).sections.values()], [name])
  assert.deepEqual(await otherDevice.setVisibility(hidden, true), dish)

  const { title, description, price_cents, is_visible } = dish
  const starter = await admin.update(dish.id, {
    title,
    description,
    price_cents,
    is_visible,
    display_order: 100_000_000,
  })
  assert.equal(starter.customSection, undefined)
  assert.equal(stored[1].description, 'Aux champignons')
  assert.deepEqual(await otherDevice.listPublic(), [starter])
})
