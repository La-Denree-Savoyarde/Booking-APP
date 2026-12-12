import type { PublicSchedule } from '../../../packages/shared/api'
import { restaurantToday, shiftDay } from '../../../packages/shared/dates'
import { services } from '../../../packages/shared/booking'
import { t } from './publicLanguage'

export function season(date: string) {
  switch (date.slice(5, 7)) {
    case '01': return t('Nous faisons une pause. Au plaisir de vous retrouver en février à Yvoire !', 'We’re taking a short break. We look forward to welcoming you back in February!')
    case '11':
    case '12': return t('La maison fait une pause avant les fêtes. Nous publierons ici nos prochains services.', 'We’re taking a break before the holidays. We’ll post our next sittings here.')
    default: return t('Notre saison va de février à octobre. Les prochains services seront annoncés ici.', 'Our season runs from February to October. We’ll announce our next sittings here.')
  }
}
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
export function availability(schedule?: PublicSchedule, now = new Date()) {
  const today = restaurantToday(now)
  const clock = time.format(now)
  const slots = schedule?.weekly_hours ?? []
  const closures = schedule?.upcoming_closures ?? []
  const closure = (date: string) => closures.find(c => c.start_date <= date && date <= c.end_date)
  const demo = import.meta.env.DEV && import.meta.env.MODE === 'local-preview'
  const bookable = slots.filter(s => demo || services.some(start => start === s.open_time))
  function times(date: string) {
    if (!date || date < today || closure(date)) return []
    const day = new Date(date + 'T12:00:00Z').getUTCDay()
    return [...new Set(bookable.filter(s => s.day_of_week === day && (date !== today || s.open_time > clock)).map(s => s.open_time))].sort()
  }
  function next(booking: boolean) {
    if (!(booking ? bookable : slots).length) return
    let date = today
    // Each closure can only be crossed once. One more week covers every weekday.
    for (let i = 0; i < 8 * (closures.length + 1); i++) {
      const closed = closure(date)
      if (closed) { date = shiftDay(closed.end_date, 1); continue }
      const day = new Date(date + 'T12:00:00Z').getUTCDay()
      if (booking ? times(date).length : slots.some(s => s.day_of_week === day && (date !== today || s.close_time > clock))) return date
      date = shiftDay(date, 1)
    }
  }
  return { today, times, closed: closure(today), opening: next(false), first: next(true) }
}
