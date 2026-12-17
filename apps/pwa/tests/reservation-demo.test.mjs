import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoReservations, meal } from './reservationFixtures.ts'
import { canDecide, isActive, reservationCounts } from '../src/reservationSummary.ts'
import { restaurantToday, shiftDay, shiftMonth, weekday } from '../../../packages/shared/dates.ts'

test('la démo est peuplée selon la date du restaurant à Paris', () => {
  const today = restaurantToday(new Date('2027-01-15T23:10:00Z'))
  assert.equal(today, '2027-01-16')
  const reservations = createDemoReservations(today)
  const daily = reservations.filter((entry) => entry.date === today)
  assert.equal(daily.filter((entry) => meal(entry) === 'Midi').length, 4)
  assert.equal(daily.filter((entry) => meal(entry) === 'Soir').length, 2)
  assert.deepEqual(reservationCounts(daily), { active: 6, pending: 2, covers: 22, held: 10, confirmed: 12 })
  assert.equal(reservations.find((entry) => entry.date !== today)?.date, '2027-01-17')
})

test('les changements de semaine et de mois préservent les jours calendaires', () => {
  assert.equal(weekday('2026-12-28'), 0)
  assert.equal(weekday('2027-01-03'), 6)
  assert.equal(shiftDay('2026-12-28', 7), '2027-01-04')
  assert.equal(shiftMonth('2028-01-31', 1), '2028-02-29')
  assert.equal(shiftMonth('2027-03-31', -1), '2027-02-28')
  assert.equal(shiftMonth('2027-12-01', 1), '2028-01-01')
})

test('refus et annulation retirent les dossiers des compteurs', () => {
  const reservations = createDemoReservations('2027-01-16').slice(0, 4)
  const [pending, confirmed, seated, completed] = reservations
  pending.status = 'rejected'
  confirmed.status = 'cancelled'
  seated.status = 'seated'
  completed.status = 'completed'
  assert.deepEqual(reservations.filter(isActive), [seated, completed])
  assert.deepEqual(reservationCounts(reservations), {
    active: 2,
    pending: 0,
    covers: 7,
    held: 0,
    confirmed: 7,
  })
})

test('seules les décisions disponibles sur la fiche sont autorisées', () => {
  for (const status of ['pending', 'confirmed', 'seated', 'completed', 'rejected', 'cancelled']) {
    assert.equal(canDecide(status, 'confirmed'), status === 'pending')
    assert.equal(canDecide(status, 'cancelled'), ['pending', 'confirmed', 'seated'].includes(status))
  }
})
