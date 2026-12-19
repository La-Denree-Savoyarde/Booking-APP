<script setup lang="ts">
import StaffButton from '../components/StaffButton.vue'
import { computed, nextTick, onDeactivated, ref, watch } from 'vue'
import { useReservationCalendar } from '../useReservationCalendar'
import { calendarKeys } from '../../../../packages/shared/calendarKeys'
import AppIcon from '../components/AppIcon.vue'
import ManualReservationForm from '../components/ManualReservationForm.vue'
import CalendarSearch from '../components/CalendarSearch.vue'
import SegmentedControl from '../components/SegmentedControl.vue'
import LoadingRows from '../../../../packages/shared/LoadingRows.vue'
import BookingFeedback from '../../../../packages/shared/BookingFeedback.vue'
import DailyService from '../components/DailyService.vue'
import { servicesForDate, type Booking } from '../reservations'
import type { PublicSchedule } from '../bookingApi'
import { isEveningSitting, scheduleForDate } from '../schedule'
import { formatDay, shiftDay, shiftMonth, weekday } from '../../../../packages/shared/dates'
import { isActive, reservationCounts, statusLabels } from '../reservationSummary'

const props = defineProps<{ readOnly: boolean; schedule?: PublicSchedule }>()
const {
  now,
  day,
  today,
  cache,
  sync,
  online,
  failure,
  failedDays,
  loading,
  dayLoading,
  revision,
  serviceMode,
  monthly,
  dates,
  firstOfMonth,
  reload,
} = useReservationCalendar()
const dayFailed = computed(() => failedDays.value.has(day.value))
const trigger = ref<HTMLButtonElement>()
const mealFilter = ref('Journée')
const sitting = ref('')
const pendingOnly = ref(false)
const notice = ref('')
const weekdays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const reservationForm = ref<InstanceType<typeof ManualReservationForm>>()
const dateDialog = ref<HTMLDialogElement>()
const dateInput = ref(day.value)

const reservations = computed(() => cache.entries.get(day.value)?.rows ?? [])
const displayedDate = computed(() =>
  formatDay(
    day.value,
    monthly.value ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' },
  ),
)
const rows = computed(() =>
  reservations.value.map((booking) => ({
    booking,
    date: booking.booking_date,
    time: booking.service_time,
    party: booking.party_size,
    name: booking.customer_name,
    table: booking.table_label || '',
    status: booking.status,
  })),
)
const mealTimes = computed<Record<string, string[]>>(() => {
  const published = servicesForDate(props.schedule, day.value)
  // Keep existing reservations visible after a schedule change.
  const booked = rows.value.map((row) => row.time)
  const times = [...new Set([...published, ...booked])].sort()
  return {
    Journée: times,
    Midi: times.filter((time) => !isEveningSitting(time)),
    Soir: times.filter(isEveningSitting),
  }
})
const meals = computed(() =>
  Object.keys(mealTimes.value).filter((label) => label === 'Journée' || mealTimes.value[label].length),
)
const times = computed(() => mealTimes.value[mealFilter.value])
watch(meals, (options) => {
  if (!options.includes(mealFilter.value)) mealFilter.value = 'Journée'
})
watch(times, (available) => {
  if (mealFilter.value === 'Journée' || !available.includes(sitting.value)) sitting.value = ''
})
function mealCaption(option: string) {
  const slots = mealTimes.value[option]
  return slots.length === 1 ? slots[0] : slots.length + ' créneaux'
}
const selectedTimes = computed(() => (sitting.value ? [sitting.value] : times.value))
const dailyReservations = computed(() => rows.value.filter(({ time }) => selectedTimes.value.includes(time)))
const counts = computed(() => reservationCounts(dailyReservations.value))
const groups = computed(() =>
  selectedTimes.value
    .map((title) => ({
      title,
      reservations: dailyReservations.value.filter(
        (reservation) =>
          reservation.time === title && (!pendingOnly.value || reservation.status === 'pending'),
      ),
    }))
    .filter((group) => group.reservations.length),
)

