<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ManualReservationForm from './ManualReservationForm.vue'
import { ApiError, NetworkError } from '../../../../packages/shared/api'
import { servicesForDate, type Booking } from '../reservations'
import type { PublicSchedule } from '../bookingApi'
import { scheduleForDate } from '../schedule'
import { groupService, serviceOverview } from '../serviceOverview'
import { matchesBooking } from '../bookingSearch'
import SegmentedControl from './SegmentedControl.vue'
import BookingSearch from './BookingSearch.vue'
import BookingFeedback from '../../../../packages/shared/BookingFeedback.vue'
import LoadingRows from '../../../../packages/shared/LoadingRows.vue'
import type { DayCache } from '../dayCache'
import { formatDay, restaurantTime, restaurantToday } from '../../../../packages/shared/dates'
import { isActive, statusLabels } from '../reservationSummary'

const props = defineProps<{ readOnly: boolean; cache: DayCache; schedule?: PublicSchedule }>()
const heading = ref<HTMLElement>()
defineEmits<{ close: [] }>()
const form = ref<InstanceType<typeof ManualReservationForm>>()
const now = ref(new Date())
const day = ref(restaurantToday(now.value))
const entry = computed(() => props.cache.entries.get(day.value))
const rows = computed(() => entry.value?.rows ?? [])
const lastRead = computed(() => entry.value && restaurantTime(entry.value.readAt))
const loading = ref(false)
const offline = ref(!navigator.onLine)
const error = ref('')
const overview = computed(() =>
  serviceOverview(
    rows.value,
    servicesForDate(props.schedule, day.value),
    scheduleForDate(day.value, [], props.schedule).intervals,
    restaurantTime(now.value),
  ),
)
const grouping = ref('Par heure')
const byTable = computed(() => grouping.value === 'Par table')
const hasBookings = computed(() => rows.value.some(isActive))
const notice = ref('')
const pending = computed(() => rows.value.filter((row) => row.status === 'pending').length)
const query = ref('')
const matches = computed(() => groupService(rows.value.filter(matchesBooking(query.value)), byTable.value))
let timer: number
let revision = 0
async function refresh(force = false) {
  if (document.hidden) return
  const id = ++revision
  now.value = new Date()
  const date = restaurantToday(now.value)
  if (date !== day.value) {
    day.value = date
    notice.value = ''
    query.value = ''
    props.cache.retain([date])
  }
  offline.value = !navigator.onLine
  loading.value = !offline.value
  if (offline.value) return
  try {
    await props.cache.read(date, force)
    if (id === revision) error.value = ''
  } catch (cause) {
    if (id !== revision) return
    offline.value = !navigator.onLine || cause instanceof NetworkError
    error.value = cause instanceof ApiError ? cause.message : 'Actualisation impossible.'
  } finally {
    if (id === revision) loading.value = false
  }
}
function saved(booking: Booking) {
  notice.value = booking.status === 'confirmed' ? 'Réservation confirmée.' : 'Réservation annulée.'
  props.cache.invalidate(booking.booking_date)
  void refresh()
}
function reconnect() {
  void refresh(true)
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
    if (revision !== wakeRevision) {
      await held.release()
      return
    }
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
function resume(force = true) {
  window.clearTimeout(timer)
  void syncWake()
  if (document.hidden) {
    revision++
    return
  }
  // A read that finished just after the previous minute is still cached.
  void refresh(force)
  timer = window.setTimeout(() => resume(), 60000 - (Date.now() % 60000))
}
function syncVisibility() {
  resume()
}
onMounted(() => {
  window.scrollTo(0, 0)
  heading.value?.focus({ preventScroll: true })
  document.addEventListener('visibilitychange', syncVisibility)
  window.addEventListener('online', reconnect)
  window.addEventListener('offline', syncVisibility)
  resume(false)
})
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  revision++
  document.removeEventListener('visibilitychange', syncVisibility)
  window.removeEventListener('online', reconnect)
  window.removeEventListener('offline', syncVisibility)
  keepAwake.value = false
  void syncWake()
})
</script>

