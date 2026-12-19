import { site, panel, built } from './servers.mjs'

export const date = '2026-12-19'
export const fixture = async (page, options = {}) => {
  const savedDishes = new Map()
  const state = {
    reads: [],
    writes: [],
    role: 'admin',
    status: 'confirmed',
    closures: [],
    hours: Array.from({ length: 7 }, (_, day_of_week) => ({
      day_of_week,
      open_time: '12:00',
      close_time: '14:00',
    })),
    ...options,
  }
  if (!state.liveClock) await page.clock.setFixedTime(new Date('2026-12-19T09:00:00Z'))
  await page.addInitScript(() => {
    window.turnstile = {
      render(_, opts) {
        opts.callback('fixture')
        return 'id'
      },
      remove() {},
    }
    Object.defineProperty(navigator, 'share', {
      value: async ({ text }) => {
        window.shared = text
      },
    })
  })
  // Local assets and simulated endpoints only, even for bundles configured for production.
  await page.context().route(
    (url) => ![site, panel, built].includes(url.origin) || url.pathname.startsWith('/uploads/'),
    (route) => route.abort(),
  )
  await page.context().route('**/api/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.split('/api/v1')[1]
    const send = (json) =>
      route.fulfill({
        json,
        headers: {
          'access-control-allow-origin': new URL(req.headers().origin || site).origin,
          'access-control-allow-credentials': 'true',
        },
      })
    if (req.method() !== 'GET') state.writes.push(path)
    if (path === '/auth/login' && state.mfa) return send({ mfa_required: true, challenge_id: 'example' })
    if (path === '/auth/mfa/verify' && state.mfa) {
      const { code, challenge_id } = req.postDataJSON()
      if (code === '123456' && challenge_id === 'example') {
        state.expired = false
        return send({ role: state.role })
      }
    }
    if (path === '/auth/logout') {
      state.expired = true
      return route.fulfill({ status: 204 })
    }
    if (state.expired) return route.fulfill({ status: 401, json: {} })
    if (path === '/auth/me') return send({ role: state.role, user_id: 'mock' })
    if (path === '/schedule/status') {
      state.scheduleReads = (state.scheduleReads ?? 0) + 1
      if (state.breakHours) return route.abort()
      return send({
        weekly_hours: state.hours,
        upcoming_closures: state.closures,
        services_by_day: state.services,
      })
    }
    if (path === '/admin/menu' && req.method() === 'POST') {
      state.created = { ...req.postDataJSON(), id: 'new' }
      return send(state.created)
    }
    if (/^\/admin\/menu\/\d+$/.test(path)) {
      if (req.method() === 'DELETE') return route.fulfill({ status: 204 })
      if (req.method() === 'PUT') {
        const id = path.split('/').pop()
        if (state.holdDish === id) await state.dishReady
        if (state.refuseDish === id) return route.fulfill({ status: 400, json: {} })
        const saved = { id, ...req.postDataJSON() }
        savedDishes.set(id, saved)
        if (state.loseDishResponse === id) return route.abort()
        return send(saved)
      }
    }
    if (path === '/admin/menu/0/photo' || path === '/admin/menu/new/photo') {
      if (state.failPhoto) return route.fulfill({ status: 500, json: {} })
      if (req.method() === 'DELETE') {
        state.uploadId = undefined
        return route.fulfill({ status: 204 })
      }
      state.upload = req
      state.uploadId = path.split('/')[3]
      return send({ photo_url: '/uploads/plat.jpg' })
    }
    if (path === '/menu' || path === '/admin/menu') {
      if (path === '/admin/menu') state.menuReads = (state.menuReads ?? 0) + 1
      if (state.menuReady) await state.menuReady
      if (state.breakMenu) return route.abort()
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay))
      const items = Array.from({ length: state.dishCount ?? 52 }, (_, i) => ({
        id: String(i),
        title: 'Fondue ' + i,
        description: 'Au fromage',
        price_cents: state.price ?? 1700,
        is_visible: i !== 51,
        display_order: (i < 26 ? 104000000 : 101000000) + i,
        ...savedDishes.get(String(i)),
        photo_url:
          state.uploadId === String(i)
            ? '/uploads/plat.jpg'
            : state.photos && i !== 50
              ? '/icon-192.png?item=' + i
              : undefined,
      }))
      if (state.created) items.push(state.created)
      return send({ items })
    }
    if (path === '/bookings' && state.lostReceipt) return route.abort()
    if (path === '/bookings') return send({ id: 'test', status: state.status })
    if (path === '/bookings/mock') return route.fulfill({ status: 204 })
    if (path === '/admin/schedule/hours') return send({ slots: req.postDataJSON().slots })
    if (path === '/staff/bookings/demo') {
      state.status = req.postDataJSON().status
      return send({ id: 'demo', booking_date: date, status: state.status })
    }
    if (path === '/staff/bookings') {
      if (req.method() === 'POST') {
        const booking = { ...req.postDataJSON(), status: 'confirmed', id: 'new', source: 'phone' }
        if (state.lostCreation) {
          state.extraBooking = booking
          return route.abort()
        }
        return send(booking)
      }
      const day = url.searchParams.get('date')
      state.reads.push(day)
      if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay))
      if (state.holdDay === day) await state.dayReady
      if (state.failDay === day) return route.abort()
      if (state.bookingsForDay) return send({ bookings: state.bookingsForDay(day) })
      return send({
        bookings:
          state.extraBooking?.booking_date === day
            ? [state.extraBooking]
            : day === date
              ? [
                  {
                    id: 'demo',
                    customer_name: 'Test Martin',
                    booking_date: day,
                    service_time: '12:00',
                    party_size: 4,
                    status: state.status,
                    source: 'website',
                    table_label: 'S03',
                  },
                ]
              : [],
      })
    }
    return route.abort()
  })
  return state
}
