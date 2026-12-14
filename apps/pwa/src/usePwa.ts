import { onMounted, onUnmounted, ref, type Ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

export function usePwa(offline: Ref<boolean>) {
  const updateReady = ref(false)
  const updating = ref(false)
  let registration: ServiceWorkerRegistration | undefined
  let checked = 0
  const activate = registerSW({
    onNeedRefresh() {
      updateReady.value = true
    },
    onRegisteredSW(_, worker) {
      registration = worker
    },
  })
  async function applyUpdate(authBusy: boolean) {
    if (authBusy || updating.value || offline.value) return
    if (document.querySelector('dialog[open]')) return
    if (!window.confirm('Recharger l’application ? Les saisies, photos non enregistrées seront perdues.'))
      return
    updating.value = true
    try {
      await activate(true)
    } finally {
      updating.value = false
    }
  }
  function checkVersion() {
    if (document.hidden || offline.value || !registration || Date.now() - checked < 3600000) return
    checked = Date.now()
    void registration.update().catch(() => {
      checked = 0
    })
  }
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
  return { updateReady, updating, applyUpdate, checkVersion, installed, appleMobile, android }
}
