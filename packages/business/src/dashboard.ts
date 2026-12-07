export type Reservation = {
  guest: string
  guests: number
  time: string
  status: 'pending' | 'confirmed'
}

export function summarizeService(reservations: readonly Reservation[]) {
  const pending = reservations.filter(reservation => reservation.status === 'pending')
  const committedCovers = reservations
    .filter(reservation => reservation.status === 'confirmed')
    .reduce((total, reservation) => total + reservation.guests, 0)

  return { pending, committedCovers }
}
