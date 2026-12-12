import { shallowReactive } from 'vue'
import { reservationsApi, type Booking } from './reservations'

// One instance per authenticated calendar, never persisted or shared across accounts.
export function createDayCache() {
  const entries = shallowReactive(new Map<string, { rows: Booking[]; readAt: number }>())
  const pending = new Map<string, { controller: AbortController; job: Promise<void> }>()
  const stale = new Set<string>()
  function read(date: string, force = false): Promise<void> {
    const running = pending.get(date)
    if (running) return running.job
    const hit = entries.get(date)
    if (!force && !stale.has(date) && hit && Date.now() - hit.readAt < 60_000) return Promise.resolve()
    const controller = new AbortController()
    const job = reservationsApi.list(date, controller.signal).then(({ bookings }) => {
      if (controller.signal.aborted) return
      entries.delete(date)
      entries.set(date, { rows: bookings ?? [], readAt: Date.now() })
      stale.delete(date)
      if (entries.size > 93) entries.delete(entries.keys().next().value!)
    }).finally(() => {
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
  function invalidate(date: string) { stop(date); stale.add(date) }
  function clear() { retain(); entries.clear(); stale.clear() }
  return { entries, read, invalidate, retain, clear }
}
export type DayCache = ReturnType<typeof createDayCache>
