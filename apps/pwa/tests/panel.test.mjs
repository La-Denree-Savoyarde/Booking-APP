import test from 'node:test'
import assert from 'node:assert/strict'
import {
  categoryOf,
  customSectionKey,
  groupMenu,
  moveOrders,
  nextOrder,
  sortItems,
} from '../../../packages/shared/menuOrder.ts'
import { hasOverlap, overlappingClosures, scheduleForDate } from '../src/schedule.ts'

const item = (id, display_order) => ({ id, display_order })

test('la carte conserve l’ordre des rubriques, les rangs égaux et les plats sans rubrique', () => {
  const items = [
    item('ancien', 0),
    item('tarte', 103_000_000),
    item('fondue', 104_000_000),
    item('soupe', 100_000_001),
    item('salade', 100_000_000),
    item('terrine', 100_000_000),
    { ...item('jour', 105_000_000), customSection: 'Midi' },
  ]
  const groups = groupMenu(sortItems(items))
  assert.deepEqual(
    groups.map((g) => [g.name, g.dishes.map((d) => d.id)]),
    [
      ['Entrées', ['salade', 'terrine', 'soupe']],
      ['Les fondues', ['fondue']],
      ['Desserts', ['tarte']],
      ['Midi', ['jour']],
      ['Autres propositions', ['ancien']],
    ],
  )
  assert.equal(items[1].id, 'tarte')
})

test('chaque plage inclut ses deux bornes et laisse les anciens rangs hors rubrique', () => {
  const ranges = [
    ['Entrées', 100_000_000],
    ['Les spécialités franco-suisses', 101_000_000],
    ['Accompagnements', 102_000_000],
    ['Desserts', 103_000_000],
    ['Les fondues', 104_000_000],
  ]
  for (const [category, first] of ranges) {
    assert.equal(categoryOf(item('a', first)), category)
    assert.equal(categoryOf(item('b', first + 999_999)), category)
  }
  for (const order of [undefined, -1, 0, 99_999_999, 105_000_000]) {
    assert.equal(categoryOf(item('old', order)), undefined)
  }
})

test('ajouter en fin de rubrique sans déborder sur la suivante', () => {
  assert.equal(nextOrder('Les spécialités franco-suisses', [item('old', 0)]), 101_000_000)
  assert.equal(nextOrder('Les spécialités franco-suisses', [item('a', 101_000_008)]), 101_000_009)
  assert.throws(() => nextOrder('Les spécialités franco-suisses', [item('a', 101_999_999)]))
  assert.equal(nextOrder('Les fondues', [item('a', 101_000_008)]), 104_000_000)
})

test('monter ou descendre préserve les autres rubriques et les anciens rangs', () => {
  const a = item('a', 100_000_002)
  const b = item('b', 100_000_008)
  const items = [item('old', 0), a, b, item('c', 101_000_000)]
  const expected = [
    { entry: b, order: a.display_order },
    { entry: a, order: b.display_order },
  ]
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

test('les rubriques personnalisées ordonnent leurs plats indépendamment', () => {
  const a = { ...item('a', 105_000_000), customSection: 'Suggestions' }
  const b = { ...item('b', 105_000_001), customSection: 'Suggestions' }
  const c = { ...item('c', 105_000_002), customSection: 'Boissons' }
  assert.equal(nextOrder(customSectionKey('Suggestions'), [a, b, c]), 105_000_002)
  assert.deepEqual(moveOrders([a, b, c], 'b', -1), [
    { entry: b, order: a.display_order },
    { entry: a, order: b.display_order },
  ])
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
