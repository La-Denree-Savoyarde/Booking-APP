import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeWeek, intervalsForDay } from '../src/schedule.ts'

const empty = { weekly_hours: [], upcoming_closures: [] }
const lunch = { from: '12:00', to: '14:00' }
const evening = { from: '19:00', to: '22:00' }
const latest = { ...empty, weekly_hours: mergeWeek(empty, empty, [0], [lunch]) }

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
