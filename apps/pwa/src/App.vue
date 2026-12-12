<script setup lang="ts">
import { IonApp, IonContent, IonPage } from '@ionic/vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from './components/AppIcon.vue'
import ReservationCalendar from './views/ReservationCalendar.vue'
import MenuAdmin from './views/MenuAdmin.vue'
import ScheduleAdmin from './views/ScheduleAdmin.vue'
import LoginAdmin from './views/LoginAdmin.vue'
import type { ScheduleDraft } from './schedule'
import { ApiError, bookingApi, type Credentials, type PublicSchedule, type Session } from './bookingApi'

const views = {
  calendar: 'Réservations',
  menu: 'Carte',
  schedule: 'Horaires',
  login: 'Connexion',
}
const icons = { calendar: 'calendar', menu: 'utensils', schedule: 'clock' } as const
const route = useRoute()
const router = useRouter()
const ready = ref(false)
const drafts = ref<ScheduleDraft[]>([])
const schedule = ref<PublicSchedule>()
const scheduleError = ref('')
const session = ref<Session | null>(null)
const challengeId = ref('')
const authBusy = ref(true)
const authError = ref('')
const page = ref<HTMLElement>()
const account = ref<HTMLDetailsElement>()
const showInstallHelp = ref(false)
const standalone = window.matchMedia('(display-mode: standalone)')
const installed = ref(standalone.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone)
const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const android = /Android/i.test(navigator.userAgent)
function updateInstallState() { installed.value = standalone.matches }
const navigation = computed<(keyof typeof icons)[]>(() =>
  session.value?.role === 'admin' ? ['calendar', 'menu', 'schedule'] : ['calendar', 'schedule'],
)
const view = computed(() => {
  if (!session.value) return 'login'
  const requested = route.name as keyof typeof icons
  return navigation.value.includes(requested) ? requested : 'calendar'
})
const sessionKey = computed(() => session.value && `${session.value.user_id}:${session.value.role}`)

watch([ready, view, () => route.name], () => {
  if (!ready.value) return
  if (route.name !== view.value) void router.replace({ name: view.value })
  document.title = views[view.value] + ' · La Denrée Savoyarde'
}, { flush: 'post' })
watch(view, () => {
  showInstallHelp.value = false
  if (account.value) account.value.open = false
  void page.value?.closest<HTMLElement & { scrollToTop: () => Promise<void> }>('ion-content')?.scrollToTop()
  const heading = page.value?.querySelector('h1')
  heading?.setAttribute('tabindex', '-1')
  heading?.focus({ preventScroll: true })
}, { flush: 'post' })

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
    if (afterLogin) throw new Error('Le navigateur n’a pas établi la session avec l’API.')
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
      if (cause instanceof ApiError && cause.status === 401) throw new Error('Identifiant ou mot de passe incorrect.')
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
        throw new Error('Trop de tentatives. Reconnectez-vous pour obtenir un nouveau code.')
      }
      throw new Error('Le code est incorrect ou a expiré.')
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

watch(sessionKey, key => {
  scheduleRequest++
  drafts.value = []
  schedule.value = undefined
  scheduleError.value = ''
  if (key) void loadSchedule()
}, { flush: 'sync' })

async function recheckSession() {
  const current = session.value
  if (!current || authBusy.value || document.hidden) return
  try {
    const active = await bookingApi.me()
    if (session.value === current && (active.user_id !== current.user_id || active.role !== current.role)) expireSession()
    else if (session.value === current) authError.value = ''
  } catch (cause) {
    if (session.value !== current) return
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) expireSession()
    else authError.value = errorMessage(cause)
  }
}

watch(() => route.name, recheckSession)
onMounted(async () => {
  standalone.addEventListener('change', updateInstallState)
  window.addEventListener('booking-session-expired', expireSession)
  document.addEventListener('visibilitychange', recheckSession)
  try {
    await loadSession()
  } catch (cause) {
    authError.value = errorMessage(cause)
  } finally {
    authBusy.value = false
    ready.value = true
  }
})
onUnmounted(() => {
  standalone.removeEventListener('change', updateInstallState)
  window.removeEventListener('booking-session-expired', expireSession)
  document.removeEventListener('visibilitychange', recheckSession)
})
</script>

