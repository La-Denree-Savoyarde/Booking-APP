<script setup lang="ts">
import { h, provide, defineAsyncComponent, computed, ref, watch } from 'vue'
import { vFlyout } from '../../../packages/shared/flyout'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from './components/AppIcon.vue'
import LoginAdmin from './views/LoginAdmin.vue'
import { usePwa } from './usePwa'
import { useStaffSession } from './useStaffSession'
import { whenIdle } from './idle'

const feedback = {
  delay: 150,
  loadingComponent: () => h('p', { role: 'status' }, 'Chargement…'),
  errorComponent: () =>
    h('p', { role: 'alert' }, 'Écran indisponible. Vérifiez votre connexion puis rouvrez cette rubrique.'),
}
const loaders = {
  calendar: () => import('./views/ReservationCalendar.vue'),
  menu: () => import('./views/MenuAdmin.vue'),
  schedule: () => import('./views/ScheduleAdmin.vue'),
}
const ReservationCalendar = defineAsyncComponent({ ...feedback, loader: loaders.calendar })
const MenuAdmin = defineAsyncComponent({ ...feedback, loader: loaders.menu })
const ScheduleAdmin = defineAsyncComponent({ ...feedback, loader: loaders.schedule })

const views = {
  calendar: 'Réservations',
  menu: 'Carte',
  schedule: 'Horaires',
  login: 'Connexion',
}
const icons = { calendar: 'calendar', menu: 'utensils', schedule: 'clock' } as const
const route = useRoute()
const router = useRouter()
const offline = ref(!navigator.onLine)
provide('offline', offline)
const { update, applyUpdate, checkVersion, installed, appleMobile, android } = usePwa(offline)
const updateMessages = {
  ready: 'Nouvelle version disponible.',
  updating: 'Mise à jour en cours…',
  failed: 'Mise à jour interrompue.',
}
const {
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
} = useStaffSession(offline, checkVersion)
const page = ref<HTMLElement>()
const account = ref<HTMLDetailsElement>()
const showInstallHelp = ref(false)
const navigation = computed<(keyof typeof icons)[]>(() =>
  session.value?.role === 'admin' ? ['calendar', 'menu', 'schedule'] : ['calendar', 'schedule'],
)
const view = computed(() => {
  if (!session.value) return 'login'
  const requested = route.name as keyof typeof icons
  return navigation.value.includes(requested) ? requested : 'calendar'
})
const activeTab = computed(() => navigation.value.findIndex((id) => id === view.value))
const scrollPositions = new Map<string, number>()
watch(sessionKey, () => scrollPositions.clear(), { flush: 'sync' })
watch(view, (current, previous) => {
  if (current !== 'login' && previous !== 'login') scrollPositions.set(previous, window.scrollY)
})