<template>
  <section class="daily-service">
    <header>
      <h1 ref="heading" tabindex="-1">Mode service</h1>
      <button type="button" @click="$emit('close')">Calendrier</button>
    </header>
    <div class="service-card">
      <p>{{ formatDay(day, { dateStyle: 'full' }) }}</p>
      <template v-if="lastRead">
        <div class="sittings">
          <section v-for="slot in overview" :key="slot.time">
            <h2>{{ slot.label }}</h2>
            <strong class="next-time">{{ slot.time }}</strong>
            <span>{{ slot.covers }} {{ slot.covers === 1 ? 'couvert confirmé' : 'couverts confirmés' }}</span>
            <span v-if="slot.pending">{{ slot.pending }} en attente</span>
          </section>
          <span v-if="!overview.length">Aucun créneau à venir</span>
        </div>
        <div class="totals">
          <span
            ><b>{{ pending }}</b>
            {{ pending === 1 ? 'demande à traiter' : 'demandes à traiter' }} aujourd’hui</span
          >
        </div>
      </template>
    </div>
    <div class="sync">
      <span role="status">
        <strong v-if="offline">Hors connexion</strong><strong v-else-if="error">{{ error }}</strong>
        <span v-if="lastRead">Dernière lecture à {{ lastRead }}</span>
        <span v-else-if="loading">Chargement des réservations…</span> </span
      ><button type="button" :disabled="loading" @click="refresh(true)">Actualiser</button>
    </div>
    <label v-if="supportsWake" class="wake"
      ><input v-model="keepAwake" type="checkbox" @change="syncWake" /> Garder l’écran allumé</label
    >
    <p v-if="wakeError" role="status">{{ wakeError }}</p>
    <LoadingRows v-if="loading && !lastRead" />
    <template v-if="hasBookings || query">
      <SegmentedControl
        v-model="grouping"
        label="Regrouper les réservations"
        :options="['Par heure', 'Par table']"
      />
      <BookingSearch v-model="query" />
    </template>
    <p v-if="notice" role="status"><BookingFeedback />{{ notice }}</p>
    <p v-if="hasBookings && !matches.length" role="status">
      Aucune réservation ne correspond à votre recherche.
    </p>
    <section v-for="{ title, bookings } in matches" :key="title" v-memo="[bookings, byTable]">
      <h2>{{ title }}</h2>
      <div class="service-list">
        <button v-for="row in bookings" :key="row.id" type="button" @click="form?.open(row)">
          <span
            ><b>{{ row.customer_name }}</b
            ><small
              >{{ row.party_size }} pers. ·
              {{
                byTable ? row.service_time : row.table_label ? 'Table ' + row.table_label : 'Sans table'
              }}</small
            ></span
          >
          <span class="status" :class="{ pending: row.status === 'pending' }">{{
            statusLabels[row.status]
          }}</span>
        </button>
      </div>
    </section>
    <p v-if="lastRead && !hasBookings">Aucune réservation active aujourd’hui.</p>
    <ManualReservationForm ref="form" :reservations="rows" :read-only="readOnly || offline" @save="saved" />
  </section>
</template>

<style scoped>
.daily-service header,
.sync,
.service-list button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}
.daily-service header {
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}
button {
  min-height: var(--control-height);
  padding: 0.5rem 0.8rem;
  color: var(--ink);
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  font: inherit;
}
.service-card {
  padding: 0.85rem 1rem;
  border-radius: 0.65rem;
  background: #103e36;
  color: #fffaf2;
}
.service-card p {
  margin: 0 0 0.3rem;
  color: #e9cea4;
  text-transform: capitalize;
}
.daily-service h2 {
  margin: 1.1rem 0 0.55rem;
  font-size: 1.15rem;
}
.service-card h2 {
  margin: 0;
  font:
    1.2rem Georgia,
    serif;
}
.next-time {
  display: block;
  font:
    1.9rem/1.1 Georgia,
    serif;
  margin: 0.2rem 0;
}
.totals {
  display: grid;
  gap: 0.55rem;
  border-top: 1px solid #ffffff45;
  padding-top: 0.55rem;
}
.totals b {
  font-size: 1.25rem;
}
.sync {
  margin-top: 1rem;
}
.sync button {
  flex: none;
}
.sync span {
  display: block;
  font-size: 0.88rem;
}
.wake {
  display: inline-flex;
  gap: 0.5rem;
  align-items: center;
  min-height: var(--control-height);
}
.wake input {
  width: 1.1rem;
  height: 1.1rem;
  accent-color: var(--pine);
}
.service-list {
  border: 1px solid var(--line);
  border-radius: 1rem;
  overflow: hidden;
}
.service-list button {
  text-align: left;
  width: 100%;
  padding: 0.9rem;
  border: 0;
  border-radius: 0;
  overflow-wrap: anywhere;
}
.service-list button + button {
  border-top: 1px solid var(--line);
}
.service-list small {
  display: block;
  margin-top: 0.25rem;
  color: var(--soft);
  font-size: 1rem;
  font-weight: 600;
}
.status {
  background: var(--mint);
  border-radius: 0.6rem;
  padding: 0.35rem 0.55rem;
  font-size: 0.82rem;
}
.pending {
  background: var(--amber);
}
.daily-service {
  container-type: inline-size;
}
@container (max-width: 320px) {
  .daily-service header button {
    width: 100%;
  }
}
.sittings span {
  display: block;
}
.sittings {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 0.75rem;
  padding-block: 0.6rem 0.9rem;
}
</style>
