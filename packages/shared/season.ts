import type { Closure, PublicSchedule } from './api'

// The schedule API only supports inclusive, finite closures.
export const offSeasonEnd = '9999-12-31'
export const beforeSeason = 'Avant ouverture de saison'
export const afterSeason = 'Fin de saison'
export function seasonEnd(schedule?: PublicSchedule) {
  return schedule?.upcoming_closures?.find((c) => c.reason === afterSeason && c.end_date === offSeasonEnd)
}

export function seasonBoundary(c: Closure, limit?: Closure) {
  return (
    !!limit &&
    (c === limit || (!!limit.id && (c.id === limit.id || c.reason === beforeSeason + ' · ' + limit.id)))
  )
}
