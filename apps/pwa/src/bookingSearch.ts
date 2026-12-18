import { normalizeSearch } from '../../../packages/shared/search.ts'
import type { Booking, Input } from './reservations'
import { isActive } from './reservationSummary.ts'

function key(value: string) {
  return normalizeSearch(value).replace(/[^\p{L}\p{N}]/gu, '')
}

function phone(value?: string) {
  return (value ?? '').replace(/\D/g, '').replace(/^(?:0033|33)(?=\d{9}$)/, '0')
}

export function matchesBooking(query: string) {
  const needle = key(query)
  const digits = phone(query)
  return (row: Booking) =>
    !needle ||
    key(row.customer_name).includes(needle) ||
    (row.table_label
      ? key('Table ' + row.table_label).includes(needle)
      : key('Sans table').includes(needle)) ||
    (!!digits &&
      /^\d+$/.test(needle) &&
      (phone(row.customer_phone).includes(digits) || key(row.customer_phone ?? '').includes(needle)))
}

// A match is a warning for the operator, never proof that this particular POST succeeded.
export function possibleDuplicates(rows: Booking[], input: Input) {
  const name = key(input.customer_name)
  const number = phone(input.customer_phone)
  return rows.filter(
    (row) =>
      isActive(row) &&
      row.booking_date === input.booking_date &&
      row.service_time === input.service_time &&
      ((!!number && phone(row.customer_phone) === number) || (!!name && key(row.customer_name) === name)),
  )
}
