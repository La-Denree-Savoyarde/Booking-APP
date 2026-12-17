import {
  request,
  getSchedule,
  isSlot,
  isClosure,
  UnconfirmedWrite,
  type OpeningSlot,
  type Closure,
  type ClosureInput,
} from '../../../packages/shared/api'
export * from '../../../packages/shared/api'

export type Role = 'admin' | 'employee'
export type Session = { user_id: string; role: Role }
export type Credentials = { username: string; password: string }
type LoginResult = { mfa_required: true; challenge_id: string } | { mfa_required: false; role: Role }

export const bookingApi = {
  login: (credentials: Credentials) =>
    request<LoginResult>('/auth/login', 'POST', credentials).then((result) => {
      if (typeof result?.mfa_required !== 'boolean' || (result.mfa_required && !result.challenge_id)) {
        throw new Error('Réponse de connexion invalide. Réessayez.')
      }
      return result
    }),
  verify: (challengeId: string, code: string) =>
    request<{ role: Role }>('/auth/mfa/verify', 'POST', { challenge_id: challengeId, code }),
  me: () =>
    request<Session>('/auth/me').then((session) => {
      if (!session?.user_id || !['employee', 'admin'].includes(session.role))
        throw new Error('Session invalide.')
      return session
    }),
  logout: () => request<void>('/auth/logout', 'POST'),
  schedule: getSchedule,
  saveHours: (slots: OpeningSlot[]) =>
    request<{ slots: OpeningSlot[] }>('/admin/schedule/hours', 'PUT', { slots }).then((data) => {
      if (!Array.isArray(data?.slots) || !data.slots.every(isSlot)) throw new UnconfirmedWrite()
      return data
    }),
  createClosure: (closure: ClosureInput) =>
    request<Closure>('/admin/schedule/closures', 'POST', closure).then((result) => {
      if (!result?.id || !isClosure(result)) throw new UnconfirmedWrite()
      return result
    }),
  deleteClosure: (id: string) =>
    request<void>('/admin/schedule/closures/' + encodeURIComponent(id), 'DELETE'),
}
