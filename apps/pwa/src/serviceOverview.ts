import type { Booking } from './reservations'
import type { Interval } from './schedule'
import { isActive } from './reservationSummary.ts'

export function groupService(rows: Booking[], byTable = false) {
  const groups = new Map<string, Booking[]>()
  for (const row of rows) {
    if (!isActive(row)) continue
    const label = byTable ? row.table_label?.trim() || '' : row.service_time
    const group = groups.get(label)
    if (group) group.push(row)
    else groups.set(label, [row])
  }
  return [...groups]
    .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b, 'fr', { numeric: true })))
    .map(([key, bookings]) => ({
      title: byTable ? (key ? 'Table ' + key : 'Sans table') : key,
      bookings: bookings.sort((a, b) => a.service_time.localeCompare(b.service_time)),
    }))
}

export function serviceOverview(rows: Booking[], published: string[], intervals: Interval[], clock: string) {
  const groups = groupService(rows)
  const times = [...new Set([...published, ...groups.map((g) => g.title)])].sort()
  const active = intervals.find(({ from, to }) => from <= clock && clock < to)
  // Do not invent a closing time for restaurants that only publish start times.
  const started = times.filter((time) => time <= clock)
  const latest = started.at(-1)
  const current = active
    ? started.filter((time) => time >= active.from).at(-1)
    : !intervals.length
      ? latest
      : undefined
  const next = times.find((time) => time > clock)
  function summary(time: string, label: string) {
    const bookings = groups.find((group) => group.title === time)?.bookings ?? []
    return {
      time,
      label,
      covers: bookings.reduce(
        (n, b) => n + (b.status === 'confirmed' || b.status === 'seated' ? b.party_size : 0),
        0,
      ),
      pending: bookings.filter((b) => b.status === 'pending').length,
    }
  }
  return [
    ...(current ? [summary(current, active ? 'Service en cours' : 'Dernier créneau')] : []),
    ...(next ? [summary(next, 'Prochain créneau')] : []),
  ]
}
