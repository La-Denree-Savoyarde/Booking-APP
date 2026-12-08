export type Role = 'admin' | 'employee'
export type Session = { user_id: string; role: Role }
export type Credentials = { username: string; password: string }
export type LoginResult = { mfa_required: true; challenge_id: string } | { mfa_required: false; role: Role }

export type OpeningSlot = { day_of_week: number; open_time: string; close_time: string }
export type ClosureInput = { start_date: string; end_date: string; reason: string }
export type Closure = ClosureInput & { id: string }
export type PublicSchedule = { weekly_hours: OpeningSlot[]; upcoming_closures: Closure[] }

export class ApiError extends Error {
  constructor(readonly status: number, readonly detail: string) {
    super({
      400: 'Le serveur a refusé les données envoyées.',
      401: 'Votre session a expiré. Reconnectez-vous.',
      403: 'Ce compte ne dispose pas des droits administrateur.',
      404: 'Cette entrée est introuvable. Actualisez la page.',
      429: 'Trop de demandes. Patientez avant de réessayer.',
    }[status] ?? 'Le serveur n’a pas pu traiter la demande.')
  }
}

const baseUrl = (import.meta.env.VITE_BOOKING_API_BASE_URL?.trim()
  || import.meta.env.VITE_MENU_API_BASE_URL?.trim() || '/api/v1').replace(/\/+$/, '')

export async function request<T>(path: string, method = 'GET', body?: unknown, isPublic = false): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch(baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      credentials: isPublic ? 'omit' : 'include',
    })
  } catch {
    throw new Error('L’API est inaccessible. Vérifiez la connexion puis réessayez.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    if (response.status === 401 && (path.startsWith('/admin/') || path.startsWith('/staff/'))) {
      window.dispatchEvent(new Event('booking-session-expired'))
    }
    const error = new ApiError(response.status, typeof data?.error === 'string' ? data.error : '')
    const delay = Number(response.headers.get('Retry-After'))
    if (response.status === 429 && delay > 0) error.message = 'Trop de demandes. Réessayez dans ' + Math.ceil(delay) + ' s.'
    throw error
  }
  if (response.status === 204) return undefined as T
  try {
    return await response.json() as T
  } catch {
    throw new Error('La réponse de l’API est illisible.')
  }
}

export const bookingApi = {
  login: (credentials: Credentials) => request<LoginResult>('/auth/login', 'POST', credentials),
  verify: (challengeId: string, code: string) =>
    request<{ role: Role }>('/auth/mfa/verify', 'POST', { challenge_id: challengeId, code }),
  me: () => request<Session>('/auth/me'),
  logout: () => request<void>('/auth/logout', 'POST'),
  schedule: () => request<PublicSchedule>('/schedule/status', 'GET', undefined, true),
  saveHours: (slots: OpeningSlot[]) => request<{ slots: OpeningSlot[] }>('/admin/schedule/hours', 'PUT', { slots }),
  closures: () => request<{ closures: Closure[] }>('/admin/schedule/closures'),
  createClosure: (closure: ClosureInput) => request<Closure>('/admin/schedule/closures', 'POST', closure),
  deleteClosure: (id: string) => request<void>('/admin/schedule/closures/' + encodeURIComponent(id), 'DELETE'),
}
