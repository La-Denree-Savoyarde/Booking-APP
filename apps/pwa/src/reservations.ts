import { ApiError, request } from './bookingApi'

export const services = ['12:00', '13:30'] as const
export type Status = 'pending' | 'confirmed' | 'cancelled'
export function newBooking(date: string) {
  return { booking_date: date, service_time: '12:00', customer_name: '', customer_email: '',
    customer_phone: '', party_size: 2, notes: '' }
}
type Input = ReturnType<typeof newBooking>
export type Booking = Input & { id: string; status: Status; source: 'website' | 'phone'; table_label?: string }
export const reservationsApi = {
  list: (date: string) => request<{ bookings: Booking[] | null }>('/staff/bookings?date=' + encodeURIComponent(date)),
  create: (input: Input) => request<Booking>('/staff/bookings', 'POST', { ...input, auto_confirm: true }),
  update: (id: string, status: Status) => request<Booking>('/staff/bookings/' + encodeURIComponent(id), 'PATCH', { status }),
  reserve: (input: Input, token: string, newsletter: boolean) =>
    request<Booking>('/bookings', 'POST', { ...input, turnstile_token: token, newsletter_opt_in: newsletter }, true),
  cancel: (token: string) => request<void>('/bookings/' + encodeURIComponent(token), 'DELETE', undefined, true),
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
