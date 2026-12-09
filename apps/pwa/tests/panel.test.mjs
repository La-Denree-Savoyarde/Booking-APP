import test from 'node:test'
import assert from 'node:assert/strict'
import { categories, categoryOf, moveOrders, nextOrder } from '../../../packages/shared/menuOrder.ts'
import { hasOverlap, overlappingClosures, scheduleForDate } from '../src/schedule.ts'

const item = (id, display_order) => ({ id, display_order })

test('chaque plage inclut ses deux bornes et laisse les anciens rangs hors rubrique', () => {
  categories.forEach((category, index) => {
    const first = 100_000_000 + index * 1_000_000
    assert.equal(categoryOf(item('a', first)), category)
    assert.equal(categoryOf(item('b', first + 999_999)), category)
  })
  for (const order of [undefined, -1, 0, 99_999_999, 104_000_000]) {
    assert.equal(categoryOf(item('old', order)), undefined)
  }
})

test('ajouter en fin de rubrique sans déborder sur la suivante', () => {
  assert.equal(nextOrder('Plats', [item('old', 0)]), 101_000_000)
  assert.equal(nextOrder('Plats', [item('a', 101_000_008)]), 101_000_009)
  assert.throws(() => nextOrder('Plats', [item('a', 101_999_999)]))
})

test('monter ou descendre préserve les autres rubriques et les anciens rangs', () => {
  const a = item('a', 100_000_002)
  const b = item('b', 100_000_008)
  const items = [item('old', 0), a, b, item('c', 101_000_000)]
  const expected = [{ entry: b, order: a.display_order }, { entry: a, order: b.display_order }]
  assert.deepEqual(moveOrders(items, 'a', 1), expected)
  assert.deepEqual(moveOrders(items, 'b', -1), expected)
  assert.deepEqual(moveOrders(items, 'b', 1), [])
  assert.deepEqual(moveOrders(items, 'old', 1), [])
})

test('un déplacement après une écriture partielle peut résoudre les rangs identiques', () => {
  const a = item('a', 103_000_000)
  const b = item('b', 103_000_000)
  assert.deepEqual(moveOrders([a, b], 'b', -1), [{ entry: a, order: 103_000_001 }])
})

test('deux créneaux contigus sont compatibles, les chevauchements sont signalés même dans le désordre', () => {
  const lunch = { from: '12:00', to: '14:00' }
  assert.equal(hasOverlap([{ from: '14:00', to: '15:00' }, lunch]), false)
  assert.equal(hasOverlap([{ from: '13:00', to: '13:30' }, lunch]), true)
  assert.equal(hasOverlap([lunch, lunch]), true)
})

test('les dates de fermeture sont inclusives', () => {
  const closures = [{ start_date: '2027-01-10', end_date: '2027-01-12' }]
  assert.deepEqual(overlappingClosures('2027-01-12', '2027-01-15', closures), closures)
  assert.deepEqual(overlappingClosures('2027-01-13', '2027-01-15', closures), [])
  assert.deepEqual(overlappingClosures('2027-01-14', '2027-01-11', closures), [])
})

test('une simulation peut ouvrir un jour fermé sans modifier la publication', () => {
  const day = '2027-01-10'
  const schedule = { weekly_hours: [], upcoming_closures: [{ start_date: day, end_date: day }] }
  const draft = { startsOn: day, endsOn: day, weekdays: [], status: 'open', intervals: [] }
  assert.equal(scheduleForDate(day, [draft], schedule).state, 'open')
  assert.equal(scheduleForDate(day, [], schedule).state, 'closed')
})
