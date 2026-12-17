import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

test('services compris dans les horaires, fermetures et heure de Paris', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../site/', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    define: { 'import.meta.env.VITE_INTERVAL_SERVICES': JSON.stringify('true') },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { availability } = await server.ssrLoadModule('/src/availability.ts')
  const date = '2026-12-19'
  function times(intervals, hour = '09', closures = []) {
    const weekly_hours = intervals.map(([open_time, close_time]) => ({
      day_of_week: 6,
      open_time,
      close_time,
    }))
    const now = new Date(date + 'T' + hour + ':00:00Z')
    return availability({ weekly_hours, upcoming_closures: closures }, now).times(date)
  }
  const allDay = [['11:00', '20:00']]
  assert.deepEqual(times(allDay), ['12:00', '13:30', '19:00'])
  assert.deepEqual(times([['18:00', '21:00']]), ['19:00'])
  assert.deepEqual(
    times([
      ['12:00', '13:30'],
      ['19:00', '20:00'],
    ]),
    ['12:00', '19:00'],
  )
  assert.deepEqual(times([['11:00', '19:00']]), ['12:00', '13:30'])
  assert.deepEqual(times(allDay, '13'), ['19:00'])
  assert.deepEqual(times(allDay, '18'), [])
  assert.deepEqual(times(allDay, '09', [{ start_date: date, end_date: date }]), [])
})

test('planning publié vide puis service du soir configuré par le serveur', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../site/', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { availability } = await server.ssrLoadModule('/src/availability.ts')
  const schedule = {
    is_open: false,
    weekly_hours: [],
    upcoming_closures: [],
    services_by_day: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
  }
  const now = new Date('2026-12-19T13:00:00Z')
  assert.equal(availability(schedule, now).first, undefined)
  schedule.weekly_hours.push({ day_of_week: 6, open_time: '10:00', close_time: '22:00' })
  schedule.services_by_day[6] = ['12:00', '13:30', '19:30']
  const published = availability(schedule, now)
  assert.equal(published.first, '2026-12-19')
  assert.deepEqual(published.times(published.first), ['19:30'])
})

test('contrat des réservations publiques et du personnel', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { reservationsApi: api, newBooking } = await server.ssrLoadModule('/src/reservations.ts')
  const { reservationsApi: site } = await server.ssrLoadModule(
    '/@fs/' + fileURLToPath(new URL('../../site/src/reservations.ts', import.meta.url)).replaceAll('\\', '/'),
  )
  const { servicesForDate } = await server.ssrLoadModule('/src/reservations.ts')
  const legacy = {
    weekly_hours: [0, 2, 6].map((day_of_week) => ({ day_of_week, open_time: '12:00', close_time: '18:00' })),
  }
  const schedule = { ...legacy, services_by_day: { 0: ['13:30'], 2: [], 6: ['12:00', '19:00'] } }
  assert.deepEqual(servicesForDate(legacy, '2026-12-19'), ['12:00'])
  assert.deepEqual(servicesForDate(schedule, '2026-12-19'), ['12:00', '19:00'])
  assert.deepEqual(servicesForDate(schedule, '2026-12-20'), ['13:30'])
  assert.deepEqual(servicesForDate(schedule, '2026-12-22'), [])
  schedule.upcoming_closures = [{ start_date: '2026-12-19', end_date: '2026-12-19' }]
  assert.deepEqual(servicesForDate(schedule, '2026-12-19'), [])
  const draft = { ...newBooking('2030-01-02'), notes: 'Note pour le personnel' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    if (options.method === 'DELETE') return new Response(null, { status: 204 })
    if (url.endsWith('/limited')) return new Response('', { status: 429, headers: { 'Retry-After': '45' } })
    if (options.method === 'GET') return Response.json({ bookings: [] })
    return Response.json({ id: 'id', status: 'confirmed', booking_date: draft.booking_date })
  })
  await site.reserve(draft, 'challenge')
  await api.create(draft)
  await api.list(draft.booking_date)
  await api.update('id', 'confirmed')
  await site.cancel('token')
  assert.deepEqual(
    calls.map((c) => [c.method, c.url, c.credentials]),
    [
      ['POST', '/api/v1/bookings', 'omit'],
      ['POST', '/api/v1/staff/bookings', 'include'],
      ['GET', '/api/v1/staff/bookings?date=2030-01-02', 'include'],
      ['PATCH', '/api/v1/staff/bookings/id', 'include'],
      ['DELETE', '/api/v1/bookings/token', 'omit'],
    ],
  )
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

