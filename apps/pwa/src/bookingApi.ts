import { request, getSchedule, type OpeningSlot, type Closure, type ClosureInput } from '../../../packages/shared/api'
export * from '../../../packages/shared/api'

export type Role = 'admin' | 'employee'
export type Session = { user_id: string; role: Role }
export type Credentials = { username: string; password: string }
export type LoginResult = { mfa_required: true; challenge_id: string } | { mfa_required: false; role: Role }

export const bookingApi = {
  login: (credentials: Credentials) => request<LoginResult>('/auth/login', 'POST', credentials),
  verify: (challengeId: string, code: string) =>
    request<{ role: Role }>('/auth/mfa/verify', 'POST', { challenge_id: challengeId, code }),
  me: () => request<Session>('/auth/me'),
  logout: () => request<void>('/auth/logout', 'POST'),
  schedule: getSchedule,
  saveHours: (slots: OpeningSlot[]) => request<{ slots: OpeningSlot[] }>('/admin/schedule/hours', 'PUT', { slots }),
  closures: () => request<{ closures: Closure[] }>('/admin/schedule/closures'),
  createClosure: (closure: ClosureInput) => request<Closure>('/admin/schedule/closures', 'POST', closure),
  deleteClosure: (id: string) => request<void>('/admin/schedule/closures/' + encodeURIComponent(id), 'DELETE'),
}
