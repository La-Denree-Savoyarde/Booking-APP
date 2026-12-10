import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

test('contrat des réservations publiques et du personnel', async t => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false, envFile: false, server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { reservationsApi: api, newBooking } = await server.ssrLoadModule('/src/reservations.ts')
  const { reservationsApi: site } = await server.ssrLoadModule('/@fs/' + fileURLToPath(new URL('../../site/src/reservations.ts', import.meta.url)).replaceAll('\\', '/'))
  const draft = { ...newBooking('2030-01-02'), notes: 'Note pour le personnel' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    if (options.method === 'DELETE') return new Response(null, { status: 204 })
    if (url.endsWith('/limited')) return new Response('', { status: 429, headers: { 'Retry-After': '45' } })
    return Response.json({})
  })
  await site.reserve(draft, 'challenge')
  await api.create(draft)
  await api.list(draft.booking_date)
  await api.update('id', 'confirmed')
  await site.cancel('token')
  assert.deepEqual(calls.map(c => [c.method, c.url, c.credentials]), [
    ['POST', '/api/v1/bookings', 'omit'],
    ['POST', '/api/v1/staff/bookings', 'include'],
    ['GET', '/api/v1/staff/bookings?date=2030-01-02', 'include'],
    ['PATCH', '/api/v1/staff/bookings/id', 'include'],
    ['DELETE', '/api/v1/bookings/token', 'omit'],
  ])
  assert.deepEqual(JSON.parse(calls[0].body), {
    booking_date: draft.booking_date,
    service_time: draft.service_time,
    customer_name: draft.customer_name,
    customer_email: draft.customer_email,
    customer_phone: draft.customer_phone,
    party_size: draft.party_size,
    turnstile_token: 'challenge',
  })
  assert.deepEqual(JSON.parse(calls[1].body), { ...draft, auto_confirm: true })
  assert.deepEqual(JSON.parse(calls[3].body), { status: 'confirmed' })
  await assert.rejects(api.update('limited', 'confirmed'), /45 s/)
})
