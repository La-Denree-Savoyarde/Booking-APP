import type { Reservation } from '@booking/business'

// Journée de démonstration reprise de Service.html.
export const demoService = {
  date: 'Samedi 16 janvier 2027',
  capacity: 20,
  reservations: [
    { guest: 'Camille D.', guests: 4, time: '19:00', status: 'pending' },
    { guest: 'Alex M.', guests: 2, time: '19:15', status: 'confirmed' },
    { guest: 'Lou B.', guests: 6, time: '19:30', status: 'confirmed' },
    { guest: 'Noa R.', guests: 3, time: '20:00', status: 'pending' },
    { guest: 'Sam P.', guests: 4, time: '20:15', status: 'confirmed' },
  ] satisfies Reservation[],
}
