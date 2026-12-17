import type { Ref } from 'vue'
import { shiftDay } from '../../../packages/shared/dates'
import {
  afterSeason,
  beforeSeason,
  offSeasonEnd,
  seasonBoundary,
  seasonEnd,
} from '../../../packages/shared/season'
import { bookingApi, type Closure, type ClosureInput, type PublicSchedule } from './bookingApi'
import { mergeWeek, type Interval } from './schedule'

type Season = { start: string; end: string; days: number[]; intervals: Interval[] }

export function useSchedulePublication(schedule: Ref<PublicSchedule | undefined>, reload: () => void) {
  async function publishWeek(baseline: PublicSchedule, days: number[], intervals: Interval[]) {
    // The full-week PUT must retain changes to days outside this edit.
    const latest = await bookingApi.schedule()
    schedule.value = latest
    const next = mergeWeek(baseline, latest, days, intervals)
    const result = await bookingApi.saveHours(next)
    // Keep stale sittings out of the calendar until the server recalculates them.
    const services = latest.services_by_day && { ...latest.services_by_day }
    if (services) for (const day of days) services[day] = []
    schedule.value = { ...latest, weekly_hours: result.slots, services_by_day: services }
    if (services) reload()
  }

  async function publishSeason({ start, end, days, intervals }: Season, today: string) {
    const latest = await bookingApi.schedule()
    if (latest.weekly_hours.length || seasonEnd(latest)) {
      reload()
      throw new Error('Vérifiez les horaires et les fermetures déjà publiés.')
    }
    const hours = days.flatMap((day_of_week) =>
      intervals.map(({ from, to }) => ({ day_of_week, open_time: from, close_time: to })),
    )
    // Set both boundaries before opening any day. A failed PUT may still have been applied.
    try {
      const boundary = await bookingApi.createClosure({
        start_date: shiftDay(end, 1),
        end_date: offSeasonEnd,
        reason: afterSeason,
      })
      if (start > today) {
        await bookingApi.createClosure({
          start_date: today,
          end_date: shiftDay(start, -1),
          reason: beforeSeason + ' · ' + boundary.id,
        })
      }
      await bookingApi.saveHours(hours)
    } catch (cause) {
      throw new Error(
        'Publication incomplète ou non confirmée. Actualisez et vérifiez les fermetures avant de réessayer.',
        { cause },
      )
    } finally {
      reload()
    }
  }

  async function removeSeason(limit: Closure) {
    const latest = await bookingApi.schedule()
    if (!limit.id || seasonEnd(latest)?.id !== limit.id) throw new Error('Actualisez les horaires.')
    const boundaries = latest.upcoming_closures.filter((c) => c.id !== limit.id && seasonBoundary(c, limit))
    const ids = boundaries.map((c) => {
      if (!c.id) throw new Error('Fermeture sans identifiant. Actualisez les horaires.')
      return c.id
    })
    try {
      await bookingApi.saveHours([])
      // Keep the end marker until its matching pre-season closure has been removed.
      for (const id of ids) await bookingApi.deleteClosure(id)
      await bookingApi.deleteClosure(limit.id)
    } finally {
      reload()
    }
  }

  async function addClosure(input: ClosureInput) {
    const closure = await bookingApi.createClosure(input)
    if (schedule.value) {
      const closures = [...schedule.value.upcoming_closures, closure]
      schedule.value = {
        ...schedule.value,
        upcoming_closures: closures.sort((a, b) => a.start_date.localeCompare(b.start_date)),
      }
    }
    return closure
  }

  async function removeClosure(id: string) {
    await bookingApi.deleteClosure(id)
    if (schedule.value) {
      schedule.value = {
        ...schedule.value,
        upcoming_closures: schedule.value.upcoming_closures.filter((c) => c.id !== id),
      }
    }
  }

  return { publishWeek, publishSeason, addClosure, removeClosure, removeSeason }
}
