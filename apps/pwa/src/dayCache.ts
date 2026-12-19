import { isActive } from './reservationSummary'
import { indexBooking } from './bookingSearch'
import { shallowReactive } from 'vue'
import { reservationsApi, type Booking } from './reservations'

// One instance per authenticated calendar, never persisted or shared across accounts.
export function createDayCache() {
  const entries = shallowReactive(new Map<string, { rows: Booking[]; readAt: number; hasActive: boolean }>())
  const pending = new Map<string, { controller: AbortController; job: Promise<void> }>()
  const stale = new Set<string>()
  function fresh(date: string) {
    const hit = entries.get(date)
    return !!hit && !stale.has(date) && Date.now() - hit.readAt < 60_000
  }
  function read(date: string, force = false): Promise<void> {
    const running = pending.get(date)
    if (running) return running.job
    if (!force && fresh(date)) return Promise.resolve()
    // After a failed refresh keep the last rows visible, but retry on the next visit.
    if (entries.has(date)) stale.add(date)
    const controller = new AbortController()
    const job = reservationsApi
      .list(date, controller.signal)
      .then(({ bookings }) => {
        if (controller.signal.aborted) return
        bookings?.forEach(indexBooking)
        entries.delete(date)
        entries.set(date, {
          rows: bookings ?? [],
          readAt: Date.now(),
          hasActive: bookings?.some(isActive) ?? false,
        })
        stale.delete(date)
        if (entries.size > 93) {
          const oldest = entries.keys().next().value!
          entries.delete(oldest)
          stale.delete(oldest)
        }
      })
      .finally(() => {
        if (pending.get(date)?.controller === controller) pending.delete(date)
      })
    pending.set(date, { controller, job })
    return job
  }
  function stop(date: string) {
    pending.get(date)?.controller.abort()
    pending.delete(date)
  }
  function retain(dates: string[] = []) {
    for (const date of pending.keys()) if (!dates.includes(date)) stop(date)
  }
  function invalidate(date: string) {
    stop(date)
    stale.add(date)
  }
  function clear() {
    retain()
    entries.clear()
    stale.clear()
  }
  return { entries, fresh, read, invalidate, retain, clear }
}
export type DayCache = ReturnType<typeof createDayCache>
