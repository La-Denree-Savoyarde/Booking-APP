import { ApiError, type PublicSchedule } from './api'
import { restaurantTime, restaurantToday } from './dates'

const intervalServices =
  import.meta.env.VITE_INTERVAL_SERVICES === 'true' ||
  (import.meta.env.DEV && import.meta.env.MODE === 'local-preview')
const services = intervalServices ? ['12:00', '13:30', '19:00'] : ['12:00', '13:30']

export function servicesForDate(schedule: PublicSchedule | undefined, date: string) {
  if (
    !schedule ||
    !date ||
    schedule.upcoming_closures?.some((c) => c.start_date <= date && date <= c.end_date)
  )
    return []
  const day = new Date(date + 'T12:00:00Z').getUTCDay()
  // An explicitly empty day takes precedence over the legacy weekly hours.
  if (schedule.services_by_day) return schedule.services_by_day[day] ?? []
  return services.filter((start) =>
    schedule.weekly_hours?.some(
      (slot) =>
        slot.day_of_week === day &&
        (intervalServices ? slot.open_time <= start && start < slot.close_time : slot.open_time === start),
    ),
  )
}

// The calendar retains past services for history. New bookings only use future sittings.
export function bookableTimes(schedule: PublicSchedule | undefined, date: string, now = new Date()) {
  const today = restaurantToday(now)
  if (date < today) return []
  const times = servicesForDate(schedule, date)
  if (date !== today) return times
  const clock = restaurantTime(now)
  return times.filter((start) => start > clock)
}

export type Status = 'pending' | 'confirmed' | 'seated' | 'completed' | 'rejected' | 'cancelled'
export function newBooking(date: string) {
  return {
    booking_date: date,
    service_time: '12:00',
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    party_size: 2,
    notes: '',
  }
}
export type Input = ReturnType<typeof newBooking>
export type Booking = Input & {
  id: string
  status: Status
  source: 'website' | 'phone'
  table_label?: string
}

export function bookingError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.detail.includes('captcha')) return 'Vérification de sécurité impossible. Réessayez.'
    if (error.detail.includes('closed')) return 'Le restaurant est fermé pour ce service.'
    if (error.detail.includes('fully booked')) return 'Ce service est complet.'
    if (error.detail.includes('past')) return 'Choisissez une date à venir.'
    if (error.status === 409) return 'Cette réservation est indisponible. Vérifiez le créneau.'
  }
  return error instanceof Error ? error.message : 'Impossible de traiter la réservation.'
}
