<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ManualReservationForm from './ManualReservationForm.vue'
import { ApiError, NetworkError } from '../../../../packages/shared/api'
import { reservationsApi, type Booking } from '../reservations'
import { formatDay, restaurantToday, statusLabels } from '../reservationDemo'

defineProps<{ readOnly: boolean }>()
defineEmits<{ close: [] }>()
const form = ref<InstanceType<typeof ManualReservationForm>>()
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
const now = ref(new Date())
const day = ref(restaurantToday(now.value))
const rows = ref<Booking[]>([])
const lastRead = ref('')
const loading = ref(false)
const offline = ref(!navigator.onLine)
const error = ref('')
const groups = computed(() => {
  const slots = new Map<string, Booking[]>()
  for (const row of rows.value) {
    if (row.status === 'cancelled') continue
    const bookings = slots.get(row.service_time) ?? []
    bookings.push(row)
    slots.set(row.service_time, bookings)
  }
  return [...slots].sort(([a], [b]) => a.localeCompare(b))
})
const next = computed(() => groups.value.find(([time]) => time >= clock.format(now.value)))
const confirmed = computed(() => (next.value?.[1] ?? []).reduce((sum, row) =>
  sum + (row.status === 'confirmed' ? row.party_size : 0), 0))
const pending = computed(() => rows.value.filter(row => row.status === 'pending').length)
const query = ref('')
function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}
const matches = computed(() => {
  const key = searchKey(query.value)
  if (!key) return groups.value
  return groups.value.map(([time, bookings]) => [time, bookings.filter(row =>
    [row.customer_name, row.customer_phone, row.table_label && 'Table ' + row.table_label]
      .some(value => value && searchKey(value).includes(key)),
  )] as const).filter(([, bookings]) => bookings.length)
})
let controller: AbortController | undefined
let timer: number

