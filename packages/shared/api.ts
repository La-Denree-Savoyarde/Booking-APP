import { isDay, isTime } from './dates'

export type OpeningSlot = { day_of_week: number; open_time: string; close_time: string }
export type ClosureInput = { start_date: string; end_date: string; reason: string }
export type Closure = { start_date: string; end_date: string; reason?: string | null; id?: string }
export type PublicSchedule = {
  services_by_day?: Record<string, string[]>
  is_open?: boolean
  closure_reason?: string
  weekly_hours: OpeningSlot[]
  upcoming_closures: Closure[]
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(
      {
        400: 'Le serveur a refusé les données envoyées.',
        401: 'Votre session a expiré. Reconnectez-vous.',
        403: 'Ce compte ne dispose pas des droits administrateur.',
        404: 'Cette entrée est introuvable. Actualisez la page.',
        429: 'Trop de demandes. Patientez avant de réessayer.',
      }[status] ?? 'Le serveur n’a pas pu traiter la demande.',
    )
  }
}

export class NetworkError extends Error {
  constructor() {
    super('L’API est inaccessible. Vérifiez la connexion puis réessayez.')
  }
}

const baseUrl = (
  import.meta.env.VITE_BOOKING_API_BASE_URL?.trim() ||
  import.meta.env.VITE_MENU_API_BASE_URL?.trim() ||
  '/api/v1'
).replace(/\/+$/, '')

export const apiOrigin = /^https?:\/\//i.test(baseUrl) ? new URL(baseUrl).origin : ''

export class UnconfirmedWrite extends Error {
  constructor() {
    super('Enregistrement non confirmé. Vérifiez le résultat avant de réessayer pour éviter un doublon.')
  }
}

async function readResponse<T>(path: string, response: Response): Promise<T> {
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    if (response.status === 401 && (path.startsWith('/admin/') || path.startsWith('/staff/'))) {
      window.dispatchEvent(new Event('booking-session-expired'))
    }
    const error = new ApiError(response.status, typeof data?.error === 'string' ? data.error : '')
    const delay = Number(response.headers.get('Retry-After'))
    if (response.status === 429 && delay > 0)
      error.message = 'Trop de demandes. Réessayez dans ' + Math.ceil(delay) + ' s.'
    throw error
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  isPublic = false,
  signal?: AbortSignal,
): Promise<T> {
  if (method !== 'GET' && typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new NetworkError()
  const upload = body instanceof FormData
  const headers = new Headers({ Accept: 'application/json' })
  if (body !== undefined && !upload) headers.set('Content-Type', 'application/json')
  const controller = new AbortController()
  const cancel = () => controller.abort()
  if (signal?.aborted) cancel()
  else signal?.addEventListener('abort', cancel, { once: true })
  // Keep the deadline active during body consumption, including photo uploads.
  const timer = setTimeout(cancel, upload ? 60_000 : method === 'GET' ? 15_000 : 30_000)
  try {
    const response = await fetch(baseUrl + path, {
      signal: controller.signal,
      method,
      headers,
      body: upload ? body : JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      credentials: isPublic ? 'omit' : 'include',
    })
    return await readResponse<T>(path, response)
  } catch (cause) {
    const write = method !== 'GET' && !path.startsWith('/auth/')
    if (cause instanceof ApiError && (!write || cause.status < 500)) throw cause
    if (write) throw new UnconfirmedWrite()
    if (cause instanceof SyntaxError) throw new Error('La réponse de l’API est illisible.', { cause })
    throw new NetworkError()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

export function isSlot(slot: OpeningSlot) {
  return (
    Number.isInteger(slot?.day_of_week) &&
    slot.day_of_week >= 0 &&
    slot.day_of_week < 7 &&
    isTime(slot.open_time) &&
    isTime(slot.close_time) &&
    slot.open_time < slot.close_time
  )
}

export function isClosure(value: Closure) {
  return (
    isDay(value?.start_date) &&
    isDay(value.end_date) &&
    value.start_date <= value.end_date &&
    (value.id === undefined || (typeof value.id === 'string' && value.id.trim().length > 0)) &&
    (value.reason == null || typeof value.reason === 'string')
  )
}

function parseServices(value: unknown): PublicSchedule['services_by_day'] {
  if (value == null) return undefined
  if (typeof value !== 'object') throw new Error('Les horaires reçus sont invalides.')
  const result: Record<string, string[]> = {}
  for (const [day, times] of Object.entries(value)) {
    if (!/^[0-6]$/.test(day) || (times !== null && (!Array.isArray(times) || !times.every(isTime)))) {
      throw new Error('Les horaires reçus sont invalides.')
    }
    // An explicit empty day must not reactivate the legacy weekly hours.
    result[day] = [...new Set<string>(times ?? [])].sort()
  }
  return result
}

export async function getSchedule(signal?: AbortSignal): Promise<PublicSchedule> {
  const data = await request<PublicSchedule>('/schedule/status', 'GET', undefined, true, signal)
  const services = parseServices(data?.services_by_day)
  if (
    !data ||
    typeof data !== 'object' ||
    (data.weekly_hours != null && (!Array.isArray(data.weekly_hours) || !data.weekly_hours.every(isSlot))) ||
    (data.upcoming_closures != null &&
      (!Array.isArray(data.upcoming_closures) || !data.upcoming_closures.every(isClosure))) ||
    (!('weekly_hours' in data) && !services)
  ) {
    throw new Error('Les horaires reçus sont invalides.')
  }
  return {
    ...data,
    services_by_day: services,
    weekly_hours: data.weekly_hours ?? [],
    upcoming_closures: data.upcoming_closures ?? [],
  }
}
