import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import { ApiError, bookingApi, type Credentials, type PublicSchedule, type Session } from './bookingApi'

export function useStaffSession(offline: Ref<boolean>, checkVersion: () => void) {
  const route = useRoute()
  const ready = ref(false)
  const schedule = ref<PublicSchedule>()
  const scheduleError = ref('')
  const session = ref<Session | null>(null)
  const challengeId = ref('')
  const authBusy = ref(true)
  const authError = ref('')
  const sessionKey = computed(() => session.value && `${session.value.user_id}:${session.value.role}`)

  let scheduleRequest = 0
  async function loadSchedule() {
    const request = ++scheduleRequest
    scheduleError.value = ''
    try {
      const published = await bookingApi.schedule()
      if (request === scheduleRequest) schedule.value = published
    } catch (cause) {
      if (request === scheduleRequest) scheduleError.value = errorMessage(cause)
    }
  }

  function errorMessage(cause: unknown) {
    return cause instanceof Error ? cause.message : 'Une erreur est survenue.'
  }

  async function loadSession(afterLogin = false) {
    try {
      session.value = await bookingApi.me()
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 401) throw cause
      session.value = null
      if (afterLogin) throw new Error('Le navigateur n’a pas établi la session avec l’API.', { cause })
    }
  }

  async function runAuth(action: () => Promise<void>) {
    if (authBusy.value) return
    authError.value = ''
    authBusy.value = true
    try {
      await action()
    } catch (cause) {
      authError.value = errorMessage(cause)
    } finally {
      authBusy.value = false
    }
  }

  function login(credentials: Credentials) {
    void runAuth(async () => {
      try {
        const result = await bookingApi.login(credentials)
        if (result.mfa_required) challengeId.value = result.challenge_id
        else await loadSession(true)
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401)
          throw new Error('Identifiant ou mot de passe incorrect.', { cause })
        throw cause
      }
    })
  }

  function cancelChallenge() {
    challengeId.value = ''
    authError.value = ''
  }

  function verify(code: string) {
    void runAuth(async () => {
      try {
        await bookingApi.verify(challengeId.value, code)
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 401) throw cause
        if (cause.detail === 'too many failed mfa attempts') {
          cancelChallenge()
          throw new Error('Trop de tentatives. Reconnectez-vous pour obtenir un nouveau code.', { cause })
        }
        throw new Error('Le code est incorrect ou a expiré.', { cause })
      }
      cancelChallenge()
      await loadSession(true)
    })
  }

  function logout() {
    void runAuth(async () => {
      await bookingApi.logout()
      session.value = null
      cancelChallenge()
    })
  }

  function expireSession() {
    session.value = null
    cancelChallenge()
    authError.value = 'Votre session a expiré. Reconnectez-vous.'
  }

  watch(
    sessionKey,
    (key) => {
      scheduleRequest++
      schedule.value = undefined
      scheduleError.value = ''
      if (key) void loadSchedule()
    },
    { flush: 'sync' },
  )

  let rechecking: { session: Session; request: Promise<void> } | undefined
  function recheckSession() {
    const current = session.value
    checkVersion()
    if (!current || authBusy.value || document.hidden || offline.value) return
    if (rechecking?.session === current) return rechecking.request
    const request = verifySession(current).finally(() => {
      if (rechecking?.request === request) rechecking = undefined
    })
    rechecking = { session: current, request }
    return request
  }

  async function verifySession(current: Session) {
    try {
      const active = await bookingApi.me()
      if (session.value === current && (active.user_id !== current.user_id || active.role !== current.role))
        expireSession()
      else if (session.value === current) authError.value = ''
    } catch (cause) {
      if (session.value !== current) return
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) expireSession()
      else authError.value = errorMessage(cause)
    }
  }

  async function restore() {
    offline.value = !navigator.onLine
    if (offline.value) return
    if (session.value) {
      await recheckSession()
      if (session.value) void loadSchedule()
    } else {
      authError.value = ''
      await runAuth(() => loadSession())
    }
  }
  watch(() => route.name, recheckSession)
  onMounted(async () => {
    window.addEventListener('online', restore)
    window.addEventListener('offline', restore)
    window.addEventListener('booking-session-expired', expireSession)
    document.addEventListener('visibilitychange', recheckSession)
    try {
      if (!offline.value) await loadSession()
    } catch (cause) {
      authError.value = errorMessage(cause)
    } finally {
      authBusy.value = false
      ready.value = true
    }
  })
  onUnmounted(() => {
    window.removeEventListener('online', restore)
    window.removeEventListener('offline', restore)
    window.removeEventListener('booking-session-expired', expireSession)
    document.removeEventListener('visibilitychange', recheckSession)
  })
  return {
    session,
    sessionKey,
    ready,
    authBusy,
    authError,
    challengeId,
    login,
    logout,
    verify,
    cancelChallenge,
    schedule,
    scheduleError,
    loadSchedule,
  }
}
