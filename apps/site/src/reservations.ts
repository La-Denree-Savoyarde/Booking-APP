import { request } from '../../../packages/shared/api'
import type { Booking, Input } from '../../../packages/shared/booking'
export * from '../../../packages/shared/booking'

export const reservationsApi = {
  reserve: ({ booking_date, service_time, customer_name, customer_email, customer_phone, party_size }: Input, token: string) =>
    request<Pick<Booking, 'id' | 'status'>>('/bookings', 'POST', {
      booking_date, service_time, customer_name, customer_email, customer_phone, party_size, turnstile_token: token,
    }, true),
  cancel: (token: string) => request<void>('/bookings/' + encodeURIComponent(token), 'DELETE', undefined, true),
}