// Warm only permitted view modules. No staff data is fetched by importing a component.
const warmed = new Set<string>()
watch(
  [view, sessionKey, offline],
  ([current, key, disconnected], _, cleanup) => {
    if (!key || disconnected || current === 'login') return
    const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
      .connection
    if (network?.saveData || network?.effectiveType?.includes('2g')) return
    const queue = navigation.value.filter((id) => id !== current && !warmed.has(id))
    let cancelled = false
    let cancel: (() => void) | undefined
    function scheduleNext() {
      const id = queue.shift()
      if (!id || cancelled || document.hidden) return
      cancel = whenIdle(async () => {
        if (cancelled || document.hidden || offline.value) return
        try {
          await loaders[id]()
          warmed.add(id)
        } catch {
          // The normal route loader handles an unavailable chunk on demand.
          return
        }
        scheduleNext()
      })
    }
    // Let the active route start first. Its module is already requested by Vue.
    warmed.add(current)
    scheduleNext()
    cleanup(() => {
      cancelled = true
      cancel?.()
    })
  },
  { flush: 'post' },
)
watch(
  [ready, view, () => route.name],
  () => {
    if (!ready.value) return
    if (route.name !== view.value) void router.replace({ name: view.value })
    document.title = views[view.value] + ' · La Denrée Savoyarde'
  },
  { flush: 'post' },
)
watch(
  view,
  () => {
    showInstallHelp.value = false
    if (account.value) account.value.open = false
    window.scrollTo(0, scrollPositions.get(view.value) ?? 0)
    const heading = page.value?.querySelector('h1') ?? page.value
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="service-shell">
    <div class="service-top">
      <header class="service-header">
        <span class="monogram" aria-hidden="true">LD</span>
        <strong>La Denrée Savoyarde</strong>
        <details v-if="session" v-flyout ref="account" class="account">
          <summary aria-label="Compte et déconnexion"><AppIcon name="user" /></summary>
          <div class="account-menu">
            <strong>{{ session.role === 'admin' ? 'Administrateur' : 'Employé' }}</strong>
            <small>{{ session.user_id }}</small>
            <button
              v-if="!installed"
              type="button"
              :aria-expanded="showInstallHelp"
              @click="showInstallHelp = !showInstallHelp"
            >
              Installer l’app
            </button>
            <p v-if="showInstallHelp && !installed" class="install-help">
              {{
                appleMobile
                  ? 'Dans Safari, ouvrez Partager, puis Sur l’écran d’accueil et Ajouter.'
                  : android
                    ? 'Dans Chrome, ouvrez le menu ⋮, puis Ajouter à l’écran d’accueil ou Installer l’application.'
                    : 'Dans Chrome ou Edge, utilisez l’icône d’installation dans la barre d’adresse, si elle est proposée.'
              }}
            </p>
            <button type="button" :disabled="authBusy || offline" @click="logout">Se déconnecter</button>
          </div>
        </details>
      </header>
      <div v-if="update && !offline" class="connection update" role="status">
        <span>{{ updateMessages[update] }}</span>
        <button
          v-if="update !== 'updating'"
          type="button"
          :disabled="authBusy"
          @click="applyUpdate(authBusy)"
        >
          {{ update === 'failed' ? 'Réessayer' : 'Mettre à jour' }}
        </button>
      </div>
    </div>

    <main tabindex="-1" ref="page" class="service-main">
      <p v-if="offline" role="status" class="connection">
        {{
          session
            ? 'Hors connexion · Consultation des données en mémoire uniquement.'
            : 'Hors connexion. La session sera vérifiée dès le retour du réseau.'
        }}
      </p>
      <p v-if="!ready" role="status">Vérification de la session…</p>
      <div v-else-if="!session" class="login-panel">
        <h1>Connexion</h1>
        <LoginAdmin
          v-if="!offline"
          :submitting="authBusy"
          :step="challengeId ? 'second-factor' : 'credentials'"
          :error="authError"
          @credentials="login"
          @verify="verify"
          @cancel="cancelChallenge"
        />
      </div>
      <template v-else>
        <p v-if="authError" role="alert">{{ authError }}</p>
        <KeepAlive :key="sessionKey ?? undefined">
          <ReservationCalendar
            v-if="view === 'calendar'"
            :read-only="session.role !== 'admin'"
            :schedule="schedule"
          />
          <MenuAdmin v-else-if="view === 'menu' && session.role === 'admin'" />
          <ScheduleAdmin
            v-else-if="view === 'schedule'"
            v-model:schedule="schedule"
            :admin="session.role === 'admin'"
            :schedule-error="scheduleError"
            @reload="loadSchedule"
          />
        </KeepAlive>
      </template>
    </main>

    <nav v-if="session" class="service-nav" aria-label="Navigation principale">
      <span
        class="nav-marker"
        aria-hidden="true"
        :style="{ transform: 'translateX(' + activeTab * 100 + '%)' }"
      ></span>
      <RouterLink
        v-for="(id, index) in navigation"
        :key="id"
        :to="{ name: id }"
        :style="{ gridColumn: index + 1 }"
      >
        <AppIcon :name="icons[id]" />{{ views[id] }}
      </RouterLink>
    </nav>
  </div>
</template>

<style>
.service-shell {
  -webkit-tap-highlight-color: transparent;
  --paper: #fff;
  --bg: #f6f6ef;
  --ink: #173831;
  --soft: #536861;
  --line: #dce4dc;
  --pine: #105949;
  --mint: #dff1e8;
  --amber: #ffebc5;
  --danger: #942e25;
  --control-border: #bdcec6;
  width: 100%;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
  margin-inline: auto;
  background: var(--bg);
  color: var(--ink);
  font:
    15px/1.4 system-ui,
    sans-serif;
}
.service-shell button:disabled {
  opacity: 0.48;
  cursor: default;
}
.service-shell * {
  box-sizing: border-box;
}
.service-shell :is(h1, h2) {
  margin: 0;
  font:
    600 28px/1.2 Georgia,
    serif;
}
.service-shell h2 {
  font-size: 21px;
}
.service-shell :focus-visible {
  outline: 3px solid #a75c15;
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .service-shell :is(button:enabled, summary):active {
    opacity: 0.8;
  }
}
.service-top {
  position: sticky;
  top: 0;
  z-index: 3;
}
.service-header {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: calc(5px + var(--safe-top)) calc(16px + var(--safe-right)) 5px calc(16px + var(--safe-left));
  background: #103e36;
  color: white;
  font:
    19px Georgia,
    serif;
}
.service-header > strong {
  font-weight: 400;
}
.monogram {
  font:
    italic 20px Georgia,
    serif;
  padding: 5px;
  border: 1px solid #e7c590;
  border-radius: 50%;
  color: #f5d4a1;
}
.service-main {
  flex: 1;
  width: min(100%, 920px);
  margin-inline: auto;
  padding: 16px calc(16px + var(--safe-right)) 16px calc(16px + var(--safe-left));
}
.service-main:last-child {
  padding-bottom: calc(16px + var(--safe-bottom));
}
.login-panel {
  max-width: 34rem;
  margin-inline: auto;
}
.login-panel h1 {
  margin-bottom: 1rem;
}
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
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  padding: 6px calc(6px + var(--safe-right)) max(6px, var(--safe-bottom)) calc(6px + var(--safe-left));
  background: var(--paper);
  border-top: 1px solid var(--line);
}
/* The marker shares the first link's cell, even with only two staff tabs. */
.nav-marker {
  grid-area: 1 / 1;
  pointer-events: none;
  border-radius: var(--control-radius);
  background: var(--pine);
  transition: transform var(--motion-slide) var(--motion-spring);
}
.service-nav a {
  position: relative;
  grid-row: 1;
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  min-height: 48px;
  border-radius: var(--control-radius);
  color: var(--soft);
  font-size: 13px;
  font-weight: 550;
  text-decoration: none;
  transition: color var(--motion-fast);
}
.service-nav a[aria-current='page'] {
  color: white;
}
.account {
  position: relative;
  margin-inline-start: auto;
  font:
    14px/1.4 system-ui,
    sans-serif;
}
.account summary {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  cursor: pointer;
  border-radius: 22px;
  background: #ffffff19;
}
.account summary::-webkit-details-marker {
  display: none;
}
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
  border-radius: var(--control-radius);
  box-shadow: 0 8px 20px #172f2529;
}
.account-menu button {
  min-height: var(--control-height);
  padding-inline: 10px;
  border: 1px solid var(--line);
  border-radius: var(--control-radius);
  color: inherit;
  background: var(--bg);
  cursor: pointer;
}
.install-help {
  margin: 0;
  line-height: 1.5;
}
@media (min-width: 960px) and (min-height: 680px) and (display-mode: browser) {
  .service-shell {
    width: min(100% - 32px, 920px);
    min-height: calc(100dvh - 32px);
    margin-block: 16px;
    border: 1px solid var(--line);
    border-radius: 25px;
  }
  .service-header {
    border-radius: 24px 24px 0 0;
  }
  .service-nav {
    border-radius: 0 0 24px 24px;
  }
}
@media (max-height: 520px) {
  .service-top {
    position: static;
  }
  .service-nav a {
    flex-direction: row;
    min-height: var(--control-height);
  }
}
@media (display-mode: standalone) {
  .service-header,
  .service-nav {
    padding-inline: max(var(--safe-left), 1rem, (100% - 888px)/2)
      max(var(--safe-right), 1rem, (100% - 888px)/2);
  }
}
.connection {
  background: var(--amber);
  padding: 0.7rem;
}
.connection button {
  text-decoration: underline;
  min-height: var(--control-height);
}
.update {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 12px;
  padding: 5px calc(10px + var(--safe-right)) 5px calc(10px + var(--safe-left));
}
.update button {
  color: var(--pine);
  background: white;
  border: 1px solid var(--control-border);
  border-radius: var(--control-radius);
  padding-inline: 12px;
}
</style>
