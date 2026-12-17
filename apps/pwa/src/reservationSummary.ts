import type { Status } from '../../../packages/shared/booking'

export const statusLabels = {
  pending: 'En attente',
  confirmed: 'Confirmée',
  seated: 'Installée',
  completed: 'Terminée',
  rejected: 'Refusée',
  cancelled: 'Annulée',
} as const satisfies Record<Status, string>

export type ReservationStatus = keyof typeof statusLabels
export type BookingDecision = Extract<Status, 'confirmed' | 'cancelled'>

// A completed table still counts towards the day's covers, but can no longer be changed.
const actions: Record<Status, readonly BookingDecision[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['cancelled'],
  seated: ['cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
}

export function canDecide(status: Status, action: BookingDecision) {
  return actions[status].includes(action)
}

export function isActive(reservation: { status: ReservationStatus }) {
  return reservation.status !== 'cancelled' && reservation.status !== 'rejected'
}

export function reservationCounts(reservations: readonly { status: ReservationStatus; party: number }[]) {
  const active = reservations.filter(isActive)
  const pending = active.filter((reservation) => reservation.status === 'pending')
  const covers = active.reduce((sum, reservation) => sum + reservation.party, 0)
  const held = pending.reduce((sum, reservation) => sum + reservation.party, 0)
  return { active: active.length, pending: pending.length, covers, held, confirmed: covers - held }
}
