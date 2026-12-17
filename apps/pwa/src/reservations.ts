import { request, UnconfirmedWrite } from '../../../packages/shared/api'
import { isDay, isTime } from '../../../packages/shared/dates'
import type { Booking, Input } from '../../../packages/shared/booking'
import { statusLabels, type BookingDecision } from './reservationSummary'
export * from '../../../packages/shared/booking'

function savedBooking(value: Booking, expected: { date?: string; id?: string; status: BookingDecision }) {
  if (
    typeof value?.id !== 'string' ||
    !value.id.trim() ||
    !isDay(value.booking_date) ||
    (expected.id !== undefined && value.id !== expected.id) ||
    (expected.date !== undefined && value.booking_date !== expected.date) ||
    value.status !== expected.status
  )
    throw new UnconfirmedWrite()
  return value
}

function validRow(row: Booking, date: string) {
  return (
    typeof row?.id === 'string' &&
    row.id.trim() &&
    row.booking_date === date &&
    isDay(row.booking_date) &&
    typeof row.customer_name === 'string' &&
    isTime(row.service_time) &&
    Number.isSafeInteger(row.party_size) &&
    row.party_size > 0 &&
    (row.customer_phone == null || typeof row.customer_phone === 'string') &&
    (row.table_label == null || typeof row.table_label === 'string') &&
    typeof row.status === 'string' &&
    Object.hasOwn(statusLabels, row.status)
  )
}

export const reservationsApi = {
  list: (date: string, signal?: AbortSignal) =>
    request<{ bookings: Booking[] | null }>(
      '/staff/bookings?date=' + encodeURIComponent(date),
      'GET',
      undefined,
      false,
      signal,
    ).then((data) => {
      if (data?.bookings === null) return data
      if (
        !Array.isArray(data?.bookings) ||
        !data.bookings.every((row) => validRow(row, date)) ||
        new Set(data.bookings.map((row) => row.id)).size !== data.bookings.length
      ) {
        throw new Error('Les réservations reçues sont invalides.')
      }
      return data
    }),
  create: (input: Input) =>
    request<Booking>('/staff/bookings', 'POST', { ...input, auto_confirm: true }).then((value) =>
      savedBooking(value, { date: input.booking_date, status: 'confirmed' }),
    ),
  update: (id: string, status: BookingDecision) =>
    request<Booking>('/staff/bookings/' + encodeURIComponent(id), 'PATCH', { status }).then((value) =>
      savedBooking(value, { id, status }),
    ),
}
