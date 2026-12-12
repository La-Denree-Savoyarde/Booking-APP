import { request } from '../../../packages/shared/api'
import type { Booking, Input, Status } from '../../../packages/shared/booking'
export * from '../../../packages/shared/booking'

export const reservationsApi = {
  list: (date: string, signal?: AbortSignal) => request<{ bookings: Booking[] | null }>(
    '/staff/bookings?date=' + encodeURIComponent(date), 'GET', undefined, false, signal),
  create: (input: Input) => request<Booking>('/staff/bookings', 'POST', { ...input, auto_confirm: true }),
  update: (id: string, status: Status) => request<Booking>('/staff/bookings/' + encodeURIComponent(id), 'PATCH', { status }),
}