<template>
  <IonApp>
    <IonPage>
      <IonContent>
        <div class="service-shell">
          <header class="service-header">
            <span class="monogram" aria-hidden="true">LD</span>
            <strong>La Denrée Savoyarde</strong>
            <details v-if="session" ref="account" class="account">
              <summary aria-label="Compte et déconnexion"><AppIcon name="user" /></summary>
              <div class="account-menu">
                <strong>{{ session.role === 'admin' ? 'Administrateur' : 'Employé' }}</strong>
                <small>{{ session.user_id }}</small>
                <button v-if="!installed" type="button" :aria-expanded="showInstallHelp" @click="showInstallHelp = !showInstallHelp">Installer l’app</button>
                <p v-if="showInstallHelp && !installed" class="install-help">
                  {{ appleMobile ? 'Dans Safari, ouvrez Partager, puis Sur l’écran d’accueil et Ajouter.' :
                    android ? 'Dans Chrome, ouvrez le menu ⋮, puis Ajouter à l’écran d’accueil ou Installer l’application.' :
                    'Dans Chrome ou Edge, utilisez l’icône d’installation dans la barre d’adresse, si elle est proposée.' }}
                </p>
                <button type="button" :disabled="authBusy" @click="logout">Se déconnecter</button>
              </div>
            </details>
          </header>

          <main ref="page" class="service-main">
            <p v-if="!ready" role="status">Vérification de la session…</p>
            <template v-else-if="!session">
              <h1>Connexion</h1>
              <LoginAdmin :submitting="authBusy"
                :step="challengeId ? 'second-factor' : 'credentials'" :error="authError"
                @credentials="login" @verify="verify" @cancel="cancelChallenge" />
            </template>
            <template v-else>
              <p v-if="authError" role="alert">{{ authError }}</p>
              <KeepAlive :key="sessionKey ?? undefined">
                <ReservationCalendar v-if="view === 'calendar'" :read-only="session.role !== 'admin'" :drafts="drafts" :schedule="schedule" />
                <MenuAdmin v-else-if="view === 'menu'" />
                <ScheduleAdmin v-else-if="view === 'schedule'" v-model:drafts="drafts" v-model:schedule="schedule"
                  :admin="session.role === 'admin'" :schedule-error="scheduleError" @reload="loadSchedule" />
              </KeepAlive>
            </template>
          </main>

          <nav v-if="session" class="service-nav" aria-label="Navigation principale">
            <RouterLink v-for="id in navigation" :key="id" :to="{ name: id }">
              <AppIcon :name="icons[id]" />{{ views[id] }}
            </RouterLink>
          </nav>
        </div>
      </IonContent>
    </IonPage>
  </IonApp>
</template>

<style>
ion-content { --background: #eaf0ea; --color: #173831; }
.service-shell {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
  --paper: #fff;
  --bg: #f6f6ef;
  --ink: #173831;
  --soft: #536861;
  --line: #dce4dc;
  --pine: #105949;
  --mint: #dff1e8;
  --amber: #ffebc5;
  width: min(100%, 416px);
  display: flex;
  flex-direction: column;
  min-height: 100%;
  margin-inline: auto;
  background: var(--bg);
  color: var(--ink);
  font: 15px/1.4 system-ui, sans-serif;
}
.service-shell * { box-sizing: border-box; }
.service-shell :is(h1, h2) { margin: 0; font: 600 28px/1.2 Georgia, serif; }
.service-shell h2 { font-size: 21px; }
.service-shell :focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
.service-header {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: calc(12px + var(--safe-top)) calc(16px + var(--safe-right)) 12px calc(16px + var(--safe-left));
  background: #103e36;
  color: white;
  font: 19px Georgia, serif;
}
.service-header > strong { font-weight: 400; }
.monogram { font: italic 20px Georgia, serif; padding: 5px; border: 1px solid #e7c590; border-radius: 50%; color: #f5d4a1; }
.service-main { flex: 1; padding: 16px calc(16px + var(--safe-right)) 16px calc(16px + var(--safe-left)); }
.service-main:last-child { padding-bottom: calc(16px + var(--safe-bottom)); }
.service-shell .service-main dialog {
  max-height: calc(100dvh - var(--safe-top) - var(--safe-bottom) - 24px);
  max-width: calc(100vw - var(--safe-left) - var(--safe-right) - 16px);
  margin: auto;
  left: var(--safe-left);
  right: var(--safe-right);
  top: var(--safe-top);
  bottom: var(--safe-bottom);
}
.service-nav {
  position: sticky;
  z-index: 2;
  bottom: 0;
  display: flex;
  padding: 6px calc(6px + var(--safe-right)) calc(6px + var(--safe-bottom)) calc(6px + var(--safe-left));
  background: var(--paper);
  border-top: 1px solid var(--line);
}
.service-nav a {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  min-height: 48px;
  border-radius: 12px;
  color: var(--soft);
  font-size: 13px;
  font-weight: 550;
  text-decoration: none;
}
.service-nav a[aria-current="page"] { color: var(--ink); background: var(--mint); }
.account { position: relative; margin-inline-start: auto; font: 14px/1.4 system-ui, sans-serif; }
.account summary { display: grid; width: 44px; height: 44px; place-items: center; cursor: pointer; border-radius: 22px; background: #ffffff19; }
.account summary::-webkit-details-marker { display: none; }
.account-menu {
  position: absolute;
  z-index: 3;
  inset-inline-end: 0;
  top: calc(100% + 6px);
  display: grid;
  gap: 8px;
  min-width: 180px;
  max-width: 250px;
  overflow-wrap: anywhere;
  padding: 14px;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 8px 20px #172f2529;
}
.account-menu button { min-height: 44px; padding-inline: 10px; border: 1px solid var(--line); border-radius: 12px; color: inherit; background: var(--bg); cursor: pointer; }
.install-help { margin: 0; line-height: 1.5; }
@media (min-width: 460px) {
  .service-shell { width: min(100% - 32px, 680px); min-height: calc(100% - 32px); margin-block: 16px; border: 1px solid var(--line); border-radius: 25px; }
  .service-header { border-radius: 24px 24px 0 0; }
  .service-nav { border-radius: 0 0 24px 24px; }
}
</style>
