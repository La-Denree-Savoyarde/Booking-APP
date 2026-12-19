import { normalizeSearch } from '../../../packages/shared/search.ts'
import type { Booking, Input } from './reservations'
import { isActive } from './reservationSummary.ts'

function key(value: string) {
  return normalizeSearch(value).replace(/[^\p{L}\p{N}]/gu, '')
}

function phone(value?: string) {
  return (value ?? '').replace(/\D/g, '').replace(/^(?:0033|33)(?=\d{9}$)/, '0')
}

// Calendar rows are replaced on every successful read. Evicting a day releases its keys.
function searchFields(row: Booking) {
  return {
    name: key(row.customer_name),
    table: key(row.table_label ? 'Table ' + row.table_label : 'Sans table'),
    phone: phone(row.customer_phone),
    original: key(row.customer_phone ?? ''),
  }
}
const index = new WeakMap<Booking, ReturnType<typeof searchFields>>()

export function indexBooking(row: Booking) {
  let fields = index.get(row)
  if (!fields) {
    fields = searchFields(row)
    index.set(row, fields)
  }
  return fields
}

export function matchesBooking(query: string) {
  const needle = key(query)
  const digits = /^\d+$/.test(needle) ? phone(query) : ''
  return (row: Booking) => {
    if (!needle) return true
    const fields = indexBooking(row)
    return (
      fields.name.includes(needle) ||
      fields.table.includes(needle) ||
      (!!digits && (fields.phone.includes(digits) || fields.original.includes(needle)))
    )
  }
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
