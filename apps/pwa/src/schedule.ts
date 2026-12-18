import type { PublicSchedule } from './bookingApi'

export type Interval = { from: string; to: string }
export function intervalsForDay(schedule: PublicSchedule | undefined, day: number): Interval[] {
  return (schedule?.weekly_hours ?? [])
    .filter((slot) => slot.day_of_week === day)
    .map((slot) => ({ from: slot.open_time, to: slot.close_time }))
    .sort((a, b) => a.from.localeCompare(b.from))
}

// Le serveur attend toute la semaine, même quand un seul jour est modifié.
export function mergeWeek(
  original: PublicSchedule,
  latest: PublicSchedule,
  days: number[],
  intervals: Interval[],
) {
  for (const day of days) {
    if (JSON.stringify(intervalsForDay(original, day)) !== JSON.stringify(intervalsForDay(latest, day))) {
      throw new Error(
        'Ces horaires ont changé sur le site. Fermez puis rouvrez le jour pour vérifier les nouvelles heures.',
      )
    }
  }
  const result = latest.weekly_hours
    .filter((slot) => !days.includes(slot.day_of_week))
    .map(({ day_of_week, open_time, close_time }) => ({ day_of_week, open_time, close_time }))
  for (const day_of_week of days) {
    for (const { from, to } of intervals) result.push({ day_of_week, open_time: from, close_time: to })
  }
  return result
}
type ScheduleDraft = {
  id: number
  name: string
  startsOn: string
  endsOn: string
  weekdays: number[]
  status: 'open' | 'pause' | 'closed' | 'annual'
  intervals: Interval[]
  evening: boolean
}

type DayStatus = 'open' | 'pause' | 'closed' | 'annual' | 'overlap' | 'empty'

export function isEveningSitting(time: string) {
  return time >= '19:00'
}

export function scheduleForDate(
  day: string,
  drafts: readonly ScheduleDraft[],
  schedule?: PublicSchedule,
): {
  state: DayStatus
  intervals: Interval[]
  sittings?: string[]
  evening: boolean
} {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
  const matches = drafts.filter(
    (draft) =>
      draft.startsOn <= day &&
      day <= draft.endsOn &&
      (!draft.weekdays.length || draft.weekdays.includes(weekday)),
  )
  if (matches.some((draft) => draft.status === 'annual'))
    return { state: 'annual', intervals: [], evening: false }
  if (matches.some((draft) => draft.status === 'pause' && !draft.weekdays.length)) {
    return { state: 'pause', intervals: [], evening: false }
  }
  if (
    matches.some((draft) => draft.status === 'closed' && !draft.weekdays.length) ||
    (matches.length > 0 && matches.every((draft) => draft.status === 'closed'))
  ) {
    return { state: 'closed', intervals: [], evening: false }
  }
  if (matches.length > 1) return { state: 'overlap', intervals: [], evening: false }
  const first = matches[0]
  if (first) return { state: first.status, intervals: first.intervals, evening: first.evening }
  if (!schedule) return { state: 'empty', intervals: [], evening: false }
  if (schedule.upcoming_closures.some((closure) => closure.start_date <= day && day <= closure.end_date)) {
    return { state: 'closed', intervals: [], evening: false }
  }
  const intervals = intervalsForDay(schedule, weekday)
  const sittings = schedule.services_by_day?.[weekday] ?? []
  return {
    state: intervals.length || sittings.length ? 'open' : 'closed',
    intervals,
    sittings,
    evening: intervals.some((interval) => interval.to > '19:00') || sittings.some(isEveningSitting),
  }
}

export function hasOverlap(intervals: readonly Interval[]) {
  const sorted = [...intervals]
    .filter((slot) => slot.from && slot.to)
    .sort((a, b) => a.from.localeCompare(b.from))
  return sorted.some((slot, index) => index > 0 && slot.from < sorted[index - 1].to)
}

export function overlappingClosures(
  start: string,
  end: string,
  closures: PublicSchedule['upcoming_closures'],
) {
  if (!start || !end || end < start) return []
  return closures.filter((closure) => start <= closure.end_date && closure.start_date <= end)
}
