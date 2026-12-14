import { request, UnconfirmedWrite } from '../../../packages/shared/api'
import type { Booking, Input, Status } from '../../../packages/shared/booking'
export * from '../../../packages/shared/booking'

function savedBooking(value: Booking) {
  if (!value?.id || typeof value.booking_date !== 'string') throw new UnconfirmedWrite()
  return value
}

export const reservationsApi = {
  list: (date: string, signal?: AbortSignal) => request<{ bookings: Booking[] | null }>(
    '/staff/bookings?date=' + encodeURIComponent(date), 'GET', undefined, false, signal).then(data => {
    if (!data || (data.bookings !== null && (!Array.isArray(data.bookings) || !data.bookings.every(row =>
      row?.id && row.booking_date === date && typeof row.customer_name === 'string' &&
      typeof row.service_time === 'string' && Number.isInteger(row.party_size) && typeof row.status === 'string')))) {
      throw new Error('Les réservations reçues sont invalides.')
    }
    return data
  }),
  create: (input: Input) => request<Booking>('/staff/bookings', 'POST', { ...input, auto_confirm: true }).then(savedBooking),
  update: (id: string, status: Status) => request<Booking>('/staff/bookings/' + encodeURIComponent(id), 'PATCH', { status }).then(savedBooking),
}