// These labels and closures do not depend on incoming reservation counts.
const days = computed(() =>
  dates.value.map((date) => {
    const label = formatDay(date, { dateStyle: 'full' })
    const spoken = monthly.value ? label : weekdays[weekday(date)] + label.slice(label.indexOf(' '))
    // The restaurant can be open without accepting new reservations.
    const closed = scheduleForDate(date, [], props.schedule).state === 'closed'
    return { date, spoken, closed }
  }),
)
const calendarDays = computed(() =>
  days.value.map(({ date, spoken, closed }) => {
    const entry = cache.entries.get(date)
    const booked = entry?.hasActive ?? false
    const waiting = !entry && loading.value && !failedDays.value.has(date)
    const description = [
      spoken,
      booked ? 'Réservations' : '',
      waiting ? 'Lecture en cours' : '',
      closed ? 'Fermé' : '',
      failedDays.value.has(date) ? 'Lecture impossible' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return { date, description, closed, booked, waiting }
  }),
)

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

function chooseDate(date = monthly.value ? dateInput.value + '-01' : dateInput.value) {
  selectDay(date)
  dateDialog.value?.close()
}

async function closeService() {
  serviceMode.value = false
  await nextTick()
  trigger.value?.focus()
}

function addReservation() {
  reservationForm.value?.open(day.value, selectedTimes.value[0])
}

async function openResult(row: Booking) {
  selectDay(row.booking_date)
  mealFilter.value = 'Journée'
  await nextTick()
  const match = reservations.value.find((booking) => booking.id === row.id)
  if (match) reservationForm.value?.open(match)
}

function saveReservation(booking: Booking) {
  reviewDay(booking.booking_date)
  notice.value = booking.status === 'confirmed' ? 'Réservation confirmée.' : 'Réservation annulée.'
}
function reviewDay(date: string) {
  cache.invalidate(date)
  selectDay(date)
  mealFilter.value = 'Journée'
  revision.value++
}

onDeactivated(() => dateDialog.value?.close())
</script>

<template>
  <DailyService
    v-if="serviceMode"
    :cache="cache"
    :schedule="schedule"
    :read-only="readOnly"
    @close="closeService"
  />
  <section v-else class="booking-view" aria-label="Calendrier des réservations">
    <header class="bar title">
      <h1>Réservations</h1>
      <button type="button" :disabled="dayLoading || !online" @click="reload">
        {{ dayLoading ? 'Chargement…' : 'Actualiser' }}
      </button>
      <StaffButton
        v-if="!readOnly"
        type="button"
        variant="primary"
        :disabled="!online"
        @click="addReservation"
        ><AppIcon name="plus" /> Ajouter</StaffButton
      >
    </header>
    <div class="calendar-tools">
      <button type="button" ref="trigger" class="service-entry" @click="serviceMode = true">
        Mode service <span aria-hidden="true">→</span>
      </button>
      <CalendarSearch
        :cache="cache"
        :dates="dates"
        :failed-days="failedDays"
        :loading="loading"
        @select="openResult"
      />
    </div>
    <small v-if="sync" role="status">
      <strong v-if="dayFailed">Données en mémoire, actualisation impossible.</strong>
      Dernière lecture du jour sélectionné le
      {{
        new Date(sync).toLocaleString('fr-FR', {
          timeZone: 'Europe/Paris',
          dateStyle: 'short',
          timeStyle: 'short',
        })
      }}
    </small>
    <p v-else-if="!online" role="status">Aucune donnée en mémoire pour cette date.</p>
    <p v-else-if="loading && !dayFailed" role="status">Chargement des réservations du jour sélectionné…</p>
    <p v-else role="status">Réservations indisponibles pour cette date. Actualisez le calendrier.</p>
    <p v-if="failure" role="alert">Calendrier incomplet. {{ failure }}</p>
    <div :class="{ 'month-panel': monthly }">
      <div class="bar calendar-bar">
        <button
          class="flat arrow"
          type="button"
          :aria-label="monthly ? 'Mois précédent' : 'Semaine précédente'"
          @click="move(-1)"
        >
          <AppIcon name="chevron-left" />
        </button>
        <button
          class="flat calendar-title"
          type="button"
          :aria-label="displayedDate + (monthly ? ' · Choisir le mois' : ' · Choisir une date')"
          @click="openDateDialog"
        >
          {{ displayedDate }}
          <AppIcon name="chevron-down" />
        </button>
        <button
          class="flat arrow"
          type="button"
          :aria-label="monthly ? 'Mois suivant' : 'Semaine suivante'"
          @click="move(1)"
        >
          <AppIcon name="chevron-right" />
        </button>
        <button
          class="view-choice"
          type="button"
          :aria-label="monthly ? 'Afficher la vue semaine' : 'Afficher la vue mois'"
          @click="monthly = !monthly"
        >
          <AppIcon :name="monthly ? 'calendar-days' : 'calendar-range'" />{{ monthly ? 'Semaine' : 'Mois' }}
        </button>
      </div>
      <div @keydown="calendarKeys" class="date-grid" :aria-busy="loading" :class="monthly ? 'month' : 'week'">
        <template v-if="monthly">
          <small v-for="weekdayName in weekdays" :key="weekdayName">{{ weekdayName }}</small>
          <span v-for="index in weekday(firstOfMonth)" :key="'blank-' + index" aria-hidden="true"></span>
        </template>
        <button
          v-for="({ date, description, booked, closed, waiting }, index) in calendarDays"
          :key="date"
          v-memo="[description, date === day, date === today, monthly]"
          data-day
          type="button"
          :class="{ bubble: monthly, selected: date === day, today: date === today }"
          :aria-pressed="date === day"
          :aria-label="description"
          @click="selectDay(date)"
        >
          <small v-if="!monthly" aria-hidden="true">{{ weekdays[index] }}</small>
          {{ Number(date.slice(8)) }}
          <span class="markers" aria-hidden="true">
            <i v-if="waiting" class="reading"></i>
            <i v-if="booked" class="dot"></i>
            <i v-if="closed" class="diamond"></i>
          </span>
        </button>
      </div>
    </div>
    <button v-if="day !== today" class="today-button" type="button" @click="selectDay(today)">
      Revenir à aujourd’hui
    </button>
    <h3 v-if="monthly" class="selected-day">{{ formatDay(day, { dateStyle: 'full' }) }}</h3>
    <SegmentedControl v-model="mealFilter" label="Service" :options="meals" v-slot="{ option }">
      {{ option }}
      <small v-if="option !== 'Journée'" class="meal-caption">{{ mealCaption(option) }}</small>
    </SegmentedControl>
    <div
      v-if="mealFilter !== 'Journée' && times.length > 1"
      class="sittings"
      role="group"
      aria-label="Créneau"
    >
      <button
        v-for="time in ['', ...times]"
        :key="time"
        type="button"
        :class="{ primary: sitting === time }"
        :aria-pressed="sitting === time"
        @click="sitting = time"
      >
        {{ time || 'Tous' }}
      </button>
    </div>
    <LoadingRows v-if="loading && !sync && !dayFailed" />
    <div v-if="sync" class="bar counts">
      <div aria-live="polite">
        <strong>{{ counts.covers }} couverts</strong>
        <small>{{ counts.active }} {{ counts.active === 1 ? 'dossier actif' : 'dossiers actifs' }}</small>
        <small>{{ counts.confirmed }} confirmés · {{ counts.held }} en attente</small>
      </div>
      <button
        type="button"
        :class="pendingOnly ? 'primary' : 'warn'"
        :aria-pressed="pendingOnly"
        @click="pendingOnly = !pendingOnly"
      >
        {{ pendingOnly ? 'Tout afficher' : counts.pending + ' en attente' }}
      </button>
    </div>
    <p v-if="notice" class="notice" role="status"><BookingFeedback />{{ notice }}</p>
    <section
      v-for="group in groups"
      :key="group.title"
      v-memo="[group]"
      :aria-label="'Service ' + group.title"
    >
      <h3>{{ group.title }}</h3>
      <div class="booking-list">
        <button
          v-for="reservation in group.reservations"
          :key="reservation.booking.id"
          class="booking"
          type="button"
          @click="reservationForm?.open(reservation.booking)"
        >
          <span class="time">{{ reservation.time }}</span>
          <span class="guest">
            {{ reservation.name }}
            <small
              >{{ reservation.party }} pers. ·
              {{ reservation.table ? 'Table ' + reservation.table : 'Sans table' }}</small
            >
          </span>
          <span
            class="tag"
            :class="{ warn: reservation.status === 'pending', quiet: !isActive(reservation) }"
            >{{ statusLabels[reservation.status] }}</span
          >
        </button>
      </div>
    </section>
    <p v-if="sync && !dayFailed && !groups.length">Aucune réservation pour cette sélection.</p>

    <ManualReservationForm
      ref="reservationForm"
      :now="now"
      :reservations="reservations"
      :schedule="schedule"
      :read-only="readOnly || !online"
      @save="saveReservation"
      @review="reviewDay"
    />
    <dialog ref="dateDialog" aria-labelledby="select-date-title">
      <header class="bar">
        <h2 id="select-date-title">{{ monthly ? 'Choisir le mois' : 'Choisir une date' }}</h2>
        <button class="flat arrow" type="button" aria-label="Fermer" @click="dateDialog?.close()">
          <AppIcon name="x" />
        </button>
      </header>
      <form @submit.prevent="chooseDate()">
        <label v-if="monthly"
          >Mois <input v-model="dateInput" type="month" min="0001-01" max="9999-12" required
        /></label>
        <label v-else
          >Jour <input v-model="dateInput" type="date" min="0001-01-01" max="9999-12-31" required
        /></label>
        <button class="today-button" type="button" @click="chooseDate(today)">Aujourd’hui</button>
        <button class="today-button primary" type="submit">Afficher</button>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.title {
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.title h1 {
  margin-inline-end: auto;
}
@container (max-width: 440px) {
  .title:has(.primary) h1 {
    flex-basis: 100%;
  }
}
.calendar-tools {
  display: flex;
  flex-wrap: wrap;
  column-gap: 10px;
  align-items: flex-start;
}
.calendar-tools .calendar-search {
  width: 9rem;
  margin-inline-start: auto;
}
.calendar-tools .calendar-search:has([aria-expanded='true']) {
  width: 100%;
}
@container (max-width: 320px) {
  .calendar-tools .calendar-search:not(:has([aria-expanded='true'])) {
    width: var(--control-height);
  }
  .calendar-tools .calendar-search :deep(.search-label) {
    display: none;
  }
}
.service-entry {
  flex: 1 1 9.5rem;
  width: 100%;
  justify-content: space-between;
  margin-bottom: 14px;
  background: var(--mint);
}
.calendar-tools + small {
  margin-bottom: 8px;
}
.meal-caption {
  color: inherit;
  font-size: 12px;
}
.sittings {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}
.sittings button {
  flex: 1;
  font-size: 14px;
}
small {
  display: block;
  color: var(--soft);
  font-size: 13px;
  font-weight: 400;
}
h3 {
  font:
    650 14px system-ui,
    sans-serif;
  margin: 18px 0 8px;
}
button,
input {
  min-height: var(--control-height);
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--control-radius);
  background: var(--paper);
  color: inherit;
  font: inherit;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-weight: 550;
  cursor: pointer;
}
.primary,
.date-grid button.selected {
  background: var(--pine);
  border-color: transparent;
  color: white;
}
.flat {
  background: transparent;
  border: 0;
  padding: 4px;
}
.calendar-bar {
  gap: 2px;
  margin-bottom: 5px;
}
.calendar-title {
  flex: 1;
  text-transform: capitalize;
}
.calendar-title :deep(.app-icon),
.view-choice :deep(.app-icon) {
  width: 14px;
  height: 14px;
}
.arrow {
  flex: none;
  width: 44px;
}
.view-choice {
  min-height: var(--control-height);
  padding: 5px 7px;
  font-size: 12px;
  border-radius: 8px;
  color: var(--soft);
}
.date-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  text-align: center;
}
.week {
  gap: 2px;
}
.date-grid button {
  padding: 4px 1px;
  flex-direction: column;
  border: 0;
  gap: 2px;
  background: transparent;
}
.week button {
  min-height: 62px;
  font-size: 17px;
}
.week .today:not(.selected) {
  outline: 1px solid var(--line);
  outline-offset: -3px;
}
.week .selected small {
  color: white;
}
.markers {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 6px;
}
.dot,
.reading,
.diamond {
  width: 5px;
  height: 5px;
  background: #13876b;
  border-radius: 50%;
}
.reading {
  border-radius: 50%;
  background: transparent;
  border: 1px solid currentColor;
  opacity: 0.55;
}
.diamond {
  background: #b96811;
  transform: rotate(45deg);
  border-radius: 0;
}
.selected :is(.dot, .diamond) {
  background: white;
}
.month-panel {
  padding: 7px;
  background: var(--paper);
  border-radius: 18px;
  border: 1px solid var(--line);
}
.month {
  row-gap: 3px;
}
.month .bubble {
  position: relative;
  isolation: isolate;
}
.month .bubble::before {
  position: absolute;
  z-index: -1;
  width: min(38px, 100%);
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--bg);
  content: '';
}
.month .bubble.today::before {
  outline: 1px solid currentColor;
  outline-offset: -2px;
}
.month .bubble.selected {
  background: transparent;
}
.month .bubble.selected::before {
  background: var(--pine);
}
.month .markers {
  position: absolute;
  bottom: 6px;
}
.selected-day {
  text-transform: capitalize;
}
.today-button {
  width: 100%;
  margin-top: 8px;
}
.warn {
  background: var(--amber);
}
.counts .warn {
  border-color: transparent;
}
.booking-list {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--paper);
}
.booking {
  width: 100%;
  padding: 13px 12px;
  gap: 9px;
  border: 0;
  border-radius: 0;
  text-align: left;
  background: transparent;
}
.booking:focus-visible {
  outline-offset: -3px;
}
.booking + .booking {
  border-top: 1px solid var(--line);
}
.time {
  align-self: flex-start;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
.guest {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.tag {
  padding: 5px 8px;
  border-radius: 20px;
  font-size: 12px;
  white-space: nowrap;
}
.tag:not(.warn):not(.quiet),
.notice {
  background: var(--mint);
}
.quiet {
  background: var(--bg);
  color: var(--soft);
}
.notice {
  border-radius: var(--control-radius);
  padding: 10px 12px;
}
dialog {
  width: min(calc(100% - 24px), 400px);
  border: 0;
  border-radius: 22px;
  padding: 20px;
  background: var(--paper);
  color: var(--ink);
}
dialog::backdrop {
  background: #071f1ac0;
}
label {
  display: block;
  margin-top: 12px;
}
input {
  display: block;
  width: 100%;
  margin-top: 4px;
  font-size: 16px;
}
@media (max-width: 359px) {
  .calendar-bar .arrow {
    width: 36px;
  }
  .calendar-title {
    font-size: 14px;
  }
}
.booking-view {
  container-type: inline-size;
}
@container (min-width: 650px) {
  .booking-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .booking:only-child {
    grid-column: 1 / -1;
  }
  .booking:nth-child(2) {
    border-top: 0;
  }
  .booking:nth-child(even) {
    border-inline-start: 1px solid var(--line);
  }
}
</style>
