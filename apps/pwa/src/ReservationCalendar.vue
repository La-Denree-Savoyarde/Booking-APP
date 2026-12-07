<script setup lang="ts">
import { computed, ref } from 'vue'
import { demoReservations, demoService, demoServiceTimes } from './demo'
import ManualReservationForm from './ManualReservationForm.vue'

const day = defineModel<string>('day', { required: true })
const filter = defineModel<'all' | 'pending' | 'confirmed'>('filter', { required: true })
const service = ref('all')
const manualForm = ref<InstanceType<typeof ManualReservationForm>>()

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})
const weekdayFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short' })
const statusLabels = { pending: 'En attente', confirmed: 'Confirmée' }

function shiftDay(value: string, offset: number) {
  const date = new Date(value)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().split('T')[0]
}

const week = computed(() => {
  const weekday = new Date(day.value).getUTCDay()
  const monday = shiftDay(day.value, -((weekday + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(monday, index)
    return {
      date,
      weekday: weekdayFormat.format(new Date(date)),
      number: new Date(date).getUTCDate(),
      count: demoReservations.filter(reservation => reservation.day === date).length,
    }
  })
})

const dailyReservations = computed(() => demoReservations.filter(reservation => reservation.day === day.value))
const visibleReservations = computed(() => dailyReservations.value
  .filter(reservation => filter.value === 'all' || reservation.status === filter.value)
  .filter(reservation => service.value === 'all' || reservation.time === service.value)
  .sort((a, b) => a.time.localeCompare(b.time)))

const dateInput = ref<HTMLInputElement>()
function selectDate() {
  const value = dateInput.value?.value
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))) {
    day.value = value
  } else if (dateInput.value) {
    dateInput.value.value = day.value
  }
}
</script>

<template>
  <section class="calendar" aria-label="Calendrier des réservations">
    <div class="controls">
      <button type="button" :disabled="day < '0001-01-08'" @click="day = shiftDay(day, -7)">− 7 jours</button>
      <label>Choisir une date
        <input ref="dateInput" type="date" :value="day" min="0001-01-01" max="9999-12-31" @change="selectDate" />
      </label>
      <button type="button" :disabled="day > '9999-12-24'" @click="day = shiftDay(day, 7)">+ 7 jours</button>
      <button type="button" @click="day = demoService.day">Journée de démo</button>
      <button class="primary" type="button" @click="manualForm?.open(day, service === 'all' ? '' : service)">Nouvelle réservation</button>
    </div>
    <ManualReservationForm ref="manualForm" :services="demoServiceTimes" />
    <div class="week" role="group" aria-label="Jours de la semaine">
      <button
        v-for="entry in week" :key="entry.date" type="button"
        :aria-pressed="day === entry.date"
        :aria-label="`${dayFormat.format(new Date(entry.date))}, ${entry.count} réservation(s)`"
        @click="day = entry.date"
      >
        {{ entry.weekday }} <strong>{{ entry.number }}</strong><small>{{ entry.count }}</small>
      </button>
    </div>
    <div class="list-heading">
      <h2>{{ dayFormat.format(new Date(day)) }}</h2>
      <label>Service
        <select v-model="service">
          <option value="all">Les deux services</option>
          <option v-for="time in demoServiceTimes" :key="time" :value="time">{{ time }}</option>
        </select>
      </label>
      <label>État
        <select v-model="filter">
          <option value="all">Toutes</option>
          <option value="pending">En attente</option>
          <option value="confirmed">Confirmées</option>
        </select>
      </label>
    </div>
    <p role="status">{{ visibleReservations.length }} / {{ dailyReservations.length }} dossier(s) affiché(s)</p>
    <p v-if="!dailyReservations.length">Aucun dossier de démonstration pour cette date.</p>
    <p v-else-if="!visibleReservations.length">Aucun dossier pour ces filtres.</p>
    <details v-for="reservation in visibleReservations" :key="reservation.id">
      <summary>
        <span class="reservation">
          <strong>{{ reservation.time }} · {{ reservation.guest }}</strong>
          <span>{{ reservation.guests }} pers.</span>
          <span class="status" :class="reservation.status">{{ statusLabels[reservation.status] }}</span>
        </span>
      </summary>
      <p class="detail">Origine {{ reservation.source }} · {{ reservation.table ? 'Table ' + reservation.table : 'Sans table attribuée' }}</p>
    </details>
  </section>
</template>

<style scoped>
.calendar { background: white; border: 1px solid #dae3e2; border-radius: 1rem; padding: clamp(.7rem, 3vw, 1.25rem); }
.controls, .list-heading, .reservation { display: flex; align-items: end; flex-wrap: wrap; gap: .55rem; }
.list-heading { justify-content: space-between; }
.list-heading h2 { margin: 0; font-size: 1.2rem; }
button, input, select { color: inherit; background: white; border: 1px solid #aabfbd; border-radius: .55rem; min-height: 44px; padding: .45rem .6rem; }
button { cursor: pointer; }
.primary { color: white; background: #006961; border-color: #006961; font-weight: 600; }
button:disabled { cursor: default; opacity: .5; }
label { display: grid; gap: .25rem; font-size: .875rem; font-weight: 600; }
input, select { font-size: 1rem; }
.week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .2rem; margin-block: 1rem; }
.week button { padding-inline: 0; font-size: .76rem; }
.week button[aria-pressed="true"] { color: white; background: #006961; border-color: #006961; }
.week strong, .week small { display: block; }
.week strong { font-size: 1.1rem; }
details { border-top: 1px solid #dae3e2; }
summary { cursor: pointer; padding: .7rem .1rem; }
.reservation { display: inline-flex; align-items: center; }
.status { border-radius: 1rem; padding: .2rem .55rem; font-size: .78rem; }
.pending { color: #694510; background: #ffebc7; }
.confirmed { color: #075949; background: #d4f3e6; }
.detail { margin-left: 1.1rem; }
:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
</style>