test('horaires validés, triés et dédoublonnés avant affichage', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { getSchedule } = await server.ssrLoadModule('/packages/shared/api.ts')
  let data = {
    services_by_day: { 0: null, 1: ['19:30', '12:00', '12:00'], 2: [] },
    upcoming_closures: [{ start_date: '2028-02-29', end_date: '2028-02-29' }],
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  assert.deepEqual((await getSchedule()).services_by_day, { 0: [], 1: ['12:00', '19:30'], 2: [] })
  for (const invalid of [
    { services_by_day: { 6: ['99:66'] } },
    { services_by_day: { 7: ['12:00'] } },
    { services_by_day: { 0: ['9:00'] } },
    { weekly_hours: [{ day_of_week: 1, open_time: '12:00', close_time: '11:59' }] },
    { weekly_hours: [{ day_of_week: 2, open_time: '12:60', close_time: '14:00' }] },
    { weekly_hours: [], upcoming_closures: [{ start_date: '2027-02-29', end_date: '2027-03-01' }] },
    { weekly_hours: [], upcoming_closures: [{ start_date: '2027-08-01', end_date: '2027-07-31' }] },
  ]) {
    data = invalid
    await assert.rejects(getSchedule(), /horaires reçus sont invalides/)
  }
})

test('les réservations incohérentes ne remplacent pas la lecture du jour et un autre ID ne confirme pas une écriture', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { reservationsApi } = await server.ssrLoadModule('/src/reservations.ts')
  const { createDayCache } = await server.ssrLoadModule('/src/dayCache.ts')
  const date = '2026-12-19'
  const row = {
    id: 'a',
    booking_date: date,
    customer_name: 'Martin',
    service_time: '12:00',
    party_size: 2,
    status: 'confirmed',
  }
  let response = { bookings: [row] }
  t.mock.method(globalThis, 'fetch', async () => Response.json(response))
  assert.deepEqual(await reservationsApi.list(date), response)
  const cache = createDayCache()
  await cache.read(date)
  assert.equal(cache.fresh(date), true)
  response = { bookings: [row, row] }
  await assert.rejects(cache.read(date, true), /invalides/)
  assert.deepEqual(cache.entries.get(date).rows, [row])
  assert.equal(cache.fresh(date), false)
  response = { bookings: [] }
  await cache.read(date)
  assert.deepEqual(cache.entries.get(date).rows, [])
  for (const bookings of [
    [row, row],
    [{ ...row, status: 'unknown' }],
    [{ ...row, party_size: 0 }],
    [{ ...row, service_time: '25:00' }],
  ]) {
    response = { bookings }
    await assert.rejects(reservationsApi.list(date), /invalides/)
  }
  response = row
  await assert.rejects(reservationsApi.update('b', 'confirmed'), /non confirmé/)
  await assert.rejects(reservationsApi.update('a', 'cancelled'), /non confirmé/)
})

test('les lectures, écritures et photos ont un délai et ne sont jamais renvoyées automatiquement', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../../../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { request, NetworkError, UnconfirmedWrite, getSchedule } =
    await server.ssrLoadModule('/packages/shared/api.ts')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ weekly_hours: [{}] }))
  await assert.rejects(getSchedule(), /invalides/)
  const calls = []
  globalThis.fetch = (_, { signal }) =>
    new Promise((_, reject) => {
      calls.push(signal)
      signal.addEventListener('abort', () => reject(signal.reason))
    })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const [method, body, timeout] of [
    ['GET', undefined, 15000],
    ['POST', {}, 30000],
    ['POST', new FormData(), 60000],
  ]) {
    const pending = request('/mock', method, body)
    t.mock.timers.tick(timeout - 1)
    assert.equal(calls.at(-1).aborted, false)
    t.mock.timers.tick(1)
    await assert.rejects(pending, method === 'GET' ? NetworkError : UnconfirmedWrite)
  }
  const controller = new AbortController()
  const read = request('/mock', 'GET', undefined, false, controller.signal)
  controller.abort()
  await assert.rejects(read, NetworkError)
  const login = request('/auth/login', 'POST', {})
  t.mock.timers.tick(30000)
  await assert.rejects(login, NetworkError)
  assert.equal(calls.length, 5)
})
