export const statusLabels = {
  pending: 'En attente',
  confirmed: 'Confirmée',
  seated: 'Installée',
  completed: 'Terminée',
  rejected: 'Refusée',
  cancelled: 'Annulée',
} as const

export type ReservationStatus = keyof typeof statusLabels
export const sources = ['Téléphone', 'Passage', 'Site'] as const
export type Reservation = {
  id: number
  name: string
  contact: string
  date: string
  time: string
  party: number
  table: string
  source: (typeof sources)[number]
  status: ReservationStatus
}

export function restaurantToday(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(now)
}

export function shiftDay(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z')
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function weekday(date: string) {
  return (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7
}

export function monthStart(date: string) {
  return date.slice(0, 7) + '-01'
}

export function shiftMonth(date: string, months: number) {
  const first = new Date(monthStart(date) + 'T12:00:00Z')
  first.setUTCMonth(first.getUTCMonth() + months)
  const last = new Date(first)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  first.setUTCDate(Math.min(Number(date.slice(8)), last.getUTCDate()))
  return first.toISOString().slice(0, 10)
}

export function formatDay(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))
}

export function isActive(reservation: { status: ReservationStatus }) {
  return reservation.status !== 'cancelled' && reservation.status !== 'rejected'
}

export function meal(reservation: Reservation) {
  return reservation.time < '17:00' ? 'Midi' : 'Soir'
}

export function createDemoReservations(today: string): Reservation[] {
  const samples = [
    ['12:00', 'Camille Martin', 4, '', 'pending'],
    ['12:15', 'Louis Bernard', 2, 'S03', 'confirmed'],
    ['12:30', 'Inès Perrin', 5, 'S05', 'confirmed'],
    ['13:00', 'Alain Roux', 2, 'S02', 'confirmed'],
    ['19:00', 'Léa Faure', 6, '', 'pending'],
    ['20:15', 'Hugo Blanc', 3, 'S04', 'confirmed'],
  ] as const
  return [
    ...samples.map(([time, name, party, table, status], id): Reservation => ({
      id: id + 1, date: today, time, name, party, table, status, contact: '', source: 'Site',
    })),
    { id: 7, date: shiftDay(today, 1), time: '12:00', name: 'Charlie V.', party: 2, table: '', status: 'pending', contact: '', source: 'Site' },
  ]
}

export function reservationCounts(reservations: readonly { status: ReservationStatus; party: number }[]) {
  const active = reservations.filter(isActive)
  const pending = active.filter(reservation => reservation.status === 'pending')
  const covers = active.reduce((sum, reservation) => sum + reservation.party, 0)
  const held = pending.reduce((sum, reservation) => sum + reservation.party, 0)
  return { active: active.length, pending: pending.length, covers, held, confirmed: covers - held }
}

export const decisions: Record<ReservationStatus, readonly ReservationStatus[]> = {
  pending: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['seated', 'cancelled'],
  seated: ['completed', 'cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
}
