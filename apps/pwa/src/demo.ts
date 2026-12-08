import type { Reservation } from '@booking/business'
import { scheduleForDate, type ScheduleDraft } from './schedule'
import type { PublicSchedule } from './bookingApi'

export const demoServiceTimes = ['12:00', '13:30']
export const demoEveningServiceTime = '19:00'
export const demoOpeningTime = '10:00'

export function demoSlotsForDate(date: string, drafts: readonly ScheduleDraft[], schedule?: PublicSchedule) {
  if (!date) return []
  const { state, evening, intervals } = scheduleForDate(date, drafts, schedule)
  if (state === 'empty') return demoServiceTimes
  if (state !== 'open') return []
  const times = evening ? [...demoServiceTimes, demoEveningServiceTime] : demoServiceTimes
  return times.filter(time => intervals.some(interval => interval.from <= time && time < interval.to))
}

// Groupes de la maquette, répartis sur les deux services pour la démonstration.
export const demoService = {
  day: '2027-01-16',
  date: 'Samedi 16 janvier 2027',
  reservations: [
    { id: 'camille', guest: 'Camille D.', guests: 4, time: '12:00', status: 'pending', source: 'Site' },
    { id: 'alex', guest: 'Alex M.', guests: 2, time: '12:00', status: 'confirmed', source: 'Site', table: 'S01' },
    { id: 'lou', guest: 'Lou B.', guests: 6, time: '12:00', status: 'confirmed', source: 'Téléphone', table: 'S04' },
    { id: 'noa', guest: 'Noa R.', guests: 3, time: '13:30', status: 'pending', source: 'Site' },
    { id: 'sam', guest: 'Sam P.', guests: 4, time: '13:30', status: 'confirmed', source: 'Site', table: 'S02' },
  ] satisfies DemoReservation[],
}

type DemoReservation = Reservation & {
  id: string
  source: 'Site' | 'Téléphone'
  table?: string
}

export const demoReservations: (DemoReservation & { day: string })[] = [
  ...demoService.reservations.map(reservation => ({ ...reservation, day: demoService.day })),
  {
    id: 'charlie',
    day: '2027-01-17',
    guest: 'Charlie V.',
    guests: 2,
    time: '12:00',
    status: 'pending',
    source: 'Site',
  },
]
