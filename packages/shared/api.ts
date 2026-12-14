export type OpeningSlot = { day_of_week: number; open_time: string; close_time: string }
export type ClosureInput = { start_date: string; end_date: string; reason: string }
export type Closure = ClosureInput & { id: string }
export type PublicSchedule = { services_by_day?: Record<string, string[]>; is_open?: boolean; closure_reason?: string; weekly_hours: OpeningSlot[]; upcoming_closures: Closure[] }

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

export class NetworkError extends Error {
  constructor() { super('L’API est inaccessible. Vérifiez la connexion puis réessayez.') }
}

const baseUrl = (import.meta.env.VITE_BOOKING_API_BASE_URL?.trim()
  || import.meta.env.VITE_MENU_API_BASE_URL?.trim() || '/api/v1').replace(/\/+$/, '')

export const apiOrigin = /^https?:\/\//i.test(baseUrl) ? new URL(baseUrl).origin : ''

export async function request<T>(path: string, method = 'GET', body?: unknown, isPublic = false, signal?: AbortSignal): Promise<T> {
  if (method !== 'GET' && typeof navigator !== 'undefined' && navigator.onLine === false) throw new NetworkError()
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch(baseUrl + path, {
      signal,
      method,
      headers,
      body: body instanceof FormData ? body : JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      credentials: isPublic ? 'omit' : 'include',
    })
  } catch {
    throw new NetworkError()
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

export const getSchedule = (signal?: AbortSignal) => request<PublicSchedule>('/schedule/status', 'GET', undefined, true, signal)
