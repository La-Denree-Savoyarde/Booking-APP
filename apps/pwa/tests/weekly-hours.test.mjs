import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeWeek, intervalsForDay, scheduleForDate } from '../src/schedule.ts'

const empty = { weekly_hours: [], upcoming_closures: [] }
const lunch = { from: '12:00', to: '14:00' }
const evening = { from: '19:00', to: '22:00' }
const latest = { ...empty, weekly_hours: mergeWeek(empty, empty, [0], [lunch]) }

test('un service publié seul ouvre le calendrier sans inventer une heure de fermeture', () => {
  const day = '2026-12-20'
  const schedule = { ...empty, services_by_day: { 0: ['19:30'] } }
  const result = scheduleForDate(day, [], schedule)
  assert.equal(result.state, 'open')
  assert.deepEqual(result.intervals, [])
  assert.deepEqual(result.sittings, ['19:30'])
  assert.equal(result.evening, true)
  schedule.upcoming_closures = [{ start_date: day, end_date: day }]
  const closed = scheduleForDate(day, [], schedule)
  assert.equal(closed.state, 'closed')
  assert.equal(closed.sittings, undefined)
})

test('une journée sans créneau réservable peut conserver ses horaires d’ouverture', () => {
  const schedule = { ...latest, services_by_day: { 0: [] } }
  const day = scheduleForDate('2026-12-20', [], schedule)
  assert.equal(day.state, 'open')
  assert.deepEqual(day.intervals, [lunch])
  assert.deepEqual(day.sittings, [])
})

test('copier deux services sur deux jours préserve le dimanche ajouté ailleurs', () => {
  const week = { ...empty, weekly_hours: mergeWeek(empty, latest, [1, 2], [evening, lunch]) }
  assert.deepEqual(intervalsForDay(week, 0), [lunch])
  for (const day of [1, 2]) assert.deepEqual(intervalsForDay(week, day), [lunch, evening])
})
test('fermer le dernier jour ouvert envoie une semaine vide', () => {
  assert.deepEqual(mergeWeek(latest, latest, [0], []), [])
})
test('ne pas écraser un changement intervenu sur un jour sélectionné', () => {
  assert.throws(() => mergeWeek(empty, latest, [0, 1], [evening]), /changé/)
})
