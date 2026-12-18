import { onMounted, onUnmounted, ref, watch, type Ref } from 'vue'

const checkInterval = 10 * 60_000
const minCheckDelay = 60_000
const launchWindow = 10_000
const activationTimeout = 10_000
const lastReloadKey = 'pwa-last-auto-reload'

function useUpdates(offline: Ref<boolean>) {
  const update = ref<'ready' | 'updating' | 'failed'>()
  const workers = import.meta.env.PROD ? navigator.serviceWorker : undefined
  const listeners = new AbortController()
  const { signal } = listeners
  let controller = workers?.controller
  let registration: ServiceWorkerRegistration | undefined
  let checking = false
  let checked = -Infinity
  let interval: number
  let timeout: number
  // Visibility is not user activity. A new tab can start hidden before its first paint.
  let untouched = true
  let reloadPending = false
  let approved = false

  function userActivity() {
    untouched = false
    reloadPending = false
    approved = false
  }
  function canReload() {
    return !document.hidden && !offline.value && !document.querySelector('dialog[open]')
  }
  function automatic() {
    if (!untouched || performance.now() >= launchWindow || update.value === 'failed') return false
    // Never loop on reload if two different builds are served in quick succession.
    try {
      return Date.now() - Number(sessionStorage.getItem(lastReloadKey)) >= minCheckDelay
    } catch {
      return false
    }
  }
  function activationFailed() {
    approved = false
    update.value = 'failed'
  }
  function activate() {
    const waiting = registration?.waiting
    if (!waiting || update.value === 'updating') return
    update.value = 'updating'
    timeout = window.setTimeout(() => {
      if (workers?.controller && workers.controller !== controller) controllerChanged()
      else activationFailed()
    }, activationTimeout)
    try {
      waiting.postMessage({ type: 'SKIP_WAITING' })
    } catch {
      window.clearTimeout(timeout)
      activationFailed()
    }
  }
  function applyUpdate(authBusy: boolean) {
    if (authBusy || update.value === 'updating' || !canReload()) return
    if (!window.confirm('Recharger l’application ? Les saisies et photos non enregistrées seront perdues.'))
      return
    if (!registration?.waiting) return window.location.reload()
    approved = true
    activate()
  }
  function controllerChanged() {
    const next = workers?.controller
    if (!next || next === controller) return
    // A hard refresh can start uncontrolled even with an older worker installed.
    const firstInstall = !controller && !update.value
    controller = next
    if (firstInstall) return
    window.clearTimeout(timeout)
    const reload = approved || automatic()
    approved = false
    update.value = 'ready'
    // A different tab may activate the worker while a dish or photo is being edited.
    if (!reload) return
    if (!canReload()) {
      reloadPending = untouched && document.hidden
      return
    }
    reloadPage()
  }
  function reloadPage() {
    reloadPending = false
    if (untouched) {
      try {
        sessionStorage.setItem(lastReloadKey, String(Date.now()))
      } catch {
        return
      }
    }
    window.location.reload()
  }
  function checkWaiting() {
    if (!registration?.waiting || !registration.active || update.value === 'updating') return
    update.value ??= 'ready'
    if (automatic() && canReload()) activate()
  }
  function observeInstall() {
    registration?.installing?.addEventListener('statechange', checkWaiting, { signal })
    checkWaiting()
  }
  async function checkVersion() {
    if (!workers || document.hidden || offline.value) return
    if (workers.controller && workers.controller !== controller) controllerChanged()
    if (reloadPending && automatic() && canReload()) return reloadPage()
    if (checking) return
    checkWaiting()
    if (registration?.installing || registration?.waiting || Date.now() - checked < minCheckDelay) return
    checking = true
    try {
      if (!registration) {
        registration = await workers.register(import.meta.env.BASE_URL + 'sw.js', { updateViaCache: 'none' })
        if (signal.aborted || !registration) return
        registration.addEventListener('updatefound', observeInstall, { signal })
        observeInstall()
      }
      if (registration.active && !registration.installing && !registration.waiting)
        await registration.update()
      checked = Date.now()
    } catch {
      // A failed check must leave the offline shell usable and allow a retry.
      checked = -Infinity
    } finally {
      checking = false
    }
  }
  watch(offline, (disconnected) => {
    if (disconnected) return
    checked = -Infinity
    void checkVersion()
  })
  onMounted(() => {
    if (!workers) return
    for (const event of ['pointerdown', 'keydown', 'input', 'click', 'submit', 'pagehide']) {
      window.addEventListener(event, userActivity, { capture: true, signal })
    }
    workers.addEventListener('controllerchange', controllerChanged, { signal })
    document.addEventListener('visibilitychange', checkVersion, { signal })
    window.addEventListener('pageshow', checkVersion, { signal })
    window.addEventListener('focus', checkVersion, { signal })
    interval = window.setInterval(checkVersion, checkInterval)
    void checkVersion()
  })
  onUnmounted(() => {
    listeners.abort()
    window.clearTimeout(timeout)
    window.clearInterval(interval)
  })
  return { update, applyUpdate, checkVersion }
}

export function usePwa(offline: Ref<boolean>) {
  const updates = useUpdates(offline)
  const standalone = window.matchMedia('(display-mode: standalone)')
  const installed = ref(
    standalone.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone,
  )
  const appleMobile =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/i.test(navigator.userAgent)
  function updateInstallState() {
    installed.value = standalone.matches
  }
  onMounted(() => standalone.addEventListener('change', updateInstallState))
  onUnmounted(() => standalone.removeEventListener('change', updateInstallState))
  return { ...updates, installed, appleMobile, android }
}