async function refresh() {
  if (document.hidden) return
  controller?.abort()
  const request = new AbortController()
  controller = request
  now.value = new Date()
  const date = restaurantToday(now.value)
  if (date !== day.value) {
    day.value = date
    rows.value = []
    lastRead.value = ''
  }
  offline.value = !navigator.onLine
  loading.value = !offline.value
  if (offline.value) return
  try {
    const result = await reservationsApi.list(date, request.signal)
    if (request.signal.aborted) return
    rows.value = result.bookings ?? []
    lastRead.value = clock.format(new Date())
    error.value = ''
  } catch (cause) {
    if (request.signal.aborted) return
    offline.value = !navigator.onLine || cause instanceof NetworkError
    error.value = cause instanceof ApiError ? cause.message : 'Actualisation impossible.'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}

const supportsWake = 'wakeLock' in navigator
const keepAwake = ref(false)
const wakeError = ref('')
let lock: WakeLockSentinel | undefined
let wakeRevision = 0
async function syncWake() {
  const revision = ++wakeRevision
  if (!keepAwake.value || document.hidden) {
    const held = lock
    lock = undefined
    await held?.release()
    return
  }
  if (lock && !lock.released) return
  try {
    const held = await navigator.wakeLock.request('screen')
    if (revision !== wakeRevision) { await held.release(); return }
    lock = held
    wakeError.value = ''
    held.addEventListener('release', () => {
      if (lock !== held) return
      lock = undefined
      if (!document.hidden) {
        keepAwake.value = false
        wakeError.value = 'Le téléphone a réactivé la mise en veille.'
      }
    })
  } catch {
    if (revision !== wakeRevision) return
    keepAwake.value = false
    wakeError.value = 'Le téléphone ne permet pas de garder l’écran allumé actuellement.'
  }
}
function resume() {
  window.clearInterval(timer)
  void syncWake()
  if (document.hidden) { controller?.abort(); return }
  void refresh()
  timer = window.setInterval(refresh, 60000)
}
onMounted(() => {
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('online', refresh)
  window.addEventListener('offline', refresh)
  resume()
})
onBeforeUnmount(() => {
  window.clearInterval(timer)
  controller?.abort()
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('online', refresh)
  window.removeEventListener('offline', refresh)
  keepAwake.value = false
  void syncWake()
})
</script>

<template>
  <section class="daily-service">
    <header><h1>Mode service</h1><button type="button" @click="$emit('close')">Calendrier</button></header>
    <div class="service-card">
      <p>{{ formatDay(day, { dateStyle: 'full' }) }}</p>
      <template v-if="lastRead">
        <h2>{{ next ? 'Prochain créneau' : 'Aucun créneau à venir' }}</h2>
        <strong v-if="next" class="next-time">{{ next[0] }}</strong>
        <div class="totals">
          <span v-if="next"><b>{{ confirmed }}</b> couverts confirmés sur ce créneau</span>
          <span><b>{{ pending }}</b> {{ pending === 1 ? 'demande à traiter' : 'demandes à traiter' }} aujourd’hui</span>
        </div>
      </template>
    </div>
    <div class="sync"><span role="status">
      <strong v-if="offline">Hors connexion</strong><strong v-else-if="error">{{ error }}</strong>
      <span v-if="lastRead">Dernière lecture à {{ lastRead }}</span>
      <span v-else-if="loading">Chargement des réservations…</span>
    </span><button type="button" :disabled="loading" @click="refresh">Actualiser</button></div>
    <label v-if="supportsWake" class="wake"><input v-model="keepAwake" type="checkbox" @change="syncWake"> Garder l’écran allumé</label>
    <p v-if="wakeError" role="status">{{ wakeError }}</p>
    <label v-if="groups.length" class="search">Rechercher une réservation
      <input v-model="query" type="search" placeholder="Nom, téléphone ou table" autocomplete="off">
    </label>
    <p v-if="groups.length && !matches.length" role="status">Aucune réservation ne correspond à votre recherche.</p>
    <section v-for="[time, bookings] in matches" :key="time">
      <h2>{{ time }}</h2>
      <div class="service-list">
        <button v-for="row in bookings" :key="row.id" type="button" @click="form?.open(row)">
          <span><b>{{ row.customer_name }}</b><small>{{ row.party_size }} pers. · {{ row.table_label ? 'Table ' + row.table_label : 'Sans table' }}</small></span>
          <span class="status" :class="{ pending: row.status === 'pending' }">{{ statusLabels[row.status] }}</span>
        </button>
      </div>
    </section>
    <p v-if="lastRead && !groups.length">Aucune réservation active aujourd’hui.</p>
    <ManualReservationForm ref="form" :read-only="readOnly || offline" @save="refresh" />
  </section>
</template>

<style scoped>
.daily-service header, .sync, .service-list button { display: flex; justify-content: space-between; align-items: center; gap: .75rem; }
.daily-service header { flex-wrap: wrap; margin-bottom: 1rem; }
button { min-height: 44px; padding: .5rem .8rem; color: var(--ink); background: var(--paper); border: 1px solid var(--line); border-radius: .75rem; font: inherit; }
.service-card { padding: clamp(1.1rem, 4vw, 2rem); border-radius: 1.2rem; background: #103e36; color: #fffaf2; }
.service-card p { margin: 0 0 1.2rem; color: #e9cea4; text-transform: capitalize; }
.daily-service h2 { margin: 1.1rem 0 .55rem; font-size: 1.15rem; }
.service-card h2 { margin: 0; font: 1.2rem Georgia, serif; }
.next-time { display: block; font: clamp(3rem, 14vw, 5rem)/1.05 Georgia, serif; margin-block: .3rem 1rem; }
.totals { display: grid; gap: .55rem; border-top: 1px solid #ffffff45; padding-top: 1rem; }
.totals b { font-size: 1.25rem; }
.sync { margin-top: 1rem; }
.sync span, .service-list small { display: block; font-size: .88rem; }
.wake { display: inline-flex; gap: .5rem; align-items: center; min-height: 44px; }
.wake input { width: 1.1rem; height: 1.1rem; accent-color: var(--pine); }
.search { display: grid; gap: .4rem; margin-top: .8rem; font-weight: 600; }
.search input { min-height: 44px; width: 100%; padding: .6rem .8rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--paper); color: var(--ink); font: inherit; font-weight: 400; }
.service-list { border: 1px solid var(--line); border-radius: 1rem; overflow: hidden; }
.service-list button { text-align: left; width: 100%; padding: .9rem; border: 0; border-radius: 0; overflow-wrap: anywhere; }
.service-list button + button { border-top: 1px solid var(--line); }
.service-list small { margin-top: .25rem; color: var(--soft); }
.status { background: var(--mint); border-radius: .6rem; padding: .35rem .55rem; font-size: .82rem; }
.pending { background: var(--amber); }
</style>
