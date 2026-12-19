import { loadEnv } from 'vite'

export function securityPolicy(mode, app) {
  const env = loadEnv(mode, '.', 'VITE_')
  const base = (
    env.VITE_BOOKING_API_BASE_URL?.trim() ||
    env.VITE_MENU_API_BASE_URL?.trim() ||
    '/api/v1'
  ).replace(/\/+$/, '')
  const api = /^https?:\/\//i.test(base) ? new URL(base) : null
  const site = app === 'site'
  const turnstile = 'https://challenges.cloudflare.com'
  const connections = !api
    ? []
    : site
      ? ['/menu', '/schedule/status', '/bookings', '/bookings/'].map((path) => api.href + path)
      : [api.origin]
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "script-src 'self'" + (site ? ' ' + turnstile : ''),
    // Prerendered CSS and Vue's dynamic styles require inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:" + (site ? '' : ' blob:') + (api ? ' ' + api.origin + '/uploads/' : ''),
    ["connect-src 'self'", ...connections].join(' '),
    site ? 'frame-src ' + turnstile + ' https://www.google.com https://maps.google.com' : "frame-src 'none'",
  ].join('; ')

  return {
    name: 'frontend-security-policy',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}
