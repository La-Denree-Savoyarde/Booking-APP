import test from 'node:test'
import assert from 'node:assert/strict'
import { seasonEnd, seasonBoundary, beforeSeason, afterSeason, offSeasonEnd } from '../../../packages/shared/season.ts'
import { scheduleForDate } from '../src/schedule.ts'

test('ouverture saisonnière et conservation des congés indépendants', () => {
  const end = { id:'a', reason:afterSeason, start_date:'2027-02-09', end_date:offSeasonEnd }
  const start = { id:'b', reason:beforeSeason+' · a', start_date:'2027-01-01', end_date:'2027-01-31' }
  const other = { id:'c', reason:beforeSeason, start_date:'2027-02-03', end_date:'2027-02-03' }
  const schedule = {
    weekly_hours:[1,3].map(day_of_week => ({day_of_week, open_time:'11:00', close_time:'14:00'})),
    upcoming_closures:[other, start, end]
  }
  const state = date => scheduleForDate(date, [], schedule).state
  assert.equal(state('2027-01-25'), 'closed')
  assert.equal(state('2027-02-01'), 'open')
  assert.equal(state('2027-02-02'), 'closed')
  assert.equal(state('2027-02-03'), 'closed')
  assert.equal(state('2027-02-08'), 'open')
  assert.equal(state('2027-02-15'), 'closed')
  assert.deepEqual(schedule.upcoming_closures.filter(c => !seasonBoundary(c, seasonEnd(schedule))), [other])
})
