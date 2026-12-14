import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarFile } from '../../site/src/bookingCalendar.ts'
import { restaurantToday, shiftDay, shiftMonth } from '../../../packages/shared/dates.ts'

test('le calendrier exporté conserve midi à Paris lors des deux changements d’heure', () => {
  for (const [date, hour] of [
    ['2026-03-28', '11'],
    ['2026-03-29', '10'],
    ['2026-10-24', '10'],
    ['2026-10-25', '11'],
  ]) {
    const receipt = { id: 'test', confirmed: true, guests: 2, date, time: '12:00' }
    const file = calendarFile(receipt, 'Yvoire')
    const expected = 'DTSTART:' + date.replaceAll('-', '') + 'T' + hour + '0000Z'
    assert.ok(file.split('\r\n').includes(expected), expected)
  }
})

test('minuit à Paris, changement d’année et fin de mois bissextile', () => {
  assert.equal(restaurantToday(new Date('2026-12-31T22:59:59Z')), '2026-12-31')
  assert.equal(restaurantToday(new Date('2026-12-31T23:00:00Z')), '2027-01-01')
  assert.equal(shiftDay('2028-02-28', 1), '2028-02-29')
  assert.equal(shiftMonth('2028-01-31', 1), '2028-02-29')
  assert.equal(shiftMonth('2027-03-31', -1), '2027-02-28')
})
