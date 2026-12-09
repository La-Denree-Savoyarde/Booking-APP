import { request } from '../../../packages/shared/api'
import type { Booking, Input } from '../../../packages/shared/booking'
export * from '../../../packages/shared/booking'

export const reservationsApi = {
  reserve: (input: Input, token: string, newsletter: boolean) =>
    request<Booking>('/bookings', 'POST', { ...input, turnstile_token: token, newsletter_opt_in: newsletter }, true),
  cancel: (token: string) => request<void>('/bookings/' + encodeURIComponent(token), 'DELETE', undefined, true),
}
