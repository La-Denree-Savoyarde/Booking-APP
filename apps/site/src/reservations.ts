import { ApiError, request, UnconfirmedWrite } from '../../../packages/shared/api'
import { bookingError, type Input } from '../../../packages/shared/booking'
import { t } from './publicLanguage'
export * from '../../../packages/shared/booking'

export const reservationsApi = {
  reserve: (
    { booking_date, service_time, customer_name, customer_email, customer_phone, party_size }: Input,
    token: string,
  ) =>
    request<{ id: string; status: 'pending' | 'confirmed' }>(
      '/bookings',
      'POST',
      {
        booking_date,
        service_time,
        customer_name,
        customer_email,
        customer_phone,
        party_size,
        turnstile_token: token,
      },
      true,
    ).then((result) => {
      if (
        typeof result?.id !== 'string' ||
        !result.id.trim() ||
        !['confirmed', 'pending'].includes(result.status)
      )
        throw new UnconfirmedWrite()
      return result
    }),
  cancel: (token: string) =>
    request<void>('/bookings/' + encodeURIComponent(token), 'DELETE', undefined, true),
}

export function bookingFailure(cause: unknown, cancellation: boolean) {
  const apiError = cause instanceof ApiError ? cause : undefined
  const unavailable =
    !cancellation &&
    !!apiError &&
    (apiError.status === 409 || /closed|past|fully booked/i.test(apiError.detail))
  const unconfirmed = cause instanceof UnconfirmedWrite
  let message: string
  if (unconfirmed) {
    message = t(
      'Envoi non confirmé. Vérifiez vos e-mails ou appelez le restaurant avant de réessayer.',
      'Request not confirmed. Check your emails or call the restaurant before retrying.',
    )
  } else if (cancellation && apiError && [400, 404, 410].includes(apiError.status)) {
    message = t(
      'Ce lien est expiré ou a déjà été utilisé. Appelez-nous pour vérifier votre réservation.',
      'This link has expired or has already been used. Call us to check your booking.',
    )
  } else {
    const english = apiError?.detail.includes('captcha')
      ? 'The security check failed. Please try again.'
      : unavailable
        ? 'This sitting is unavailable. Please choose another date or time.'
        : 'Your request could not be processed. Please try again.'
    message = t(bookingError(cause), english)
  }
  return { message, unavailable, unconfirmed }
}
