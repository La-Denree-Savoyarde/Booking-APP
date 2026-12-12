<script setup lang="ts">
import { computed, onDeactivated, onActivated, ref, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import ManualReservationForm from '../components/ManualReservationForm.vue'
import DailyService from '../components/DailyService.vue'
import { bookingError, reservationsApi, type Booking } from '../reservations'
import type { PublicSchedule } from '../bookingApi'
import { scheduleForDate, type ScheduleDraft } from '../schedule'
import {
  formatDay, isActive, monthStart, reservationCounts,
  restaurantToday, shiftDay, shiftMonth, statusLabels, weekday,
} from '../reservationDemo'

const props = defineProps<{ readOnly: boolean; drafts: readonly ScheduleDraft[]; schedule?: PublicSchedule }>()
const today = restaurantToday()
const day = ref(today)
const reservations = ref<Booking[]>([])
const failure = ref('')
const loading = ref(false)
const revision = ref(0)
const serviceMode = ref(false)
const visible = ref(true)
const monthly = ref(false)
const meals = ['Journée', '12:00', '13:30'] as const
const mealFilter = ref<(typeof meals)[number]>('Journée')
const pendingOnly = ref(false)
const notice = ref('')
const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const reservationForm = ref<InstanceType<typeof ManualReservationForm>>()
const dateDialog = ref<HTMLDialogElement>()
const dateInput = ref(day.value)

const week = computed(() => {
  const monday = shiftDay(day.value, -weekday(day.value))
  return weekdays.map((_, index) => shiftDay(monday, index))
})
const firstOfMonth = computed(() => monthStart(day.value))
const month = computed(() => {
  const end = shiftMonth(firstOfMonth.value, 1)
  const dates: string[] = []
  for (let date = firstOfMonth.value; date < end; date = shiftDay(date, 1)) dates.push(date)
  return dates
})
const rows = computed(() => reservations.value.map(booking => ({
  booking, date: booking.booking_date, time: booking.service_time,
  party: booking.party_size, name: booking.customer_name, table: booking.table_label || '',
  status: booking.status,
})))
const bookedDays = computed(() => new Set(rows.value.filter(isActive).map(reservation => reservation.date)))
const dailyReservations = computed(() => rows.value.filter(reservation =>
  reservation.date === day.value && (mealFilter.value === 'Journée' || reservation.time === mealFilter.value),
))
const counts = computed(() => reservationCounts(dailyReservations.value))
const groups = computed(() => meals.slice(1).map(title => ({
  title,
  reservations: dailyReservations.value
    .filter(reservation => reservation.time === title && (!pendingOnly.value || reservation.status === 'pending'))
    .sort((first, second) => first.time.localeCompare(second.time)),
})).filter(group => group.reservations.length))

function closed(date: string) {
  const state = scheduleForDate(date, props.drafts, props.schedule).state
  return state === 'closed' || state === 'annual' || state === 'pause'
}

function dayDescription(date: string) {
  const label = formatDay(date, { dateStyle: 'full' })
  const booked = bookedDays.value.has(date)
  return [label, booked ? 'Réservations' : '', closed(date) ? 'Fermé' : ''].filter(Boolean).join(' · ')
}

function selectDay(date: string) {
  day.value = date
  pendingOnly.value = false
  notice.value = ''
}

function move(direction: number) {
  selectDay(monthly.value ? shiftMonth(day.value, direction) : shiftDay(day.value, direction * 7))
}

function openDateDialog() {
  dateInput.value = monthly.value ? day.value.slice(0, 7) : day.value
  dateDialog.value?.showModal()
}

function chooseDate() {
  selectDay(monthly.value ? dateInput.value + '-01' : dateInput.value)
  dateDialog.value?.close()
}

watch([() => monthly.value ? firstOfMonth.value : week.value[0], monthly, revision, serviceMode, visible], async (_, __, cleanup) => {
  if (serviceMode.value || !visible.value) return
  let active = true
  const controller = new AbortController()
  cleanup(() => { active = false; controller.abort() })
  const dates = [...(monthly.value ? month.value : week.value)].sort((a,b) => Number(b === day.value) - Number(a === day.value))
  loading.value = true
  failure.value = ''
  reservations.value = []
  async function loadDays() {
    while (active && dates.length && !failure.value) {
      const date = dates.shift()!
      try {
        const result = await reservationsApi.list(date, controller.signal)
        if (active) reservations.value.push(...(result.bookings ?? []))
      } catch (cause) { if (active) failure.value = bookingError(cause) }
    }
  }
  await Promise.all(Array.from({ length: 4 }, loadDays))
  if (active) loading.value = false
}, { immediate: true })
onDeactivated(() => { visible.value = false; serviceMode.value = false })
onActivated(() => { visible.value = true })

function addReservation() {
  reservationForm.value?.open(day.value, mealFilter.value === '13:30' ? '13:30' : '12:00')
}

function saveReservation(booking: Booking) {
  selectDay(booking.booking_date)
  mealFilter.value = 'Journée'
  notice.value = 'Réservation enregistrée.'
  revision.value++
}

onDeactivated(() => dateDialog.value?.close())
</script>

<template>
  <DailyService v-if="serviceMode" :read-only="readOnly" @close="serviceMode = false" />
  <section v-else class="booking-view" aria-label="Calendrier des réservations">
    <header class="bar title">
      <div>
        <h1>Réservations</h1>
        <small><button type="button" :disabled="loading" @click="revision++">{{ loading ? 'Chargement…' : 'Actualiser' }}</button></small>
      </div>
      <button v-if="!readOnly" type="button" class="primary" @click="addReservation"><AppIcon name="plus" /> Ajouter</button>
    </header>
    <button type="button" class="service-entry" @click="serviceMode = true">Mode service <span aria-hidden="true">→</span></button>
    <p v-if="failure" role="alert">Calendrier incomplet. {{ failure }}</p>
    <div :class="{ 'month-panel': monthly }">
      <div class="bar calendar-bar">
        <button class="flat arrow" type="button" :aria-label="monthly ? 'Mois précédent' : 'Semaine précédente'" @click="move(-1)">
          <AppIcon name="chevron-left" />
        </button>
        <button class="flat calendar-title" type="button" :aria-label="monthly ? 'Choisir le mois' : 'Choisir une date'" @click="openDateDialog">
          {{ formatDay(day, monthly ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' }) }}
          <AppIcon name="chevron-down" />
        </button>
        <button class="flat arrow" type="button" :aria-label="monthly ? 'Mois suivant' : 'Semaine suivante'" @click="move(1)">
          <AppIcon name="chevron-right" />
        </button>
        <button class="view-choice" type="button" :aria-label="monthly ? 'Afficher la vue semaine' : 'Afficher la vue mois'" @click="monthly = !monthly">
          <AppIcon :name="monthly ? 'calendar-days' : 'calendar-range'" />{{ monthly ? 'Semaine' : 'Mois' }}
        </button>
      </div>
      <div v-if="monthly" class="date-grid month">
        <small v-for="weekdayName in weekdays" :key="weekdayName">{{ weekdayName }}</small>
        <span v-for="index in weekday(firstOfMonth)" :key="'blank-' + index" aria-hidden="true"></span>
        <button v-for="date in month" :key="date" class="bubble" type="button"
          :class="{ selected: date === day, today: date === today }"
          :aria-pressed="date === day" :aria-label="dayDescription(date)" @click="selectDay(date)">
          {{ Number(date.slice(8)) }}
          <span class="markers" aria-hidden="true">
            <i v-if="bookedDays.has(date)" class="dot"></i>
            <i v-if="closed(date)" class="diamond"></i>
          </span>
        </button>
      </div>
      <div v-else class="date-grid week">
        <button v-for="(date, index) in week" :key="date" type="button"
          :class="{ selected: date === day, today: date === today }"
          :aria-pressed="date === day" :aria-label="dayDescription(date)" @click="selectDay(date)">
          <small>{{ weekdays[index] }}</small>
          {{ Number(date.slice(8)) }}
          <span class="markers" aria-hidden="true">
            <i v-if="bookedDays.has(date)" class="dot"></i>
            <i v-if="closed(date)" class="diamond"></i>
          </span>
        </button>
      </div>
    </div>
    <button v-if="day !== today" class="today-button" type="button" @click="selectDay(today)">Revenir à aujourd’hui</button>
    <h3 v-if="monthly" class="selected-day">{{ formatDay(day, { dateStyle: 'full' }) }}</h3>
    <div class="segments" role="group" aria-label="Service">
      <button v-for="label in meals" :key="label" type="button" :class="{ primary: label === mealFilter }"
        :aria-pressed="label === mealFilter" @click="mealFilter = label">{{ label }}</button>
    </div>
    <div class="bar counts">
      <div aria-live="polite">
        <strong>{{ counts.covers }} couverts</strong>
        <small>{{ counts.active }} {{ counts.active === 1 ? 'dossier actif' : 'dossiers actifs' }}</small>
        <small>{{ counts.confirmed }} confirmés · {{ counts.held }} en attente</small>
      </div>
      <button type="button" :class="pendingOnly ? 'primary' : 'warn'" :aria-pressed="pendingOnly" @click="pendingOnly = !pendingOnly">
        {{ pendingOnly ? 'Tout afficher' : counts.pending + ' en attente' }}
      </button>
    </div>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <section v-for="group in groups" :key="group.title" :aria-label="'Service ' + group.title">
      <h3>{{ group.title }}</h3>
      <div class="booking-list">
        <button v-for="reservation in group.reservations" :key="reservation.booking.id" class="booking" type="button"
          @click="reservationForm?.open(reservation.booking)">
          <span class="time">{{ reservation.time }}</span>
          <span class="guest">
            {{ reservation.name }}
            <small>{{ reservation.party }} pers. · {{ reservation.table ? 'Table ' + reservation.table : 'Sans table' }}</small>
          </span>
          <span class="tag" :class="{ warn: reservation.status === 'pending', quiet: !isActive(reservation) }">{{ statusLabels[reservation.status] }}</span>
        </button>
      </div>
    </section>
    <p v-if="!loading && !failure && !groups.length">Aucune réservation pour cette sélection.</p>

    <ManualReservationForm ref="reservationForm" :read-only="readOnly" @save="saveReservation" />
    <dialog ref="dateDialog" aria-labelledby="select-date-title">
      <header class="bar">
        <h2 id="select-date-title">{{ monthly ? 'Choisir le mois' : 'Choisir une date' }}</h2>
        <button class="flat arrow" type="button" aria-label="Fermer" @click="dateDialog?.close()"><AppIcon name="x" /></button>
      </header>
      <form @submit.prevent="chooseDate">
        <label v-if="monthly">Mois <input v-model="dateInput" type="month" min="0001-01" max="9999-12" required /></label>
        <label v-else>Jour <input v-model="dateInput" type="date" min="0001-01-01" max="9999-12-31" required /></label>
        <button class="today-button" type="button" @click="selectDay(today); dateDialog?.close()">Aujourd’hui</button>
        <button class="today-button primary" type="submit">Afficher</button>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.title { margin-bottom: 14px; }
.service-entry { width: 100%; justify-content: space-between; margin-bottom: 14px; background: var(--mint); }
small { display: block; color: var(--soft); font-size: 13px; font-weight: 400; }
h3 { font: 650 14px system-ui, sans-serif; margin: 18px 0 8px; }
button, input {
  min-height: 44px;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
  color: inherit;
  font: inherit;
}
button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 550; cursor: pointer; }
.primary, .date-grid button.selected { background: var(--pine); border-color: transparent; color: white; }
.flat { background: transparent; border: 0; padding: 4px; }
.calendar-bar { gap: 2px; margin-bottom: 5px; }
.calendar-title { flex: 1; text-transform: capitalize; }
.calendar-title :deep(.app-icon), .view-choice :deep(.app-icon) { width: 14px; height: 14px; }
.arrow { flex: none; width: 44px; }
.view-choice { min-height: 34px; padding: 5px 7px; font-size: 12px; border-radius: 8px; color: var(--soft); }
.date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center; }
.week { gap: 2px; }
.date-grid button { padding: 4px 1px; flex-direction: column; border: 0; gap: 2px; background: transparent; }
.week button { min-height: 62px; font-size: 17px; }
.week .today:not(.selected) { outline: 1px solid var(--line); outline-offset: -3px; }
.week .selected small { color: white; }
.markers { display: inline-flex; align-items: center; gap: 4px; height: 6px; }
.dot, .diamond { width: 5px; height: 5px; background: #13876b; border-radius: 50%; }
.diamond { background: #b96811; transform: rotate(45deg); border-radius: 0; }
.selected :is(.dot, .diamond) { background: white; }
.month-panel { padding: 7px; background: var(--paper); border-radius: 18px; border: 1px solid var(--line); }
.month { row-gap: 3px; }
.month .bubble { position: relative; isolation: isolate; }
.month .bubble::before { position: absolute; z-index: -1; width: min(38px, 100%); aspect-ratio: 1; border-radius: 50%; background: var(--bg); content: ''; }
.month .bubble.today::before { outline: 1px solid currentColor; outline-offset: -2px; }
.month .bubble.selected { background: transparent; }
.month .bubble.selected::before { background: var(--pine); }
.month .markers { position: absolute; bottom: 6px; }
.selected-day { text-transform: capitalize; }
.today-button { width: 100%; margin-top: 8px; }
.segments { display: flex; gap: 2px; margin: 15px 0; padding: 3px; border: 1px solid var(--line); border-radius: 15px; background: var(--paper); }
.segments button { flex: 1; padding: 5px 3px; border: 0; font-size: 14px; }
.warn { background: var(--amber); }
.counts .warn { border-color: transparent; }
.booking-list { overflow: hidden; border: 1px solid var(--line); border-radius: 16px; background: var(--paper); }
.booking {
  width: 100%;
  padding: 13px 12px;
  gap: 9px;
  border: 0;
  border-radius: 0;
  text-align: left;
  background: transparent;
}
.booking:focus-visible { outline-offset: -3px; }
.booking + .booking { border-top: 1px solid var(--line); }
.time { align-self: flex-start; font-size: 16px; font-variant-numeric: tabular-nums; }
.guest { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.tag { padding: 5px 8px; border-radius: 20px; font-size: 12px; white-space: nowrap; }
.tag:not(.warn):not(.quiet), .notice { background: var(--mint); }
.quiet { background: var(--bg); color: var(--soft); }
.notice { border-radius: 12px; padding: 10px 12px; }
dialog { width: min(calc(100% - 24px), 400px); border: 0; border-radius: 22px; padding: 20px; background: var(--paper); color: var(--ink); }
dialog::backdrop { background: #071f1ac0; }
label { display: block; margin-top: 12px; }
input { display: block; width: 100%; margin-top: 4px; font-size: 16px; }
@media (max-width: 359px) {
  .calendar-bar .arrow { width: 36px; }
  .calendar-title { font-size: 14px; }
}
</style>
