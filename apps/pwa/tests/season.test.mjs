import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import {
  seasonEnd,
  seasonBoundary,
  beforeSeason,
  afterSeason,
  offSeasonEnd,
} from '../../../packages/shared/season.ts'
import { scheduleForDate } from '../src/schedule.ts'

test('ouverture saisonnière et conservation des congés indépendants', () => {
  const end = { id: 'a', reason: afterSeason, start_date: '2027-02-09', end_date: offSeasonEnd }
  const start = { id: 'b', reason: beforeSeason + ' · a', start_date: '2027-01-01', end_date: '2027-01-31' }
  const other = { id: 'c', reason: beforeSeason, start_date: '2027-02-03', end_date: '2027-02-03' }
  const schedule = {
    weekly_hours: [1, 3].map((day_of_week) => ({ day_of_week, open_time: '11:00', close_time: '14:00' })),
    upcoming_closures: [other, start, end],
  }
  const state = (date) => scheduleForDate(date, [], schedule).state
  assert.equal(state('2027-01-25'), 'closed')
  assert.equal(state('2027-02-01'), 'open')
  assert.equal(state('2027-02-02'), 'closed')
  assert.equal(state('2027-02-03'), 'closed')
  assert.equal(state('2027-02-08'), 'open')
  assert.equal(state('2027-02-15'), 'closed')
  assert.deepEqual(
    schedule.upcoming_closures.filter((c) => !seasonBoundary(c, seasonEnd(schedule))),
    [other],
  )
})

test('une publication de saison non confirmée conserve les deux fermetures et relit le planning', async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  const { useSchedulePublication } = await server.ssrLoadModule('/src/useSchedulePublication.ts')
  const { bookingApi } = await server.ssrLoadModule('/src/bookingApi.ts')
  const schedule = { value: { weekly_hours: [], upcoming_closures: [] } }
  const calls = []
  t.mock.method(bookingApi, 'schedule', async () => schedule.value)
  t.mock.method(bookingApi, 'createClosure', async (closure) => {
    calls.push(closure)
    return { ...closure, id: 'c' + calls.length }
  })
  t.mock.method(bookingApi, 'saveHours', async (hours) => {
    calls.push(hours)
    throw new Error('Réponse perdue')
  })
  t.mock.method(bookingApi, 'deleteClosure', async (id) => calls.push(id))
  const { publishSeason } = useSchedulePublication(schedule, () => calls.push('reload'))
  await assert.rejects(
    publishSeason(
      {
        start: '2027-02-01',
        end: '2027-02-28',
        days: [1],
        intervals: [{ from: '12:00', to: '14:00' }],
      },
      '2027-01-30',
    ),
    /non confirmée/,
  )
  assert.deepEqual(calls, [
    { start_date: '2027-03-01', end_date: offSeasonEnd, reason: afterSeason },
    { start_date: '2027-01-30', end_date: '2027-01-31', reason: beforeSeason + ' · c1' },
    [{ day_of_week: 1, open_time: '12:00', close_time: '14:00' }],
    'reload',
  ])
})
