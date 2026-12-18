import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesBooking, possibleDuplicates } from '../src/bookingSearch.ts'
import { groupService, serviceOverview } from '../src/serviceOverview.ts'

const row = {
  customer_name: 'Inès Du-Pont',
  customer_phone: '+33 6 12 34 56 78',
  table_label: 'S03',
  party_size: 3,
  service_time: '12:00',
  booking_date: '2026-12-19',
  status: 'confirmed',
}
test('recherche tolérante aux accents, aux séparateurs et au préfixe téléphonique', () => {
  for (const term of ['ines dupont', 'Table S03', 's-03', '06.12.34.56.78', '0033612345678'])
    assert.ok(matchesBooking(term)(row))
  assert.equal(matchesBooking('Pierre')(row), false)
  assert.equal(matchesBooking('Sans table')({ ...row, table_label: null, customer_phone: null }), true)
})
test('un doublon possible ne vaut ni confirmation ni motif de rejouer la création', () => {
  const changed = { ...row, customer_phone: '0612345678', customer_name: 'Autre nom' }
  const list = [
    changed,
    row,
    { ...row, status: 'cancelled' },
    { ...row, status: 'rejected' },
    { ...row, booking_date: '2026-12-20' },
    { ...row, service_time: '13:30' },
  ]
  assert.deepEqual(possibleDuplicates(list, row), [changed, row])
  assert.deepEqual(possibleDuplicates(list, { ...row, customer_phone: '', customer_name: 'ines du pont' }), [
    row,
  ])
})
test('les tables sont regroupées par numéro, les réservations sans table restent accessibles', () => {
  const later = { ...row, service_time: '13:30' }
  const groups = groupService(
    [
      later,
      { ...row, table_label: null },
      row,
      { ...row, table_label: 'S12' },
      { ...row, status: 'cancelled' },
    ],
    true,
  )
  assert.deepEqual(
    groups.map((g) => g.title),
    ['Table S03', 'Table S12', 'Sans table'],
  )
  assert.deepEqual(groups[0].bookings, [row, later])
})
test('le service en cours reste visible après son début et disparaît à la fermeture', () => {
  const list = [
    row,
    { ...row, status: 'completed' },
    { ...row, status: 'seated' },
    { ...row, status: 'pending' },
    { ...row, status: 'rejected' },
  ]
  const summary = (clock) =>
    serviceOverview(
      list,
      ['12:00', '13:30', '19:00'],
      [
        { from: '12:00', to: '14:00' },
        { from: '19:00', to: '22:30' },
      ],
      clock,
    )
  assert.deepEqual(summary('12:01'), [
    { time: '12:00', label: 'Service en cours', covers: 6, pending: 1 },
    { time: '13:30', label: 'Prochain créneau', covers: 0, pending: 0 },
  ])
  assert.equal(summary('12:00')[0].time, '12:00')
  assert.equal(summary('13:30')[0].time, '13:30')
  assert.deepEqual(
    summary('14:00').map((s) => s.time),
    ['19:00'],
  )
  assert.deepEqual(summary('22:30'), [])
  assert.equal(serviceOverview([row], [], [], '13:00')[0].label, 'Dernier créneau')
})
